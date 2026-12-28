// Variación del precio en varios periodos: 1D (último cierre frente al anterior) y 1M, 3M, 6M, 1A
// (último precio frente al último que hubiera en esa fecha). null si el histórico no llega.
const back = (iso, months) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - months); return d.toISOString().slice(0, 10) }
const pct = (a, b) => (a != null && b ? Math.round((a / b - 1) * 1e4) / 100 : null)
export const PERIODS = { '1M': 1, '3M': 3, '6M': 6, '1A': 12 }

export function periodChanges(prices = []) {
  const last = prices.at(-1)
  if (!last) return { '1D': null, '1M': null, '3M': null, '6M': null, '1A': null }
  const out = { '1D': pct(last.close, prices.at(-2)?.close) }
  for (const [k, m] of Object.entries(PERIODS)) {
    const target = back(last.date, m)
    let base = null
    for (const p of prices) { if (p.date > target) break; base = p }
    out[k] = base ? pct(last.close, base.close) : null
  }
  return out
}
