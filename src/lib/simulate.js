// Cálculos de Simulaciones (sin dependencias, se prueban con node)

// ── Ponderar (hoja PONDERAR del Excel) ──────────────────────────────────────
// Nuevo precio medio tras aportar `amount` € (comisión incluida) a `price`: (títulos × medio + aportación) / (títulos + (aportación − comisión) / precio)
export function newAvg({ shares, avg, price, fee = 0 }, amount) {
  if (!(amount > 0) || !(price > 0)) return avg
  const bought = Math.max(0, amount - fee) / price
  return (shares * avg + amount) / (shares + bought)
}

// Tabla de aportaciones de `step` en `step` hasta `max`, con el punto óptimo de la columna MÁXIMO del Excel:
// la fila donde la rebaja (normalizada) más supera al dinero puesto (normalizado); desde ahí cada euro rebaja menos
export function ponderarTable(pos, { step = 50, max = 1000 } = {}) {
  const rows = []
  for (let a = step; a <= max + 1e-9; a += step) {
    const avg = newAvg(pos, a)
    rows.push({ amount: a, shares: Math.max(0, a - (pos.fee ?? 0)) / pos.price, avg, cut: pos.avg - avg })
  }
  if (rows.length >= 3) {
    const e0 = rows[0].cut, eN = rows.at(-1).cut, b0 = rows[0].amount, bN = rows.at(-1).amount
    let best = -Infinity, bestI = -1
    rows.forEach((r, i) => {
      if (i === 0 || eN === e0) return
      r.score = (r.cut - e0) / (eN - e0) - (r.amount - b0) / (bN - b0)
      if (r.score > best) { best = r.score; bestI = i }
    })
    if (bestI >= 0) rows[bestI].best = true
  }
  return rows
}

// ── FIFO ────────────────────────────────────────────────────────────────────
// Venta de `qty` títulos a `price` con comisión `fee`: consume los lotes más antiguos primero
export function fifoSale(lots, { qty, price, fee = 0 }) {
  let left = Math.max(0, qty), cost = 0
  const used = lots.map((l) => {
    const take = Math.min(l.shares, left)
    left -= take; cost += take * l.unit
    return { ...l, take, rest: l.shares - take }
  })
  const sold = qty - Math.max(0, left)
  const proceeds = sold * price - (sold > 0 ? fee : 0)
  const restShares = used.reduce((a, l) => a + l.rest, 0)
  const restCost = used.reduce((a, l) => a + l.rest * l.unit, 0)
  const allShares = lots.reduce((a, l) => a + l.shares, 0)
  const allCost = lots.reduce((a, l) => a + l.shares * l.unit, 0)
  const netUnit = sold > 0 ? proceeds / sold : price
  return {
    sold, cost, unitCost: sold > 0 ? cost / sold : null, proceeds, gain: proceeds - cost,
    lots: used.map((l) => ({ ...l, gain: l.take * (netUnit - l.unit) })),
    avgBefore: allShares > 0 ? allCost / allShares : null,
    restShares, avgAfter: restShares > 1e-4 ? restCost / restShares : null,
  }
}

// Cuota del ahorro (tramos estatales + autonómicos desde 2025)
export const TRAMOS = [[6000, 0.19], [50000, 0.21], [200000, 0.23], [300000, 0.27], [Infinity, 0.30]]
export function cuotaAhorro(base) {
  let t = 0, prev = 0
  for (const [top, rate] of TRAMOS) { if (base <= prev) break; t += (Math.min(base, top) - prev) * rate; prev = top }
  return t
}
// Lo que cambia el IRPF por esta venta, sumada a lo ya ganado o perdido en ventas este año (positivo: pagas; negativo: ahorras)
export const irpfVenta = (gain, yearGains = 0) => cuotaAhorro(Math.max(0, yearGains + gain)) - cuotaAhorro(Math.max(0, yearGains))

// ── Interés compuesto (hoja IC Calc del Excel, mes a mes) ──────────────────
// Cada mes: se aporta, se cobra el dividendo del mes (yield/12) menos la retención, y el capital se revaloriza g/12
export function compound({ capital = 0, monthly = 0, years = 20, yieldPct = 4, taxPct = 19, growthPct = 3, raisePct = 0, inflationPct = 2, reinvest = true }) {
  const y = yieldPct / 100, t = taxPct / 100, g = growthPct / 100
  let value = capital, contributed = capital, divNet = 0, divReinvested = 0, contrib = monthly
  const out = [{ year: 0, value, contributed, divReinvested: 0, divPaid: 0, growth: 0, divYear: 0, monthlyIncome: value * y * (1 - t) / 12 }]
  for (let yr = 1; yr <= years; yr++) {
    let divYear = 0
    for (let m = 0; m < 12; m++) {
      const base = value + contrib
      const net = base * y / 12 * (1 - t)
      value = base * (1 + g / 12) + (reinvest ? net : 0)
      contributed += contrib; divYear += net; divNet += net
      if (reinvest) divReinvested += net
    }
    out.push({ year: yr, value, contributed, divReinvested, divPaid: reinvest ? 0 : divNet, growth: value - contributed - divReinvested, divYear, monthlyIncome: value * y * (1 - t) / 12, real: value / (1 + inflationPct / 100) ** yr })
    contrib *= 1 + raisePct / 100
  }
  return out
}

// ── Objetivo de renta ───────────────────────────────────────────────────────
// Capital que da `target` € netos al mes con esa rentabilidad por dividendo y retención
export const capitalFor = (target, yieldPct, taxPct) => (yieldPct > 0 ? (target * 12) / (yieldPct / 100 * (1 - taxPct / 100)) : Infinity)

// Meses hasta llegar a ese capital aportando `monthly` (reinvirtiendo), como mucho `maxYears`
export function monthsTo(need, { capital, monthly, yieldPct, taxPct, growthPct }, maxYears = 60) {
  const y = yieldPct / 100, t = taxPct / 100, g = growthPct / 100
  let v = capital
  if (v >= need) return 0
  for (let m = 1; m <= maxYears * 12; m++) {
    const base = v + monthly
    v = base * (1 + g / 12) + base * y / 12 * (1 - t)
    if (v >= need) return m
  }
  return null
}

// Aportación mensual necesaria para tener `need` en `years` años (búsqueda binaria)
export function monthlyFor(need, { capital, yieldPct, taxPct, growthPct }, years) {
  const end = (mo) => { let v = capital; const y = yieldPct / 100, t = taxPct / 100, g = growthPct / 100; for (let m = 0; m < years * 12; m++) { const b = v + mo; v = b * (1 + g / 12) + b * y / 12 * (1 - t) } return v }
  if (end(0) >= need) return 0
  let lo = 0, hi = need
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (end(mid) >= need) hi = mid; else lo = mid }
  return hi
}
