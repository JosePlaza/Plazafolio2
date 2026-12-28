// Plan: el reparto del mes cruzado con el Ranking, las reglas de EL PLAN 2.0 y la proyección hasta la meta y la jubilación
import { buildPortfolio } from './portfolio.js'
import { DEFAULT_RULES } from './rules.js'

const r2 = (n) => (n == null || !isFinite(n) ? null : Math.round(n * 100) / 100)
const DAY = 864e5
const isEtf = (p) => /^(IE|LU)/.test(p.isin ?? '') || /ETF|UCITS|ISHARES|VANG|VNGD|SPDR|XTRACKERS/i.test(p.name)
const mode = (arr) => { const c = new Map(); for (const v of arr) c.set(v, (c.get(v) ?? 0) + 1); return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] }

// Mes del plan que «manda»: el siguiente si ya tiene aportaciones en la hoja DCA y estamos a día 3 o después
// (el del mes en curso se ejecuta hacia el día 2); si no, el mes en curso. Lo usan Plan y el punto de DCA de Cartera.
export const nextMonthOf = (month) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 1)).toISOString().slice(0, 7)
const hasRows = (plan, m) => plan.some((p) => p.month === m && p.class_code !== 'BUDGET' && Number(p.amount) > 0)
export function planMonthFor(plan, today = new Date().toISOString().slice(0, 10)) {
  const month = today.slice(0, 7), next = nextMonthOf(month)
  return hasRows(plan, next) && +today.slice(8, 10) > 2 ? next : month
}

