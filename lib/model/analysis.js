// Análisis: rentabilidad (TTWROR, TIR) frente a MSCI World, riesgo (caídas, volatilidad), diversificación y costes
import { buildPortfolio } from './portfolio.js'

const r2 = (n) => (n == null || !isFinite(n) ? null : Math.round(n * 100) / 100)
const r4 = (n) => Math.round(n * 1e4) / 1e4
const DAY = 864e5
const iso = (ms) => new Date(ms).toISOString().slice(0, 10)
const CASH_SIGN = { DEPOSIT: 1, REMOVAL: -1, INTEREST: 1, INTEREST_CHARGE: -1, DIVIDEND: 1, PURCHASE: -1, SALE: 1, FEE: -1, FEE_REFUND: 1, TAX: -1, TAX_REFUND: 1 }
const BENCH_ISIN = 'IE00B4L5Y983' // iShares Core MSCI World (EUNL)
const SP_ISIN = 'IE00B5BMR087'    // iShares Core S&P 500 (CSSPX)

// TIR anualizada (dinero ponderado) por bisección
function xirr(flows) {
  if (flows.length < 2) return null
  const t0 = Date.parse(flows[0].date)
  const npv = (r) => flows.reduce((a, f) => a + f.amount / Math.pow(1 + r, (Date.parse(f.date) - t0) / (365 * DAY)), 0)
  let lo = -0.99, hi = 10
  if (npv(lo) * npv(hi) > 0) return null
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (npv(lo) * npv(mid) <= 0) hi = mid; else lo = mid }
  return (lo + hi) / 2
}

// Serie diaria: valor del depósito + efectivo, flujos externos, índice TTWROR e índice del MSCI World
export function dailySeries(model, today) {
  const tx = model.transactions
  const start = tx[0].date
  const secs = model.securities.map((s) => ({ id: s.id, prices: s.prices, i: -1 }))
  const priceAt = new Map(secs.map((s) => [s.id, s]))
  const bench = model.securities.find((s) => s.isin === BENCH_ISIN)
  const b = bench ? { prices: bench.prices, i: -1 } : null
  const spSec = model.securities.find((s) => s.isin === SP_ISIN)
  const sp = spSec ? { prices: spSec.prices, i: -1 } : null
  let sp0 = null
  const adv = (s, d) => { while (s.i + 1 < s.prices.length && s.prices[s.i + 1].date <= d) s.i++; return s.i >= 0 ? s.prices[s.i].close : null }
  const shares = new Map()
  let cash = 0, contributed = 0, k = 0, prevV = 0, idx = 1, b0 = null
  const out = []
  for (let t = Date.parse(start); t <= Date.parse(today); t += DAY) {
    const d = iso(t)
    let flow = 0
    for (; k < tx.length && tx[k].date <= d; k++) {
      const x = tx[k]
      if (x.account && CASH_SIGN[x.type]) cash += CASH_SIGN[x.type] * x.amount
      if (x.type === 'DEPOSIT') flow += x.amount
      if (x.type === 'REMOVAL') flow -= x.amount
      if (x.security && (x.type === 'PURCHASE' || x.type === 'INBOUND_DELIVERY')) shares.set(x.security, (shares.get(x.security) ?? 0) + x.shares)
      if (x.security && (x.type === 'SALE' || x.type === 'OUTBOUND_DELIVERY')) shares.set(x.security, (shares.get(x.security) ?? 0) - x.shares)
    }
    contributed += flow
    let v = cash
    for (const s of secs) { const p = adv(s, d); const n = shares.get(s.id); if (n > 1e-9 && p) v += n * p }
    if (prevV > 0) idx *= (v - flow) / prevV
    const bp = b ? adv(b, d) : null
    if (b0 == null && bp) b0 = bp
    const spp = sp ? adv(sp, d) : null
    if (sp0 == null && spp) sp0 = spp
    out.push({ date: d, value: v, flow, contributed, index: idx, bench: bp && b0 ? bp / b0 : null, sp: spp && sp0 ? spp / sp0 : null })
    prevV = v
  }
  return out
}

