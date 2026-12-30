// Sincronización: Drive → importador → Supabase. Solo lee de Drive; solo escribe en la base de datos propia.
import { db, ok } from '../server/supabase.js'
import { accessToken, fileMeta, download, exportFile, XLSX_MIME, SHEET_MIME } from '../server/google.js'
import { decodePortfolio } from '../pp/readPortfolio.js'
import { normalize } from '../model/normalize.js'
import { computeHoldings } from '../model/holdings.js'
import { readCartera } from '../excel/readCartera.js'
import { matchExcel, yahooSymbol } from '../model/match.js'
import { latestCloses } from '../history/quotes.js'

const chunks = (arr, n = 500) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n))
async function replaceAll(table, rows, conflict) {
  for (const part of chunks(rows)) ok(await db().from(table).upsert(part, conflict ? { onConflict: conflict } : undefined))
}
const today = () => new Date().toISOString().slice(0, 10)

async function setSource(kind, patch) {
  ok(await db().from('sources').update(patch).eq('kind', kind))
}

// Si ya hay una sincronización en marcha (p. ej. la que lanza la app al abrirse y, a la vez, «Sincronizar ahora»),
// no se arranca otra: dos a la vez borran y reescriben los movimientos a la par y chocan. Se espera a que acabe
// la que está en marcha y se devuelve su resultado.
async function waitForRun(id, { timeout = 50000 } = {}) {
  const end = Date.now() + timeout
  for (;;) {
    const r = ok(await db().from('sync_runs').select('status, summary').eq('id', id).single())
    if (r.status !== 'running') {
      if (r.status === 'error') throw new Error(r.summary?.error ?? 'La sincronización en marcha falló')
      return { status: r.status === 'skipped' ? 'skipped' : 'joined', summary: r.summary }
    }
    if (Date.now() > end) return { status: 'busy' }
    await new Promise((res) => setTimeout(res, 2000))
  }
}