export function buildPlan(model, { plan = [], ranking = [], bitcoin = null, taxonomies = [], groups = [], members = [], rules = DEFAULT_RULES, today = new Date().toISOString().slice(0, 10) } = {}) {
  const { goal, retireYear, planTarget } = rules
  const pf = buildPortfolio(model, { taxonomies, bitcoin, groups, members, today })
  const month = today.slice(0, 7)
  const byIsin = new Map(pf.positions.filter((p) => p.isin).map((p) => [p.isin, p]))
  const rank = new Map(ranking.filter((r) => r.isin).map((r) => [r.isin, r]))
  const rankByKey = new Map(ranking.map((r) => [r.key, r]))

  // Presupuesto mensual: lo que pone DISPONIBLE (el valor más repetido para el futuro)
  const budgets = plan.filter((p) => p.class_code === 'BUDGET')
  const monthly = Number(mode(budgets.filter((b) => b.month >= month).map((b) => Number(b.amount)))) || 715
  const budgetNow = Number(budgets.find((b) => b.month === month)?.amount ?? monthly)

  // Reparto de un mes: filas, oportunidades y reglas que dependen de lo que se aporta
  const forMonth = (month) => {
  const rows = plan.filter((p) => p.month === month && p.class_code !== 'BUDGET' && Number(p.amount) > 0).map((p) => {
    const pos = p.isin ? byIsin.get(p.isin) : null
    const r = p.isin ? rank.get(p.isin) : null
    return { name: pos?.name ?? p.name, ticker: pos?.ticker ?? r?.ticker ?? null, logo: pos?.logo ?? null, key: pos?.key ?? null, isin: p.isin, class: p.class_code, amount: Number(p.amount),
      held: !!pos, weight: pos?.weight ?? 0, signal: r?.signal ?? null, score: r?.score ?? null,
      warn: p.isin === 'IE000U9J8HX9' && (pos?.weight ?? 0) * 100 > rules.jeqpMax ? `Por encima de su máximo del ${rules.jeqpMax} %` : ['Caro', 'Vender'].includes(r?.signal) ? `${r.signal} según el Ranking` : null }
  }).sort((a, b) => b.amount - a.amount)
  const planned = new Set(rows.map((r) => r.isin))
  const assigned = rows.reduce((a, r) => a + r.amount, 0)

  // Oportunidades del Ranking que este mes no reciben nada
  const opportunities = ranking.filter((r) => r.score != null && r.score >= 60 && !planned.has(r.isin))
    .sort((a, b) => b.score - a.score).map((r) => ({ name: r.name, ticker: r.ticker, signal: r.signal, score: r.score, held: r.held, weight: r.weight ?? 0 }))

  // Reglas de EL PLAN (configurables en Ajustes)
  const pc = (x) => `${(x * 100).toFixed(1).replace('.', ',')} %`
  const stocks = pf.positions.filter((p) => p.class === 'RV distribución' && !isEtf(p))
  const gid = (re) => groups.find((g) => re.test(g.name))?.id
  const core = pf.positions.filter((p) => p.groupId != null && p.groupId === gid(/^n[uú]cleo$/i))
  const sats = pf.positions.filter((p) => p.groupId != null && p.groupId === gid(/^sat[eé]lite$/i))
  const jeqp = pf.positions.find((p) => p.isin === 'IE000U9J8HX9')
  const btc = pf.positions.find((p) => p.key === 'BTC')
  const fed = (re) => rows.filter((r) => re.test(`${r.ticker} ${r.name}`)).reduce((a, r) => a + r.amount, 0)
  const dilute = String(rules.dilute ?? '').split(/[\s,;]+/).map((t) => t.trim().toUpperCase()).filter(Boolean)
  const dilutedFed = dilute.filter((t) => rows.some((r) => r.ticker === t))
  const off = (list, target) => list.filter((p) => Math.abs(p.weight * 100 - target) > rules.weightTolerance)
  const maxStocks = rules.coreCount + rules.satelliteCount
  const big = pf.positions.filter((p) => p.key !== 'BTC' && p.weight * 100 > rules.positionMax)
  const rulesOut = [
    { name: `Máximo ${maxStocks} acciones (${rules.coreCount} núcleo + ${rules.satelliteCount} satélites)`, ok: stocks.length <= maxStocks, value: `${stocks.length} acciones`, detail: stocks.length > maxStocks ? `Sobran ${stocks.length - maxStocks}: el resto debería pasar a la Lista de sustitución` : 'Dentro del límite' },
    { name: `Núcleo: hasta ${rules.coreCount} acciones${rules.coreWeight ? `, ${rules.coreWeight} % cada una` : ''}`, ok: core.length <= rules.coreCount && !(rules.coreWeight && off(core, rules.coreWeight).length), value: `${core.length} en el grupo`,
      detail: !core.length ? 'Asigna el grupo Núcleo en Cartera' : core.length > rules.coreCount ? `Sobran ${core.length - rules.coreCount}` : rules.coreWeight && off(core, rules.coreWeight).length ? `Lejos de su peso: ${off(core, rules.coreWeight).map((p) => `${p.ticker} ${pc(p.weight)}`).join(', ')}` : 'Cumple' },
    { name: `Satélites: hasta ${rules.satelliteCount}${rules.satelliteWeight ? `, ${rules.satelliteWeight} % cada uno` : ''}`, ok: sats.length <= rules.satelliteCount && !(rules.satelliteWeight && off(sats, rules.satelliteWeight).length), value: `${sats.length} en el grupo`,
      detail: !sats.length ? 'Asigna el grupo Satélite en Cartera' : sats.length > rules.satelliteCount ? `Sobran ${sats.length - rules.satelliteCount}` : rules.satelliteWeight && off(sats, rules.satelliteWeight).length ? `Lejos de su peso: ${off(sats, rules.satelliteWeight).map((p) => `${p.ticker} ${pc(p.weight)}`).join(', ')}` : 'Cumple' },
    { name: `Ninguna posición por encima del ${rules.positionMax} %`, ok: !big.length, value: big.length ? big.map((p) => p.ticker).join(', ') : 'Ninguna', detail: big.length ? 'Concentración alta, sin contar Bitcoin' : 'Cumple' },
    jeqp && { name: `JEQP: objetivo ${rules.jeqpTarget} %, máximo ${rules.jeqpMax} %`, ok: jeqp.weight * 100 <= rules.jeqpMax, value: pc(jeqp.weight), detail: jeqp.weight * 100 > rules.jeqpMax ? 'Por encima del máximo: deja de aportar hasta que baje' : jeqp.weight * 100 > rules.jeqpTarget ? 'Entre el objetivo y el máximo' : 'Por debajo del objetivo' },
    btc && { name: `Bitcoin: objetivo ${rules.btcMin}–${rules.btcMax} %, revisar si pasa del ${rules.btcReview} %`, ok: btc.weight * 100 <= rules.btcReview, value: pc(btc.weight), detail: btc.weight * 100 > rules.btcReview ? 'Toca revisarlo, según EL PLAN' : 'Se deja diluir' },
    { name: 'Bitcoin se deja diluir: sin aportaciones', ok: fed(/BTC|BITCOIN/i) === 0, value: `${fed(/BTC|BITCOIN/i)} € este mes`, detail: fed(/BTC|BITCOIN/i) ? 'El plan del mes le asigna dinero' : 'Cumple' },
    dilute.length && { name: `${dilute.join(', ')} sin aportar`, ok: !dilutedFed.length, value: dilutedFed.length ? dilutedFed.join(', ') : 'Ninguna', detail: dilutedFed.length ? 'El plan del mes les asigna dinero' : 'Cumple' },
  ].filter(Boolean)
  const thisMonth = Number(budgets.find((b) => b.month === month)?.amount ?? monthly)
  return { month, rows, opportunities, rules: rulesOut, budget: { monthly, thisMonth, assigned: r2(assigned), contribution: budgetNow } }
  }

  // Mes en curso y siguiente: el plan se ejecuta hacia el día 2 y el reparto nuevo se suele definir a final de mes,
  // así que si el mes siguiente ya tiene aportaciones en el Excel se enseña ese por defecto
  const nextMonth = nextMonthOf(month)
  const plans = [forMonth(month), forMonth(nextMonth)]
  // los días 1 y 2 aún no se ha ejecutado el del mes en curso: se abre ese
  const shown = planMonthFor(plan, today) === nextMonth ? plans[1] : plans[0]

  // Proyección mensual con aportación constante
  const start = pf.total
  const end = new Date(Date.UTC(retireYear, 11, 1))
  const t0 = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, 1))
  const months = (end.getUTCFullYear() - t0.getUTCFullYear()) * 12 + end.getUTCMonth() - t0.getUTCMonth()
  const contribution = budgetNow
  const sc = rules.scenarios ?? [4, 6, 8]
  const projection = [['prudente', sc[0] / 100], ['base', sc[1] / 100], ['optimista', sc[2] / 100]].map(([name, rate]) => {
    const m = Math.pow(1 + rate, 1 / 12) - 1
    let v = start, hit = null, hitPlan = null
    const points = [[t0.toISOString().slice(0, 7), Math.round(v)]]
    for (let i = 1; i <= months; i++) {
      v = v * (1 + m) + contribution
      const d = new Date(Date.UTC(t0.getUTCFullYear(), t0.getUTCMonth() + i, 1)).toISOString().slice(0, 7)
      if (!hit && v >= goal) hit = d
      if (!hitPlan && v >= planTarget) hitPlan = d
      if (i % 3 === 0 || i === months) points.push([d, Math.round(v)])
    }
    return { name, rate: rate * 100, goalDate: hit, planTargetDate: hitPlan, atRetirement: Math.round(v), monthlyIncome: Math.round((v * rules.withdrawal / 100) / 12), points }
  })
  const contributedOnly = Math.round(start + contribution * months)

  // Renta frente a aportación y aportación real de los últimos 12 meses
  const since = new Date(Date.parse(today) - 365 * DAY).toISOString().slice(0, 10)
  const last12 = model.transactions.filter((t) => t.date > since)
  const income12 = last12.filter((t) => t.type === 'DIVIDEND' || t.type === 'INTEREST').reduce((a, t) => a + t.amount, 0)
  const net12 = last12.reduce((a, t) => a + (t.type === 'DEPOSIT' ? t.amount : t.type === 'REMOVAL' ? -t.amount : 0), 0)

  return {
    asOf: today, month, total: r2(start), goal, retireYear, planTarget,
    budget: shown.budget, withdrawal: rules.withdrawal,
    rows: shown.rows, opportunities: shown.opportunities, rules: shown.rules,
    shownMonth: shown.month, months: plans.filter((m, i) => i === 0 || m.rows.length),
    projection, contributedOnly,
    income: { monthly: r2(income12 / 12), share: monthly ? r2(((income12 / 12) / monthly) * 100) : null },
    contributed: { last12: r2(net12), monthlyAvg: r2(net12 / 12) },
    rankingDate: ranking[0]?.date ?? null, hasRanking: ranking.some((r) => r.score != null),
  }
}