function drawdown(series, key) {
  let peak = -Infinity, peakDate = null, worst = { dd: 0 }, cur = null
  const dd = []
  for (const p of series) {
    const x = p[key]; if (x == null) { dd.push(null); continue }
    if (x >= peak) {
      if (cur && cur.dd < worst.dd) worst = { ...cur, recovered: p.date }
      if (cur && worst.peak === cur.peak && !worst.recovered) worst.recovered = p.date
      peak = x; peakDate = p.date; cur = null
    }
    const v = x / peak - 1
    dd.push(v)
    if (v < 0 && (!cur || v < cur.dd)) cur = { dd: v, peak: peakDate, trough: p.date, recovered: null }
    if (cur && v < 0 && v > cur.dd) { /* sigue en caída */ }
  }
  if (cur && cur.dd < worst.dd) worst = cur
  const last = series.at(-1)[key]
  return { dd, max: worst.dd ? worst : null, fromPeak: last != null ? last / peak - 1 : null }
}

function volatility(series, key) {
  const r = []
  for (let i = 1; i < series.length; i++) {
    const dow = new Date(series[i].date).getUTCDay()
    if (dow === 0 || dow === 6) continue
    let j = i - 1; while (j > 0 && [0, 6].includes(new Date(series[j].date).getUTCDay())) j--
    const a = series[j][key], b = series[i][key]
    if (a && b) r.push(b / a - 1)
  }
  if (r.length < 20) return null
  const m = r.reduce((s, x) => s + x, 0) / r.length
  return Math.sqrt(r.reduce((s, x) => s + (x - m) ** 2, 0) / (r.length - 1)) * Math.sqrt(252)
}

const CCY = { US: 'USD', CA: 'CAD', GB: 'GBP', ES: 'EUR', FR: 'EUR', DE: 'EUR', NL: 'EUR', IT: 'EUR', BE: 'EUR', PT: 'EUR', CH: 'CHF' }
function exposure(p) {
  if (p.class === 'Bitcoin') return 'Bitcoin'
  if (p.class === 'Oro') return 'Oro'
  const c = CCY[p.isin?.slice(0, 2)]
  if (c) return c
  if (/Am[ée]ricas|Norteam/i.test(p.region)) return 'USD'
  if (/Europa/i.test(p.region)) return 'EUR'
  return 'Mixta (global)'
}

