// Cotizaciones al día: cierres diarios de Yahoo Finance posteriores al último precio que tiene Portfolio Performance,
// pasados a la divisa del valor. Así el precio no depende de abrir PP. Si luego PP trae ese mismo día, manda PP.
import YahooFinance from 'yahoo-finance2'

let client
const yf = () => (client ??= new YahooFinance({ suppressNotices: ['yahooSurvey'] }))
export const _setClient = (c) => { client = c } // para pruebas
const iso = (d) => new Date(d).toISOString().slice(0, 10)
// Hoy en Madrid: la sesión de hoy aún no tiene cierre, solo se usan días anteriores
export const todayMadrid = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(now)

// Peniques y agorot cotizan en centésimas
const UNIT = { GBp: ['GBP', 0.01], GBX: ['GBP', 0.01], ZAc: ['ZAR', 0.01], ILA: ['ILS', 0.01] }

async function daily(symbol, period1) {
  const c = await yf().chart(symbol, { period1, interval: '1d', return: 'array' }, { validateResult: false })
  return { currency: c.meta?.currency ?? null, points: (c.quotes ?? []).filter((q) => q.close != null).map((q) => [iso(q.date), q.close]) }
}

// items: [{ id, symbol, currency, last: { date, close } }] → filas para la tabla prices
export async function latestCloses(items, { today = todayMadrid(), deadline = Date.now() + 15000, days = 14 } = {}) {
  const period1 = new Date(Date.parse(today) - days * 864e5)
  const fxCache = new Map()
  const fx = (pair) => { if (!fxCache.has(pair)) fxCache.set(pair, daily(`${pair}=X`, period1)); return fxCache.get(pair) }
  const rows = [], skipped = []
  const one = async (it) => {
    const y = await daily(it.symbol, period1)
    const [cur, k] = UNIT[y.currency] ?? [y.currency, 1]
    let pts = y.points.filter(([d]) => d < today && (!it.last || d > it.last.date)).map(([d, v]) => [d, v * k])
    if (!pts.length) return
    const target = it.currency || cur
    if (cur && target && cur !== target) {
      const f = await fx(`${cur}${target}`)
      if (!f.points.length) throw new Error(`sin cambio ${cur}${target}`)
      pts = pts.map(([d, v]) => { const r = f.points.filter(([fd]) => fd <= d).at(-1) ?? f.points[0]; return [d, v * r[1]] })
    }
    // Si no se parece al último precio de PP, es otra acción u otro mercado: no se usa
    if (it.last) {
      const ratio = pts[0][1] / it.last.close
      if (!(ratio > 0.75 && ratio < 1.33)) { skipped.push({ id: it.id, symbol: it.symbol, ratio: Math.round(ratio * 100) / 100 }); return }
    }
    for (const [date, close] of pts) rows.push({ security_id: it.id, date, close: Math.round(close * 1e4) / 1e4, source: 'yahoo' })
  }
  const todo = items.filter((i) => i.symbol)
  for (let i = 0; i < todo.length; i += 6) {
    if (Date.now() > deadline) { skipped.push({ timeout: todo.length - i }); break }
    await Promise.all(todo.slice(i, i + 6).map((it) => one(it).catch((e) => skipped.push({ id: it.id, symbol: it.symbol, error: e.message }))))
  }
  return { rows, skipped }
}
