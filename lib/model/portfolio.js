// Cartera: posiciones abiertas y cerradas, con clase, sector, región y grupo; renta 12 meses y yield on cost
import { computeHoldings } from './holdings.js'
import { matchExcel } from './match.js'
import { periodChanges } from './changes.js'
import { logoUrl } from './logo.js'
import { forecastDividends, forwardBySecurity, yieldSummary } from './income.js'

const CLASS = { RVD: 'RV distribución', RVA: 'RV acumulación', RFD: 'Renta fija', RF: 'Renta fija', ORO: 'Oro', BTC: 'Bitcoin', LQ: 'Liquidez', FE: 'Fondo de emergencia' }
const r2 = (n) => (n == null ? null : Math.round(n * 100) / 100)
export const short = (s) => { const y = s.yahoo_symbol?.split('.')[0]; const t = s.ticker?.split('.')[0]; return (y || (t && !/^\d/.test(t) ? t : s.name.split(/[\s,.-]+/)[0])).toUpperCase().slice(0, 6) }
export const securityKey = (s) => s.isin || s.id

// Clasificación principal de un valor en una taxonomía (la de más peso), subiendo hasta el nivel indicado
function classifier(taxonomy, level) {
  if (!taxonomy) return () => null
  const byId = new Map(taxonomy.classifications.map((c) => [c.id, c]))
  const depth = (c) => { let d = 0; while (c.parentId && byId.get(c.parentId)) { c = byId.get(c.parentId); d++ } return d }
  const at = (c) => { while (depth(c) > level && c.parentId) c = byId.get(c.parentId); return c }
  const best = new Map()
  for (const c of taxonomy.classifications) for (const a of c.assignments) {
    if (!best.has(a.security) || best.get(a.security).weight < a.weight) best.set(a.security, { weight: a.weight, name: at(c).name })
  }
  return (id) => best.get(id)?.name ?? null
}

// Dividendo previsto de una posición (bruto y neto) y su yield y yield on cost, en bruto
const fwdFields = (f, p) => ({ fwdNet: r2(f?.net ?? 0), fwdGross: r2(f?.gross ?? 0), yieldFwd: p.value ? r2(((f?.gross ?? 0) / p.value) * 100) : null, yocFwd: p.cost ? r2(((f?.gross ?? 0) / p.cost) * 100) : null })

export function buildPortfolio(model, { taxonomies = [], groups = [], members = [], bitcoin = null, dca = new Set(), today = new Date().toISOString().slice(0, 10) } = {}) {
  const h = computeHoldings(model)
  const byId = new Map(model.securities.map((s) => [s.id, s]))
  const sector = classifier(taxonomies.find((t) => /GICS|Industrias/i.test(t.name)), 1)
  const region = classifier(taxonomies.find((t) => /Regiones|MSCI/i.test(t.name)), 2)
  const groupOf = new Map(members.map((m) => [m.security_key, m]))
  const since = new Date(Date.parse(today) - 365 * 864e5).toISOString().slice(0, 10)
  const income12 = new Map()
  for (const t of model.transactions) if (t.type === 'DIVIDEND' && t.date >= since && t.security) income12.set(t.security, (income12.get(t.security) ?? 0) + t.amount)
  const total = h.total + (bitcoin?.value ?? 0)
  const fwd = forwardBySecurity(forecastDividends(model, { today, holdings: h }).forecast)

  const row = (p) => {
    const s = byId.get(p.security)
    const xa = matchExcel(s, model.excelAssets ?? [])
    const pr = s.prices, last = pr.at(-1), prev = pr.at(-2)
    const m = groupOf.get(securityKey(s))
    const inc = income12.get(p.security) ?? 0
    const from = new Date(Date.parse(today) - 182 * 864e5).toISOString().slice(0, 10)
    const recent = pr.filter((x) => x.date >= from)
    const spark = recent.filter((_, i) => i % 5 === 0 || i === recent.length - 1).map((x) => Math.round(x.close * 100) / 100)
    return {
      logo: logoUrl({ symbol: s.yahoo_symbol, name: s.name, isin: s.isin, ticker: short(s) }), spark, dca: !!s.isin && dca.has(s.isin),
      id: s.id, key: securityKey(s), ticker: short(s), name: s.name, isin: s.isin, yahoo: s.yahoo_symbol ?? null,
      class: xa ? (CLASS[xa.class_code] ?? xa.class_code) : 'Sin clase', sector: sector(s.id) ?? 'Sin sector', region: region(s.id) ?? 'Sin región',
      groupId: m?.group_id ?? null, targetWeight: m?.target_weight ?? null,
      shares: p.shares, avgCost: r2(p.avgCost), cost: r2(p.cost), price: last?.close ?? null, priceDate: last?.date ?? null,
      value: r2(p.value), weight: p.value / total,
      change: last && prev ? r2((last.close / prev.close - 1) * 100) : null,
      unrealized: r2(p.unrealized), unrealizedPct: p.cost ? r2((p.unrealized / p.cost) * 100) : null,
      realized: r2(p.realized), dividends: r2(p.dividends), income12m: r2(inc), ...fwdFields(fwd.get(p.security), p),
      firstBuy: model.transactions.find((t) => t.security === s.id && t.type === 'PURCHASE')?.date ?? null,
    }
  }
  const open = h.positions.filter((p) => p.open).map(row)
  if (bitcoin?.value) {
    const m = groupOf.get('BTC')
    const btcPrices = model.securities.find((x) => x.id === 'BTC')?.prices ?? []
    open.push({ id: 'BTC', key: 'BTC', ticker: 'BTC', name: 'Bitcoin', logo: logoUrl({ name: 'Bitcoin', ticker: 'BTC' }), spark: (model.securities.find((x) => x.id === 'BTC')?.prices ?? []).slice(-26).map((x) => x.close), dca: false, isin: null, yahoo: 'BTC-EUR', class: 'Bitcoin', sector: 'Cripto', region: 'Global',
      groupId: m?.group_id ?? null, targetWeight: m?.target_weight ?? null, shares: bitcoin.units, avgCost: r2(bitcoin.entryPrice), cost: r2((bitcoin.units ?? 0) * (bitcoin.entryPrice ?? 0)),
      price: r2(bitcoin.price), priceDate: today, value: r2(bitcoin.value), weight: bitcoin.value / total, change: periodChanges(btcPrices)['1D'],
      unrealized: r2(bitcoin.value - (bitcoin.units ?? 0) * (bitcoin.entryPrice ?? 0)), unrealizedPct: bitcoin.entryPrice ? r2((bitcoin.price / bitcoin.entryPrice - 1) * 100) : null,
      realized: 0, dividends: 0, income12m: 0, fwdNet: 0, fwdGross: 0, yieldFwd: 0, yocFwd: 0, firstBuy: null })
  }
  open.sort((a, b) => b.value - a.value)
  const closed = h.positions.filter((p) => !p.open).map((p) => {
    const s = byId.get(p.security)
    const lastSale = [...model.transactions].reverse().find((t) => t.security === s.id && t.type === 'SALE')
    return { id: s.id, ticker: short(s), name: s.name, logo: logoUrl({ symbol: s.yahoo_symbol, name: s.name, isin: s.isin, ticker: short(s) }), realized: r2(p.realized), dividends: r2(p.dividends), result: r2(p.realized + p.dividends), soldOn: lastSale?.date ?? null }
  }).sort((a, b) => (b.soldOn ?? '').localeCompare(a.soldOn ?? ''))

  return { asOf: today, total: r2(total), cash: r2(h.cash), positions: open, closed, groups, yields: yieldSummary(open, total) }
}
