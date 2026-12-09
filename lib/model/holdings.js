// Posiciones, coste medio (con comisiones), plusvalías realizadas y efectivo, a partir de los movimientos.
const CASH_SIGN = {
  DEPOSIT: 1, REMOVAL: -1, INTEREST: 1, INTEREST_CHARGE: -1, DIVIDEND: 1,
  PURCHASE: -1, SALE: 1, FEE: -1, FEE_REFUND: 1, TAX: -1, TAX_REFUND: 1,
}

export function lastPrice(security, onDate) {
  const p = onDate ? security.prices.filter((x) => x.date <= onDate) : security.prices
  return p.length ? p.at(-1) : null
}

export function computeHoldings(model, onDate) {
  const pos = new Map()
  const get = (id) => pos.get(id) ?? pos.set(id, { shares: 0, cost: 0, realized: 0, dividends: 0, fees: 0, taxes: 0 }).get(id)
  let cash = 0
  for (const t of model.transactions) {
    if (onDate && t.date > onDate) break
    if (t.account && CASH_SIGN[t.type]) cash += CASH_SIGN[t.type] * t.amount
    if (!t.security) continue
    const h = get(t.security)
    if (t.type === 'PURCHASE' || t.type === 'INBOUND_DELIVERY') {
      h.shares += t.shares; h.cost += t.amount; h.fees += t.fees
    } else if (t.type === 'SALE' || t.type === 'OUTBOUND_DELIVERY') {
      const avg = h.shares > 0 ? h.cost / h.shares : 0
      const costOut = avg * t.shares
      h.realized += t.amount - costOut
      h.shares -= t.shares; h.cost -= costOut; h.fees += t.fees
      if (h.shares < 1e-6) { h.shares = 0; h.cost = 0 }
    } else if (t.type === 'DIVIDEND') {
      h.dividends += t.amount; h.taxes += t.taxes
    }
  }
  const byId = new Map(model.securities.map((s) => [s.id, s]))
  const rows = [...pos.entries()].map(([id, h]) => {
    const s = byId.get(id)
    const p = lastPrice(s, onDate)
    const value = p ? h.shares * p.close : 0
    return {
      security: id, name: s.name, isin: s.isin, ticker: s.ticker,
      shares: h.shares, avgCost: h.shares ? h.cost / h.shares : 0, cost: h.cost,
      price: p?.close ?? null, priceDate: p?.date ?? null, value,
      unrealized: h.shares ? value - h.cost : 0, realized: h.realized,
      dividends: h.dividends, fees: h.fees, taxes: h.taxes, open: h.shares > 0,
    }
  })
  const open = rows.filter((r) => r.open)
  const invested = open.reduce((s, r) => s + r.value, 0)
  return { asOf: onDate ?? null, cash, invested, total: invested + cash, positions: rows }
}
