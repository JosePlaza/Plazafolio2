// Puntuación de un activo con el método de Geraldine Weiss (geraldine.js + scoring.js) a partir de precios, dividendos y fundamentales
import { computeAll } from './geraldine.js'
import { computeBuyScore } from './scoring.js'

const YEARS = 12
const r2 = (n) => (n == null || !isFinite(n) ? null : Math.round(n * 100) / 100)

export function scoreAsset({ prices, dividends, fundamentals = [], currency = null }) {
  if (!dividends.length) return { signal: 'sin datos', reason: 'No reparte dividendo' }
  if (dividends.length < 4 || prices.length < 500) return { signal: 'sin datos', reason: 'Menos de dos años de historial' }

  const all = computeAll({ prices, dividends, years: YEARS })
  const rows = [...fundamentals].sort((a, b) => String(b.date).localeCompare(String(a.date)))
  const cashFlow = rows.filter((r) => r.cashDividendsPaid != null || r.commonStockDividendPaid != null)
    .map((r) => ({ dividendsPaid: r.cashDividendsPaid ?? r.commonStockDividendPaid, freeCashFlow: r.freeCashFlow, netIncome: r.netIncome }))
  const income = rows.filter((r) => r.EBITDA != null || r.dilutedAverageShares != null).map((r) => ({ ebitda: r.EBITDA, weightedAverageShsOut: r.dilutedAverageShares ?? r.basicAverageShares }))
  const balance = rows.filter((r) => r.totalDebt != null).map((r) => ({ totalDebt: r.totalDebt }))
  const s = computeBuyScore(all.indicators, all.projection, dividends.map((d) => ({ date: d.date, amount: d.dividend })), cashFlow, { income, balance })
  if (s.signal === 'sin datos') return { signal: 'sin datos', reason: 'Rango de yield insuficiente' }

  const ind = all.indicators
  const since = new Date(Date.now() - 5 * 365 * 864e5).toISOString().slice(0, 10)
  const bands = []
  let lastWeek = ''
  for (const b of all.priceBands) {
    if (b.date < since) continue
    const wk = b.date.slice(0, 8) + (Number(b.date.slice(8)) < 15 ? '0' : '1') // dos puntos al mes
    if (wk === lastWeek) continue
    lastWeek = wk
    bands.push([b.date, r2(b.close), r2(b.undervalued), r2(b.overvalued)])
  }
  const lb = all.priceBands.at(-1)
  if (lb && bands.at(-1)?.[0] !== lb.date) bands.push([lb.date, r2(lb.close), r2(lb.undervalued), r2(lb.overvalued)])
  const byYear = {}
  for (const d of dividends) byYear[d.date.slice(0, 4)] = (byYear[d.date.slice(0, 4)] ?? 0) + d.dividend
  const firstYield = all.dailyYields.find((y) => y.dividendYield > 0)

  return {
    score: s.score, signal: s.signal, heat: s.heat, breakdown: s.breakdown, details: s.details,
    currency, price: r2(ind.currentPrice), yield: r2(ind.currentYield), low: r2(ind.avgLowYield), high: r2(ind.avgHighYield), avg: r2(ind.avgYield),
    undervalued: r2(ind.undervaluedPrice), overvalued: r2(ind.overvaluedPrice),
    toUndervalued: ind.undervaluedPrice ? r2((ind.currentPrice / ind.undervaluedPrice - 1) * 100) : null,
    cagr: r2(all.projection.cagr), historyYears: firstYield ? Math.min(YEARS, Math.round((Date.now() - Date.parse(firstYield.date)) / (365 * 864e5))) : null,
    bands, dividendsByYear: Object.entries(byYear).sort().slice(-12).map(([y, v]) => [y, Math.round(v * 10000) / 10000]),
  }
}
