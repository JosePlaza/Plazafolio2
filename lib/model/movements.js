// Movimientos: operaciones, flujo de caja mensual frente al plan, y ventas con coste FIFO y resumen fiscal por año
import { short } from './portfolio.js'

const r2 = (n) => (n == null || !isFinite(n) ? null : Math.round(n * 100) / 100)
const DAY = 864e5
const CASH_SIGN = { DEPOSIT: 1, REMOVAL: -1, INTEREST: 1, INTEREST_CHARGE: -1, DIVIDEND: 1, PURCHASE: -1, SALE: 1, FEE: -1, FEE_REFUND: 1, TAX: -1, TAX_REFUND: 1 }
const mode = (arr) => { const c = new Map(); for (const v of arr) c.set(v, (c.get(v) ?? 0) + 1); return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null }
const addMonths = (key, n) => { const [y, m] = key.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7) }

export function buildMovements(model, { plan = [], today = new Date().toISOString().slice(0, 10) } = {}) {
  const byId = new Map(model.securities.map((s) => [s.id, s]))
  const tx = model.transactions.filter((t) => CASH_SIGN[t.type] || t.type === 'INBOUND_DELIVERY' || t.type === 'OUTBOUND_DELIVERY')

  // Operaciones (lo más reciente primero); importe con el signo del efectivo
  const ops = tx.map((t) => {
    const s = t.security ? byId.get(t.security) : null
    return { d: t.date, t: t.type, n: s?.name ?? null, k: s ? short(s) : null, sh: t.shares ? Math.round(t.shares * 1e6) / 1e6 : null,
      a: r2((CASH_SIGN[t.type] ?? 0) * t.amount), f: r2(t.fees) || null, x: r2(t.taxes) || null }
  }).reverse()

  // Flujo mensual
  const budget = new Map(plan.filter((p) => p.class_code === 'BUDGET').map((p) => [p.month, Number(p.amount)]))
  const first = tx[0]?.date.slice(0, 7) ?? today.slice(0, 7)
  const months = []
  let cash = 0, k = 0
  for (let m = first; m <= today.slice(0, 7); m = addMonths(m, 1)) {
    const row = { month: m, deposits: 0, removals: 0, bought: 0, sold: 0, income: 0, costs: 0, cash: 0, budget: budget.get(m) ?? null }
    for (; k < tx.length && tx[k].date.slice(0, 7) <= m; k++) {
      const t = tx[k]
      if (t.account && CASH_SIGN[t.type]) cash += CASH_SIGN[t.type] * t.amount
      if (t.type === 'DEPOSIT') row.deposits += t.amount
      if (t.type === 'REMOVAL') row.removals += t.amount
      if (t.type === 'PURCHASE') row.bought += t.amount
      if (t.type === 'SALE') row.sold += t.amount
      if (t.type === 'DIVIDEND' || t.type === 'INTEREST') row.income += t.amount
      row.costs += t.fees + t.taxes + (t.type === 'FEE' || t.type === 'TAX' ? t.amount : 0)
    }
    for (const f of ['deposits', 'removals', 'bought', 'sold', 'income', 'costs']) row[f] = r2(row[f])
    row.net = r2(row.deposits - row.removals)
    row.cash = r2(cash)
    months.push(row)
  }

  // Ventas con coste FIFO (las primeras compradas son las primeras vendidas)
  const lots = new Map()
  const sales = []
  for (const t of model.transactions) {
    if (!t.security) continue
    const q = lots.get(t.security) ?? lots.set(t.security, []).get(t.security)
    if ((t.type === 'PURCHASE' || t.type === 'INBOUND_DELIVERY') && t.shares) q.push({ date: t.date, shares: t.shares, unit: t.amount / t.shares })
    if ((t.type === 'SALE' || t.type === 'OUTBOUND_DELIVERY') && t.shares) {
      let left = t.shares, cost = 0, firstDate = q[0]?.date ?? t.date
      while (left > 1e-9 && q.length) {
        const l = q[0], take = Math.min(l.shares, left)
        cost += take * l.unit; l.shares -= take; left -= take
        if (l.shares < 1e-9) q.shift()
      }
      if (t.type !== 'SALE') continue
      const s = byId.get(t.security)
      const gain = t.amount - cost
      // Regla de los dos meses: una pérdida no se puede compensar si recompras el mismo valor dos meses antes o después
      // (compras en los 2 meses siguientes, o en los 2 anteriores si tras la venta sigues teniendo títulos)
      const still = q.reduce((a, l) => a + l.shares, 0) > 1e-6
      const near = gain < 0 && model.transactions.some((x) => x.security === t.security && x.type === 'PURCHASE' && (
        (x.date > t.date && Date.parse(x.date) - Date.parse(t.date) <= 61 * DAY) || (still && x.date < t.date && Date.parse(t.date) - Date.parse(x.date) <= 61 * DAY)))
      sales.push({ date: t.date, name: s.name, ticker: short(s), shares: r2(t.shares), proceeds: r2(t.amount), cost: r2(cost), gain: r2(gain), fees: r2(t.fees),
        days: Math.round((Date.parse(t.date) - Date.parse(firstDate)) / DAY), deferred: near })
    }
  }
  sales.reverse()

  // Resumen fiscal por año (estimación)
  const years = new Map()
  const Y = (y) => years.get(y) ?? years.set(y, { year: y, gains: 0, losses: 0, deferred: 0, dividendsGross: 0, withheld: 0, interest: 0, sales: 0 }).get(y)
  for (const s of sales) { const y = Y(s.date.slice(0, 4)); y.sales++; if (s.gain >= 0) y.gains += s.gain; else if (s.deferred) y.deferred += s.gain; else y.losses += s.gain }
  for (const t of model.transactions) {
    if (t.type === 'DIVIDEND') { const y = Y(t.date.slice(0, 4)); y.dividendsGross += t.amount + t.taxes + t.fees; y.withheld += t.taxes }
    if (t.type === 'INTEREST') Y(t.date.slice(0, 4)).interest += t.amount
  }
  const tax = [...years.values()].sort((a, b) => b.year.localeCompare(a.year)).map((y) => ({ ...Object.fromEntries(Object.entries(y).map(([k2, v]) => [k2, typeof v === 'number' && k2 !== 'sales' ? r2(v) : v])), net: r2(y.gains + y.losses) }))

  const last12 = months.slice(-12)
  return {
    asOf: today, count: ops.length, since: tx[0]?.date ?? null, ops, months, sales, tax,
    avgNet12: r2(last12.reduce((a, m) => a + m.net, 0) / (last12.length || 1)),
    planMonthly: mode([...budget.values()]) ?? 715,
  }
}
