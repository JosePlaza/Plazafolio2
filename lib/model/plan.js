// Plan: el reparto del mes cruzado con el Ranking, las reglas de EL PLAN 2.0 y la proyección hasta la meta y la jubilación
import { buildPortfolio } from './portfolio.js'

const r2 = (n) => (n == null || !isFinite(n) ? null : Math.round(n * 100) / 100)
const DAY = 864e5
const SCENARIOS = [['prudente', 0.04], ['base', 0.06], ['optimista', 0.08]] // rentabilidad anual nominal
const isEtf = (p) => /^(IE|LU)/.test(p.isin ?? '') || /ETF|UCITS|ISHARES|VANG|VNGD|SPDR|XTRACKERS/i.test(p.name)
const mode = (arr) => { const c = new Map(); for (const v of arr) c.set(v, (c.get(v) ?? 0) + 1); return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] }

export function buildPlan(model, { plan = [], ranking = [], bitcoin = null, taxonomies = [], goal = 100000, retireYear = 2046, planTarget = 250000, today = new Date().toISOString().slice(0, 10) } = {}) {
  const pf = buildPortfolio(model, { taxonomies, bitcoin, today })
  const month = today.slice(0, 7)
  const byIsin = new Map(pf.positions.filter((p) => p.isin).map((p) => [p.isin, p]))
  const rank = new Map(ranking.filter((r) => r.isin).map((r) => [r.isin, r]))
  const rankByKey = new Map(ranking.map((r) => [r.key, r]))

  // Presupuesto mensual: lo que pone DISPONIBLE (el valor más repetido para el futuro)
  const budgets = plan.filter((p) => p.class_code === 'BUDGET')
  const monthly = Number(mode(budgets.filter((b) => b.month >= month).map((b) => Number(b.amount)))) || 715
  const budgetNow = Number(budgets.find((b) => b.month === month)?.amount ?? monthly)

  // Este mes
  const rows = plan.filter((p) => p.month === month && p.class_code !== 'BUDGET' && Number(p.amount) > 0).map((p) => {
    const pos = p.isin ? byIsin.get(p.isin) : null
    const r = p.isin ? rank.get(p.isin) : null
    return { name: pos?.name ?? p.name, ticker: pos?.ticker ?? r?.ticker ?? null, isin: p.isin, class: p.class_code, amount: Number(p.amount),
      held: !!pos, weight: pos?.weight ?? 0, signal: r?.signal ?? null, score: r?.score ?? null,
      warn: p.isin === 'IE000U9J8HX9' && (pos?.weight ?? 0) > 0.05 ? 'Por encima de su máximo del 5 %' : ['Caro', 'Vender'].includes(r?.signal) ? `${r.signal} según el Ranking` : null }
  }).sort((a, b) => b.amount - a.amount)
  const planned = new Set(rows.map((r) => r.isin))
  const assigned = rows.reduce((a, r) => a + r.amount, 0)

  // Oportunidades del Ranking que este mes no reciben nada
  const opportunities = ranking.filter((r) => r.score != null && r.score >= 60 && !planned.has(r.isin))
    .sort((a, b) => b.score - a.score).map((r) => ({ name: r.name, ticker: r.ticker, signal: r.signal, score: r.score, held: r.held, weight: r.weight ?? 0 }))

  // Reglas de EL PLAN 2.0
  const stocks = pf.positions.filter((p) => p.class === 'RV distribución' && !isEtf(p))
  const jeqp = pf.positions.find((p) => p.isin === 'IE000U9J8HX9')
  const btc = pf.positions.find((p) => p.key === 'BTC')
  const thisMonth = (re) => rows.filter((r) => re.test(`${r.ticker} ${r.name}`)).reduce((a, r) => a + r.amount, 0)
  const dilute = ['MAIN', 'BAM', 'CUBE', 'NTGY']
  const dilutedFed = dilute.filter((t) => rows.some((r) => r.ticker === t))
  const rules = [
    { name: 'Máximo 12 acciones (8 núcleo + 4 satélites)', ok: stocks.length <= 12, value: `${stocks.length} acciones`, detail: stocks.length > 12 ? `Sobran ${stocks.length - 12}: el resto debería pasar a la Lista de sustitución` : 'Dentro del límite' },
    jeqp && { name: 'JEQP: objetivo 3 %, máximo 5 %', ok: jeqp.weight <= 0.05, value: `${(jeqp.weight * 100).toFixed(1).replace('.', ',')} %`, detail: jeqp.weight > 0.05 ? 'Por encima del máximo: deja de aportar hasta que baje' : jeqp.weight > 0.03 ? 'Entre el objetivo y el máximo' : 'Por debajo del objetivo' },
    btc && { name: 'Bitcoin: objetivo 2–5 %, revisar si pasa del 10 %', ok: btc.weight <= 0.10, value: `${(btc.weight * 100).toFixed(1).replace('.', ',')} %`, detail: btc.weight > 0.10 ? 'Toca revisarlo, según EL PLAN' : 'Se deja diluir' },
    { name: 'Bitcoin se deja diluir: sin aportaciones', ok: thisMonth(/BTC|BITCOIN/i) === 0, value: `${thisMonth(/BTC|BITCOIN/i)} € este mes`, detail: thisMonth(/BTC|BITCOIN/i) ? 'El plan del mes le asigna dinero' : 'Cumple' },
    { name: 'MAIN, BAM, CUBE y NTGY sin aportar', ok: !dilutedFed.length, value: dilutedFed.length ? dilutedFed.join(', ') : 'Ninguna', detail: dilutedFed.length ? 'El plan del mes les asigna dinero' : 'Cumple' },
  ].filter(Boolean)

  // Proyección mensual con aportación constante
  const start = pf.total
  const end = new Date(Date.UTC(retireYear, 11, 1))
  const t0 = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, 1))
  const months = (end.getUTCFullYear() - t0.getUTCFullYear()) * 12 + end.getUTCMonth() - t0.getUTCMonth()
  const projection = SCENARIOS.map(([name, rate]) => {
    const m = Math.pow(1 + rate, 1 / 12) - 1
    let v = start, hit = null, hitPlan = null
    const points = [[t0.toISOString().slice(0, 7), Math.round(v)]]
    for (let i = 1; i <= months; i++) {
      v = v * (1 + m) + monthly
      const d = new Date(Date.UTC(t0.getUTCFullYear(), t0.getUTCMonth() + i, 1)).toISOString().slice(0, 7)
      if (!hit && v >= goal) hit = d
      if (!hitPlan && v >= planTarget) hitPlan = d
      if (i % 3 === 0 || i === months) points.push([d, Math.round(v)])
    }
    return { name, rate: rate * 100, goalDate: hit, planTargetDate: hitPlan, atRetirement: Math.round(v), monthlyIncome: Math.round((v * 0.04) / 12), points }
  })
  const contributedOnly = Math.round(start + monthly * months)

  // Renta frente a aportación y aportación real de los últimos 12 meses
  const since = new Date(Date.parse(today) - 365 * DAY).toISOString().slice(0, 10)
  const last12 = model.transactions.filter((t) => t.date > since)
  const income12 = last12.filter((t) => t.type === 'DIVIDEND' || t.type === 'INTEREST').reduce((a, t) => a + t.amount, 0)
  const net12 = last12.reduce((a, t) => a + (t.type === 'DEPOSIT' ? t.amount : t.type === 'REMOVAL' ? -t.amount : 0), 0)

  return {
    asOf: today, month, total: r2(start), goal, retireYear, planTarget,
    budget: { monthly, thisMonth: budgetNow, assigned: r2(assigned) },
    rows, opportunities, rules,
    projection, contributedOnly,
    income: { monthly: r2(income12 / 12), share: monthly ? r2(((income12 / 12) / monthly) * 100) : null },
    contributed: { last12: r2(net12), monthlyAvg: r2(net12 / 12) },
    rankingDate: ranking[0]?.date ?? null, hasRanking: ranking.some((r) => r.score != null),
  }
}
