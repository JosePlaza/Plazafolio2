// Cálculo del Resumen a partir del modelo (función pura, se prueba con datos locales)
import { computeHoldings } from './holdings.js'
import { matchExcel } from './match.js'
import { periodChanges } from './changes.js'

const CLASS = { RVD: 'RV distribución', RVA: 'RV acumulación', RFD: 'Renta fija', RF: 'Renta fija', ORO: 'Oro', BTC: 'Bitcoin', LQ: 'Liquidez', FE: 'Fondo de emergencia' }
// Ticker legible: símbolo de Yahoo sin el mercado (IBE.MC → IBE); si no hay, el de PP salvo los de Tradegate que empiezan por número
const short = (s) => { const y = s.yahoo_symbol?.split('.')[0]; const t = s.ticker?.split('.')[0]; return (y || (t && !/^\d/.test(t) ? t : s.name.split(/[\s,.-]+/)[0])).toUpperCase().slice(0, 6) }
const r2 = (n) => Math.round(n * 100) / 100
const monthEnds = (from, to) => {
  const out = []; const d = new Date(`${from.slice(0, 7)}-01T00:00:00Z`)
  for (;;) {
    const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10)
    if (end >= to) { out.push(to); return out }
    out.push(end); d.setUTCMonth(d.getUTCMonth() + 1)
  }
}

export function buildSummary(model, snap, goal) {
    const bitcoin = Number(snap.bitcoin)
    const h = computeHoldings(model)
    const total = h.total + bitcoin
    const byId = new Map(model.securities.map((s) => [s.id, s]))
    const classOf = (sec) => { const a = matchExcel(sec, model.excelAssets); return a ? (CLASS[a.class_code] ?? a.class_code) : 'Otros' }

    // Variación del día por posición: último cierre frente al anterior
    let dayChange = 0
    const positions = h.positions.filter((p) => p.open).map((p) => {
      const pr = byId.get(p.security).prices
      const last = pr.at(-1), prev = pr.at(-2)
      const change = last && prev ? (last.close / prev.close - 1) * 100 : null
      const changes = periodChanges(pr)
      if (last && prev) dayChange += p.shares * (last.close - prev.close)
      return { id: p.security, ticker: short(byId.get(p.security)), name: p.name, value: r2(p.value), weight: p.value / total, change: change == null ? null : r2(change), changes, unrealized: r2(p.unrealized), group: classOf(byId.get(p.security)), priceDate: last?.date ?? null }
    })
    if (bitcoin) {
      const bp = byId.get('BTC')?.prices ?? []
      const changes = periodChanges(bp)
      positions.push({ id: 'BTC', ticker: 'BTC', name: 'Bitcoin', value: r2(bitcoin), weight: bitcoin / total, change: changes['1D'], changes, unrealized: null, group: 'Bitcoin', priceDate: bp.at(-1)?.date ?? snap.date })
    }
    positions.sort((a, b) => b.value - a.value)

    // Rentas de los últimos 12 meses
    const since = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10)
    const sum = (type) => model.transactions.filter((t) => t.type === type && t.date >= since).reduce((s, t) => s + t.amount, 0)
    const contributed = model.transactions.reduce((s, t) => s + (t.type === 'DEPOSIT' ? t.amount : t.type === 'REMOVAL' ? -t.amount : 0), 0)

    // Evolución mensual: patrimonio (sin Bitcoin, que no tiene histórico) y aportado neto
    const first = model.transactions[0]?.date
    const series = first ? monthEnds(first, new Date().toISOString().slice(0, 10)).map((date) => {
      const hh = computeHoldings(model, date)
      const c = model.transactions.filter((t) => t.date <= date).reduce((s, t) => s + (t.type === 'DEPOSIT' ? t.amount : t.type === 'REMOVAL' ? -t.amount : 0), 0)
      return { date, value: r2(hh.total), contributed: r2(c) }
    }) : []

    const lastPriceDate = positions.map((p) => p.priceDate).filter(Boolean).sort().at(-1)
  return {
      asOf: snap.date, lastPriceDate, total: r2(total), invested: r2(h.invested), cash: r2(h.cash), bitcoin: r2(bitcoin),
      contributed: r2(contributed), unrealized: r2(h.positions.reduce((s, p) => s + (p.open ? p.unrealized : 0), 0)),
      dayChange: r2(dayChange), dayChangePct: r2((dayChange / (total - dayChange)) * 100),
      dividends12m: r2(sum('DIVIDEND')), interest12m: r2(sum('INTEREST')),
      goal: goal ?? { amount: 100000 }, positions, series,
    }
}
