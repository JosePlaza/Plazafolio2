// Dividendos previstos (próximos 12 meses, con los títulos de hoy) y rentabilidad por dividendo de la cartera.
// Es la única fuente de yield y yield on cost de la app: Cartera, Dividendos, la ficha del activo y Simulaciones usan esto.
//  · Previsto, no cobrado: lo cobrado penaliza lo comprado hace poco (aún no ha pagado).
//  · Bruto, antes de retención: así la retención se aplica una sola vez (en Simulaciones, con su campo).
//  · Dos medidas: de toda la cartera (patrimonio total, con Bitcoin, ETF de acumulación y efectivo) y de la parte que reparte.
import { computeHoldings } from './holdings.js'
import { matchExcel } from './match.js'

const r2 = (n) => (n == null || !isFinite(n) ? null : Math.round(n * 100) / 100)
const DAY = 864e5
const iso = (ms) => new Date(ms).toISOString().slice(0, 10)

// Cobros reales y previsión de cada valor que aún tienes. La previsión repite el último importe por título
// (media de los últimos pagos de un año) con los títulos de hoy, según los pagos al año del Excel o los observados.
export function forecastDividends(model, { today = new Date().toISOString().slice(0, 10), holdings } = {}) {
  const t0 = Date.parse(today), until = iso(t0 + 365 * DAY)
  const byId = new Map(model.securities.map((s) => [s.id, s]))
  const h = holdings ?? computeHoldings(model)
  const held = new Map(h.positions.filter((p) => p.open).map((p) => [p.security, p]))
  const pays = model.transactions.filter((t) => t.type === 'DIVIDEND' && t.security)
    .map((t) => ({ date: t.date, id: t.security, net: t.amount, tax: t.taxes ?? 0, fee: t.fees ?? 0, gross: t.amount + (t.taxes ?? 0) + (t.fees ?? 0), shares: t.shares || null }))
  const bySec = new Map()
  for (const p of pays) bySec.set(p.id, [...(bySec.get(p.id) ?? []), p])
  const forecast = []
  for (const [id, list] of bySec) {
    const pos = held.get(id), last = list.at(-1)
    if (!pos || last.date < iso(t0 - 400 * DAY)) continue
    const xa = matchExcel(byId.get(id), model.excelAssets ?? [])
    let ppy = Number(xa?.payments_per_year) || 0
    if (!ppy) {
      const gaps = list.slice(1).map((p, i) => (Date.parse(p.date) - Date.parse(list[i].date)) / DAY).sort((a, b) => a - b)
      ppy = gaps.length ? Math.min(12, Math.max(1, Math.round(365 / gaps[Math.floor(gaps.length / 2)]))) : 4
    }
    const recent = list.slice(-Math.min(ppy, list.length)).filter((p) => p.shares)
    const per = (f) => (recent.length ? recent.reduce((a, p) => a + p[f] / p.shares, 0) / recent.length : null)
    const net = per('net') != null ? per('net') * pos.shares : last.net
    const gross = per('gross') != null ? per('gross') * pos.shares : last.gross
    const step = 365 / ppy
    for (let k = 1; k <= ppy; k++) {
      let d = Date.parse(last.date) + k * step * DAY
      while (d <= t0) d += 365 * DAY
      if (d > Date.parse(until)) continue
      forecast.push({ date: iso(d), id, net, gross })
    }
  }
  forecast.sort((a, b) => a.date.localeCompare(b.date))
  return { forecast, held, holdings: h }
}

// Previsto por valor: { net, gross } al año
export function forwardBySecurity(forecast) {
  const m = new Map()
  for (const f of forecast) { const r = m.get(f.id) ?? m.set(f.id, { net: 0, gross: 0 }).get(f.id); r.net += f.net; r.gross += f.gross }
  return m
}

// Las dos medidas, ponderadas por valor (euros previstos ÷ euros de valor o de coste)
export function yieldSummary(positions, total) {
  const sum = (list, f) => list.reduce((a, p) => a + (p[f] ?? 0), 0)
  const pay = positions.filter((p) => (p.fwdGross ?? 0) > 0)
  const gross = sum(positions, 'fwdGross'), net = sum(positions, 'fwdNet')
  const pct = (a, b) => (b ? r2((a / b) * 100) : null)
  return {
    gross: r2(gross), net: r2(net), taxRate: gross ? r2((1 - net / gross) * 100) : null,
    all: { yield: pct(gross, total), yoc: pct(gross, sum(positions, 'cost')), value: r2(total) },
    payers: { yield: pct(gross, sum(pay, 'value')), yoc: pct(gross, sum(pay, 'cost')), value: r2(sum(pay, 'value')), count: pay.length },
  }
}