export async function runSync({ trigger = 'manual', force = false } = {}) {
  const since = new Date(Date.now() - 3 * 60e3).toISOString() // una «en marcha» de hace más de 3 min se dio por muerta
  const running = ok(await db().from('sync_runs').select('id').eq('status', 'running').gte('started_at', since).order('started_at', { ascending: false }).limit(1))[0]
  if (running) return waitForRun(running.id)
  const run = ok(await db().from('sync_runs').insert({ trigger }).select('id').single())
  const summary = {}
  try {
    const sources = ok(await db().from('sources').select('*'))
    const pp = sources.find((s) => s.kind === 'portfolio_performance' && s.drive_file_id)
    const xl = sources.find((s) => s.kind === 'excel' && s.drive_file_id)
    if (!pp) throw new Error('Elige primero el archivo de Portfolio Performance en Ajustes')
    const token = await accessToken()

    // Metadatos: ¿cambió algo desde la última lectura?
    const ppMeta = await fileMeta(pp.drive_file_id, token)
    const xlMeta = xl ? await fileMeta(xl.drive_file_id, token) : null
    const changed = force || ppMeta.modifiedTime !== pp.modified_time || (xlMeta && xlMeta.modifiedTime !== xl.modified_time)
    const lastSnap = ok(await db().from('snapshots').select('date').order('date', { ascending: false }).limit(1))
    if (!changed && lastSnap[0]?.date === today()) {
      ok(await db().from('sync_runs').update({ status: 'skipped', finished_at: new Date().toISOString(), summary: { motivo: 'Sin cambios desde la última lectura' } }).eq('id', run.id))
      return { status: 'skipped' }
    }

    // Portfolio Performance
    let model
    try {
      model = normalize(decodePortfolio(await download(pp.drive_file_id, token)))
    } catch (e) { await setSource('portfolio_performance', { status: 'error', error: e.message }); throw e }

    // Excel u hoja de Google
    let excel = null
    if (xl) {
      try {
        const buf = xlMeta.mimeType === SHEET_MIME ? await exportFile(xl.drive_file_id, XLSX_MIME, token) : await download(xl.drive_file_id, token)
        excel = readCartera(buf)
      } catch (e) { await setSource('excel', { status: 'error', error: e.message }); throw e }
    }

    // Comprobación antes de guardar
    let h = computeHoldings(model)
    if (!model.transactions.length || !Number.isFinite(h.total)) throw new Error('El archivo de Portfolio Performance no tiene movimientos válidos')

    // Valores y precios
    const securities = model.securities.map((s) => {
      const xa = excel ? matchExcel(s, excel.assets) : null
      return { id: s.id, name: s.name, isin: s.isin ?? xa?.isin ?? null, ticker: s.ticker, yahoo_symbol: yahooSymbol(xa?.ticker), currency: s.currency, retired: s.retired, attributes: s.attributes, source: 'portfolio_performance' }
    })
    if (excel?.bitcoin) securities.push({ id: 'BTC', name: 'Bitcoin', isin: null, ticker: 'BTC', yahoo_symbol: 'BTC-EUR', currency: 'EUR', retired: false, attributes: {}, source: 'excel' })
    await replaceAll('securities', securities, 'id')
    const prices = model.securities.flatMap((s) => {
      const byDate = new Map(s.prices.map((p) => [p.date, p.close]))
      return [...byDate].map(([date, close]) => ({ security_id: s.id, date, close, source: 'portfolio_performance' }))
    })
    // Cotizaciones al día desde Yahoo para lo que tienes en cartera (PP solo guarda precios cuando lo abres)
    let yahoo = { rows: [], skipped: [] }
    try {
      const bySym = new Map(securities.map((s) => [s.id, s.yahoo_symbol]))
      const items = h.positions.filter((p) => p.open).map((p) => {
        const s = model.securities.find((x) => x.id === p.security)
        return { id: p.security, symbol: bySym.get(p.security), currency: s?.currency, last: s?.prices.at(-1) }
      })
      yahoo = await latestCloses(items)
      for (const r of yahoo.rows) model.securities.find((x) => x.id === r.security_id)?.prices.push({ date: r.date, close: r.close })
      if (yahoo.rows.length) h = computeHoldings(model)
    } catch (e) { yahoo.skipped.push({ error: e.message }) }
    prices.push(...yahoo.rows)
    // Bitcoin: el Excel solo da el precio del día en que se sincroniza; se completan con Yahoo los cierres diarios del último año que falten
    if (excel?.bitcoin) {
      try {
        const have = new Set(ok(await db().from('prices').select('date').eq('security_id', 'BTC').gte('date', new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10)).limit(1000)).map((r) => r.date))
        const btc = await latestCloses([{ id: 'BTC', symbol: 'BTC-EUR', currency: 'EUR', last: null }], { days: 400 })
        const add = btc.rows.filter((r) => !have.has(r.date))
        prices.push(...add); yahoo.btc = add.length
      } catch (e) { yahoo.skipped.push({ id: 'BTC', error: e.message }) }
    }
    if (excel?.bitcoin?.price) prices.push({ security_id: 'BTC', date: today(), close: excel.bitcoin.price, source: 'excel' })
    await replaceAll('prices', prices, 'security_id,date')

    // Movimientos: PP es la fuente de la verdad → se reemplazan enteros
    ok(await db().from('transactions').delete().neq('id', ''))
    await replaceAll('transactions', model.transactions.map((t) => ({
      id: t.id, type: t.type, date: t.date, account: t.account, portfolio: t.portfolio, security_id: t.security,
      amount: t.amount, shares: t.shares, fees: t.fees, taxes: t.taxes, ex_date: t.exDate, note: t.note,
    })))
    if (excel?.bitcoin?.units) {
      ok(await db().from('transactions').upsert({ id: 'BTC-saldo', type: 'BALANCE', date: today(), security_id: 'BTC', amount: excel.bitcoin.units * (excel.bitcoin.entryPrice ?? 0), shares: excel.bitcoin.units, note: 'Saldo de Bitcoin leído del Excel' }, { onConflict: 'id' }))
    }

    // Clasificaciones (regiones MSCI, industrias GICS)
    ok(await db().from('classification_assignments').delete().neq('taxonomy', ''))
    ok(await db().from('classifications').delete().neq('taxonomy', ''))
    await replaceAll('classifications', model.taxonomies.flatMap((t) => t.classifications.map((c) => ({ taxonomy: t.name, id: c.id, parent_id: c.parentId, name: c.name, color: c.color }))))
    const known = new Set(securities.map((s) => s.id))
    await replaceAll('classification_assignments', model.taxonomies.flatMap((t) => t.classifications.flatMap((c) =>
      c.assignments.filter((a) => known.has(a.security)).map((a) => ({ taxonomy: t.name, classification_id: c.id, security_id: a.security, weight: a.weight })))))

    // Datos del Excel: clase de activo, frecuencia de pago y plan
    if (excel) {
      const assets = new Map(excel.assets.map((a) => [`${a.classCode}|${a.name}`, { isin: a.isin, name: a.name, class_code: a.classCode, annual_dividend: a.annualDividend, payments_per_year: a.paymentsPerYear, ticker: a.ticker ?? null }]))
      ok(await db().from('excel_assets').delete().neq('name', ''))
      // La columna ticker se añadió después: si aún no existe en Supabase, se guarda sin ella
      try { await replaceAll('excel_assets', [...assets.values()]) } catch (e) {
        if (!/ticker/.test(e.message)) throw e
        await replaceAll('excel_assets', [...assets.values()].map(({ ticker, ...r }) => r))
      }
      const plan = new Map()
      for (const p of excel.plan) {
        const k = `${p.month}|${p.classCode}|${p.name}`
        plan.set(k, { month: p.month, class_code: p.classCode, isin: p.isin, name: p.name, amount: (plan.get(k)?.amount ?? 0) + p.amount })
      }
      ok(await db().from('plan_contributions').delete().neq('name', ''))
      await replaceAll('plan_contributions', [...plan.values()])
    }

    // Foto del día
    const contributed = model.transactions.reduce((s, t) => s + (t.type === 'DEPOSIT' ? t.amount : t.type === 'REMOVAL' ? -t.amount : 0), 0)
    const bitcoin = excel?.bitcoin?.value ?? 0
    const snapshot = {
      date: today(), total: h.total + bitcoin, invested: h.invested, cash: h.cash, bitcoin, contributed,
      positions: h.positions.filter((p) => p.open).map(({ security, name, isin, shares, avgCost, price, priceDate, value, unrealized, dividends }) => ({ security, name, isin, shares, avgCost, price, priceDate, value, unrealized, dividends })),
    }
    ok(await db().from('snapshots').upsert(snapshot, { onConflict: 'date' }))

    const now = new Date().toISOString()
    await setSource('portfolio_performance', { file_name: ppMeta.name, modified_time: ppMeta.modifiedTime, last_synced_at: now, status: 'ok', error: null })
    if (xl) await setSource('excel', { file_name: xlMeta.name, modified_time: xlMeta.modifiedTime, last_synced_at: now, status: 'ok', error: null })

    Object.assign(summary, {
      valores: securities.length, movimientos: model.transactions.length, precios: prices.length,
      posiciones: snapshot.positions.length, patrimonio: Math.round(snapshot.total * 100) / 100,
      efectivo: Math.round(h.cash * 100) / 100, bitcoin,
      cotizaciones_yahoo: yahoo.rows.length, bitcoin_yahoo: yahoo.btc ?? 0, ...(yahoo.skipped.length ? { yahoo_sin_usar: yahoo.skipped } : {}),
    })
    ok(await db().from('sync_runs').update({ status: 'ok', finished_at: now, summary }).eq('id', run.id))
    return { status: 'ok', summary }
  } catch (e) {
    await db().from('sync_runs').update({ status: 'error', finished_at: new Date().toISOString(), summary: { error: e.message } }).eq('id', run.id)
    throw e
  }
}
