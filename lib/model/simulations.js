// Datos para Simulaciones: posiciones abiertas con sus lotes FIFO vivos (para Ponderar y FIFO) y valores por defecto
// de la calculadora de interés compuesto. Los cálculos se hacen en el navegador con lo que el usuario teclea.
import { periodChanges } from './changes.js'

const r2 = (n) => (n == null || !isFinite(n) ? null : Math.round(n * 100) / 100)
const r4 = (n) => (n == null || !isFinite(n) ? null : Math.round(n * 1e4) / 1e4)
const r6 = (n) => (n == null || !isFinite(n) ? null : Math.round(n * 1e6) / 1e6)

// Lotes que quedan de cada valor tras aplicar las ventas por FIFO; el coste de cada lote incluye su comisión
export function openLots(model) {
  const lots = new Map()
  for (const t of model.transactions) {
    if (!t.security || !t.shares) continue
    const q = lots.get(t.security) ?? lots.set(t.security, []).get(t.security)
    if (t.type === 'PURCHASE' || t.type === 'INBOUND_DELIVERY') q.push({ date: t.date, shares: t.shares, unit: t.amount / t.shares, fees: t.fees ?? 0 })
    if (t.type === 'SALE' || t.type === 'OUTBOUND_DELIVERY') {
      let left = t.shares
      while (left > 1e-9 && q.length) {
        const l = q[0], take = Math.min(l.shares, left)
        l.fees *= (l.shares - take) / l.shares
        l.shares -= take; left -= take
        if (l.shares < 1e-9) q.shift()
      }
    }
  }
  return lots
}

// Revalorización del último año de lo que tienes hoy: variación del precio (sin dividendos) de cada posición,
// ponderada por su peso; solo cuentan las que tienen un año de cotizaciones (coverage = parte de la cartera que entra)
function appreciation(model, positions) {
  const bySec = new Map(model.securities.map((s) => [s.id, s.prices ?? []]))
  let w = 0, acc = 0, wx = 0, accx = 0
  const total = positions.reduce((a, p) => a + (p.value ?? 0), 0)
  for (const p of positions) {
    const c = periodChanges(bySec.get(p.id) ?? [])['1A']
    if (c == null || !p.value) continue
    w += p.value; acc += p.value * c
    if (p.id !== 'BTC') { wx += p.value; accx += p.value * c }
  }
  return { y1: w ? r2(acc / w) : null, y1NoBtc: wx ? r2(accx / wx) : null, coverage: total ? r2((w / total) * 100) : 0 }
}

export function buildSimulations(model, pf, { yearGains = 0, monthly = null, today = new Date().toISOString().slice(0, 10) } = {}) {
  const lots = openLots(model)
  const lastBuy = new Map()
  for (const t of model.transactions) if (t.security && t.type === 'PURCHASE') lastBuy.set(t.security, t.date)
  const positions = pf.positions.map((p) => ({
    key: p.key, id: p.id, ticker: p.ticker, name: p.name, logo: p.logo, class: p.class,
    shares: r6(p.shares), avgCost: r4(p.avgCost), price: r4(p.price), priceDate: p.priceDate ?? null, value: r2(p.value), weight: p.weight,
    lastBuy: lastBuy.get(p.id) ?? null,
    lots: (lots.get(p.id) ?? []).filter((l) => l.shares > 1e-9).map((l) => ({ date: l.date, shares: r6(l.shares), unit: r4(l.unit), fees: r2(l.fees) })),
  }))
  return {
    asOf: today, positions,
    year: today.slice(0, 4), yearGains: r2(yearGains),
    // Yield bruto previsto (el mismo de Cartera y Dividendos) y la retención real de tus cobros
    defaults: { capital: Math.round(pf.total ?? 0), monthly: monthly ?? 200, tax: pf.yields?.taxRate ?? 19 },
    yields: pf.yields ?? null,
    appreciation: appreciation(model, pf.positions),
  }
}
