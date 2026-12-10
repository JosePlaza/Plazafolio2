// Ficha de un activo: datos actuales (fila de Cartera), cotización, compras y ventas, precio medio en el tiempo y sus movimientos
const r2 = (n) => (n == null || !isFinite(n) ? null : Math.round(n * 100) / 100)
const r4 = (n) => (n == null || !isFinite(n) ? null : Math.round(n * 1e4) / 1e4)
const TYPES = ['PURCHASE', 'SALE', 'DIVIDEND', 'INBOUND_DELIVERY', 'OUTBOUND_DELIVERY']

export function buildAsset(model, row, { today = new Date().toISOString().slice(0, 10) } = {}) {
  const sec = model.securities.find((s) => s.id === row.id)
  const tx = model.transactions.filter((t) => t.security === row.id && TYPES.includes(t.type))
  const first = tx.find((t) => t.type === 'PURCHASE' || t.type === 'INBOUND_DELIVERY')?.date ?? null
  const from = first ? new Date(Date.parse(first) - 45 * 864e5).toISOString().slice(0, 10) : new Date(Date.parse(today) - 365 * 864e5).toISOString().slice(0, 10)
  // Todo el histórico: diario desde 45 días antes de la primera compra, un punto por semana antes (para no cargar de más)
  const all = sec?.prices ?? []
  const wk = (d) => Math.floor((Date.parse(d) / 864e5 + 3) / 7) // semanas de lunes a domingo
  const prices = all.filter((p, i) => p.date >= from || i === all.length - 1 || wk(all[i + 1].date) !== wk(p.date)).map((p) => [p.date, r4(p.close)])

  // Precio medio tras cada operación (con comisiones), como escalón
  let shares = 0, cost = 0
  const avg = []
  const trades = []
  for (const t of tx) {
    if (t.type === 'PURCHASE' || t.type === 'INBOUND_DELIVERY') { shares += t.shares; cost += t.amount }
    else if (t.type === 'SALE' || t.type === 'OUTBOUND_DELIVERY') { const a = shares ? cost / shares : 0; shares -= t.shares; cost -= a * t.shares; if (shares < 1e-6) { shares = 0; cost = 0 } }
    else continue
    if (t.shares) trades.push({ date: t.date, type: t.type === 'SALE' || t.type === 'OUTBOUND_DELIVERY' ? 'SALE' : 'PURCHASE', shares: r4(t.shares), amount: r2(t.amount), price: r4((t.amount - (t.type === 'SALE' ? -t.fees : t.fees)) / t.shares), fees: r2(t.fees) })
    avg.push([t.date, shares ? r4(cost / shares) : null])
  }
  if (avg.length) avg.push([today, avg.at(-1)[1]])

  const movements = [...tx].reverse().map((t) => ({ date: t.date, type: t.type === 'INBOUND_DELIVERY' ? 'PURCHASE' : t.type === 'OUTBOUND_DELIVERY' ? 'SALE' : t.type,
    shares: t.shares ? r4(t.shares) : null, amount: r2(t.amount), fees: r2(t.fees) || null, taxes: r2(t.taxes) || null,
    price: t.shares && t.type !== 'DIVIDEND' ? r4((t.amount + (t.type === 'SALE' ? t.fees : -t.fees)) / t.shares) : null }))
  const divs = tx.filter((t) => t.type === 'DIVIDEND')

  return {
    asOf: today, ...row, prices, avg, trades, movements,
    totals: { bought: r2(tx.filter((t) => t.type === 'PURCHASE').reduce((a, t) => a + t.amount, 0)), sold: r2(tx.filter((t) => t.type === 'SALE').reduce((a, t) => a + t.amount, 0)),
      dividends: r2(divs.reduce((a, t) => a + t.amount, 0)), withheld: r2(divs.reduce((a, t) => a + t.taxes, 0)), fees: r2(tx.reduce((a, t) => a + t.fees, 0)), count: tx.length },
  }
}
