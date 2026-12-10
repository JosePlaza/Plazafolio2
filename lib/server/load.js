// Carga desde Supabase el modelo de la cartera (mismo formato que normalize()), paginando las tablas grandes
import { db, ok } from './supabase.js'

async function all(table, select, order, filter = (q) => q) {
  // Primera página con el total y el resto en paralelo (antes: una petición detrás de otra)
  const page = (from) => {
    let q = filter(db().from(table).select(select, from === 0 ? { count: 'exact' } : undefined).range(from, from + 999))
    if (order) q = q.order(order[0], { ascending: true }).order(order[1] ?? order[0], { ascending: true })
    return q
  }
  const first = await page(0)
  const rows = ok(first)
  const count = first.count ?? rows.length
  if (count <= 1000) return rows
  const rest = await Promise.all(Array.from({ length: Math.ceil(count / 1000) - 1 }, (_, i) => page((i + 1) * 1000).then(ok)))
  return rows.concat(...rest)
}

// Taxonomías (sector GICS, región MSCI) con sus asignaciones
export async function loadTaxonomies() {
  const [classes, assigns] = await Promise.all([
    all('classifications', 'taxonomy, id, parent_id, name'),
    all('classification_assignments', 'taxonomy, classification_id, security_id, weight'),
  ])
  const byTax = new Map()
  for (const c of classes) {
    if (!byTax.has(c.taxonomy)) byTax.set(c.taxonomy, { name: c.taxonomy, classifications: [] })
    byTax.get(c.taxonomy).classifications.push({ id: c.id, parentId: c.parent_id, name: c.name, assignments: [] })
  }
  for (const a of assigns) {
    const c = byTax.get(a.taxonomy)?.classifications.find((x) => x.id === a.classification_id)
    c?.assignments.push({ security: a.security_id, weight: Number(a.weight) })
  }
  return [...byTax.values()]
}

// Bitcoin: unidades y precio medio (fila BALANCE del Excel) y último precio
export async function loadBitcoin() {
  const [bal, price, snap] = await Promise.all([
    db().from('transactions').select('shares, amount').eq('id', 'BTC-saldo').then(ok),
    db().from('prices').select('close, date').eq('security_id', 'BTC').order('date', { ascending: false }).limit(1).then(ok),
    db().from('snapshots').select('bitcoin').order('date', { ascending: false }).limit(1).then(ok),
  ])
  if (!bal.length) return null
  const units = Number(bal[0].shares), cost = Number(bal[0].amount)
  return { units, entryPrice: units ? cost / units : null, price: price[0] ? Number(price[0].close) : null, value: snap[0] ? Number(snap[0].bitcoin) : null }
}

export async function loadModel() {
  // Solo hacen falta los precios desde el primer movimiento (con unos días de margen)
  const firstTx = ok(await db().from('transactions').select('date').order('date', { ascending: true }).limit(1))[0]?.date
  const since = firstTx ? new Date(Date.parse(firstTx) - 10 * 864e5).toISOString().slice(0, 10) : '1900-01-01'
  const [securities, prices, transactions, excelAssets] = await Promise.all([
    all('securities', 'id, name, isin, ticker, yahoo_symbol, currency, retired, source'),
    all('prices', 'security_id, date, close', ['security_id', 'date'], (q) => q.gte('date', since)),
    all('transactions', 'id, type, date, account, portfolio, security_id, amount, shares, fees, taxes', ['date', 'id']),
    all('excel_assets', '*'),
  ])
  const bySec = new Map(securities.map((s) => [s.id, { ...s, prices: [] }]))
  for (const p of prices) bySec.get(p.security_id)?.prices.push({ date: p.date, close: Number(p.close) })
  return {
    securities: [...bySec.values()],
    transactions: transactions.filter((t) => t.type !== 'BALANCE').map((t) => ({ ...t, security: t.security_id, amount: Number(t.amount), shares: Number(t.shares), fees: Number(t.fees), taxes: Number(t.taxes) })),
    excelAssets,
  }
}

// Todo el histórico de cotizaciones de un valor (loadModel solo trae desde el primer movimiento)
export async function loadPriceHistory(securityId) {
  const rows = await all('prices', 'date, close', ['date'], (q) => q.eq('security_id', securityId))
  return rows.map((p) => ({ date: p.date, close: Number(p.close) }))
}