export function buildAnalysis(model, { taxonomies = [], bitcoin = null, rules = {}, today = new Date().toISOString().slice(0, 10) } = {}) {
  const s = dailySeries(model, today)
  const last = s.at(-1)
  const t0 = Date.parse(s[0].date), days = (Date.parse(today) - t0) / DAY
  const ttwror = last.index - 1
  const annual = (x) => (days >= 365 ? Math.pow(1 + x, 365 / days) - 1 : null)

  // TIR: aportaciones negativas, retiradas positivas y el valor final
  const flows = s.filter((p) => p.flow).map((p) => ({ date: p.date, amount: -p.flow }))
  flows.push({ date: today, amount: last.value })
  const irr = xirr(flows)

  const ddP = drawdown(s, 'index'), ddB = drawdown(s, 'bench')

  // Diversificación (incluye Bitcoin)
  const pf = buildPortfolio(model, { taxonomies, bitcoin, today })
  const groupBy = (f) => {
    const m = new Map()
    for (const p of pf.positions) { const k = f(p) ?? 'Sin dato'; m.set(k, (m.get(k) ?? 0) + p.weight) }
    return [...m].map(([name, weight]) => ({ name, weight: r4(weight) })).sort((a, b) => b.weight - a.weight)
  }
  const top = pf.positions.slice(0, 10).map((p) => ({ ticker: p.ticker, name: p.name, weight: r4(p.weight) }))

  // Costes
  const since12 = iso(Date.parse(today) - 365 * DAY)
  const fee = (t) => t.fees + (t.type === 'FEE' ? t.amount : 0) - (t.type === 'FEE_REFUND' ? t.amount : 0)
  const feesAll = model.transactions.reduce((a, t) => a + fee(t), 0)
  const fees12 = model.transactions.filter((t) => t.date > since12).reduce((a, t) => a + fee(t), 0)
  const divs12 = model.transactions.filter((t) => t.type === 'DIVIDEND' && t.date > since12)
  const tax12 = divs12.reduce((a, t) => a + t.taxes, 0), net12 = divs12.reduce((a, t) => a + t.amount, 0)
  const taxAll = model.transactions.filter((t) => t.type === 'DIVIDEND').reduce((a, t) => a + t.taxes, 0)
  const trades = model.transactions.filter((t) => t.type === 'PURCHASE' || t.type === 'SALE')
  const paidTrades = trades.filter((t) => t.fees > 0).length

  return {
    asOf: today, start: s[0].date, scope: 'Trade Republic (valores y efectivo), sin Bitcoin',
    benchmark: model.securities.some((x) => x.isin === BENCH_ISIN) ? 'iShares Core MSCI World (EUNL)' : null,
    benchmarkSp: model.securities.some((x) => x.isin === SP_ISIN) ? 'iShares Core S&P 500 (CSSPX)' : null,
    positionMax: (rules.positionMax ?? 10) / 100,
    riskReturn: riskReturn(model, pf, s, today),
    returns: { ttwror: r2(ttwror * 100), ttwrorAnnual: r2(annual(ttwror) * 100), irr: r2(irr * 100), bench: last.bench ? r2((last.bench - 1) * 100) : null,
      value: r2(last.value), contributed: r2(last.contributed), gain: r2(last.value - last.contributed), days: Math.round(days) },
    series: s.map((p, i) => [p.date, r4(p.index), p.bench == null ? null : r4(p.bench), Math.round(p.value), Math.round(p.contributed), ddP.dd[i] == null ? null : r4(ddP.dd[i]), ddB.dd[i] == null ? null : r4(ddB.dd[i]), p.sp == null ? null : r4(p.sp)]),
    risk: {
      maxDrawdown: ddP.max ? { pct: r2(ddP.max.dd * 100), peak: ddP.max.peak, trough: ddP.max.trough, recovered: ddP.max.recovered ?? null,
        days: Math.round((Date.parse(ddP.max.recovered ?? today) - Date.parse(ddP.max.peak)) / DAY) } : null,
      benchMaxDrawdown: ddB.max ? r2(ddB.max.dd * 100) : null,
      volatility: r2(volatility(s, 'index') * 100), benchVolatility: r2(volatility(s, 'bench') * 100),
      fromPeak: r2(ddP.fromPeak * 100), benchFromPeak: r2(ddB.fromPeak * 100),
    },
    diversification: { total: pf.total, count: pf.positions.length, top5: r4(pf.positions.slice(0, 5).reduce((a, p) => a + p.weight, 0)), top,
      region: groupBy((p) => p.region), sector: groupBy((p) => p.sector), class: groupBy((p) => p.class), currency: groupBy(exposure) },
    costs: { feesAll: r2(feesAll), fees12m: r2(fees12), tax12m: r2(tax12), taxAll: r2(taxAll), dividends12m: r2(net12),
      feesOnValue: r2((fees12 / last.value) * 100), taxOnValue: r2((tax12 / last.value) * 100), feesOnDividends: net12 ? r2((fees12 / net12) * 100) : null,
      trades: trades.length, paidTrades, freeTrades: trades.length - paidTrades },
  }
}

// Rentabilidad (precio, último año) frente a volatilidad anualizada de cada posición, la cartera y los índices
function stats(prices, today) {
  const from = new Date(Date.parse(today) - 365 * DAY).toISOString().slice(0, 10)
  const p = prices.filter((x) => x.date >= from && x.date <= today && new Date(x.date).getUTCDay() % 6 !== 0)
  if (p.length < 150 || Date.parse(p[0].date) > Date.parse(from) + 60 * DAY) return null
  const r = p.slice(1).map((x, i) => x.close / p[i].close - 1)
  const m = r.reduce((a, x) => a + x, 0) / r.length
  const vol = Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / (r.length - 1)) * Math.sqrt(252)
  return { ret: r2((p.at(-1).close / p[0].close - 1) * 100), vol: r2(vol * 100) }
}
function riskReturn(model, pf, series, today) {
  const byId = new Map(model.securities.map((x) => [x.id, x]))
  const points = []
  for (const p of pf.positions) {
    const sec = byId.get(p.id)
    const st = sec ? stats(sec.prices, today) : null
    if (st) points.push({ ticker: p.ticker, name: p.name, weight: r4(p.weight), ...st })
  }
  const idx = (key) => stats(series.filter((x) => x[key] != null).map((x) => ({ date: x.date, close: x[key] })), today)
  const sec = (isin) => { const x = model.securities.find((y) => y.isin === isin); return x ? stats(x.prices, today) : null }
  return { points, portfolio: idx('index'), msci: sec(BENCH_ISIN), sp500: sec(SP_ISIN) }
}
