// Dividendos: cobrado por mes y año, retenciones, quién paga más y previsión de los próximos 12 meses
import { computeHoldings } from './holdings.js'
import { matchExcel } from './match.js'
import { short } from './portfolio.js'
import { logoUrl } from './logo.js'

const r2 = (n) => (n == null ? null : Math.round(n * 100) / 100)
const DAY = 864e5
const iso = (ms) => new Date(ms).toISOString().slice(0, 10)
const monthKey = (d) => d.slice(0, 7)
const addMonths = (key, n) => { const [y, m] = key.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7) }

export function buildDividends(model, { today = new Date().toISOString().slice(0, 10) } = {}) {
  const t0 = Date.parse(today)
  const since12 = iso(t0 - 365 * DAY), since24 = iso(t0 - 730 * DAY), until = iso(t0 + 365 * DAY)
  const byId = new Map(model.securities.map((s) => [s.id, s]))
  const h = computeHoldings(model)
  const held = new Map(h.positions.filter((p) => p.open).map((p) => [p.security, p]))

  // Cobros reales
  const payments = model.transactions.filter((t) => t.type === 'DIVIDEND' && t.security).map((t) => {
    const s = byId.get(t.security)
    return { date: t.date, id: s.id, ticker: short(s), name: s.name, logo: logoUrl({ symbol: s.yahoo_symbol, name: s.name, isin: s.isin, ticker: short(s) }), net: r2(t.amount), tax: r2(t.taxes), fee: r2(t.fees), gross: r2(t.amount + t.taxes + t.fees), shares: t.shares || null }
  })
  const interest = model.transactions.filter((t) => t.type === 'INTEREST')

  // Previsión: último importe por título × títulos actuales, repetido según los pagos al año
  const forecast = []
  const bySec = Map.groupBy ? Map.groupBy(payments, (p) => p.id) : payments.reduce((m, p) => m.set(p.id, [...(m.get(p.id) ?? []), p]), new Map())
  for (const [id, pays] of bySec) {
    const pos = held.get(id)
    const last = pays.at(-1)
    if (!pos || last.date < iso(t0 - 400 * DAY)) continue
    const xa = matchExcel(byId.get(id), model.excelAssets ?? [])
    let ppy = Number(xa?.payments_per_year) || 0
    if (!ppy) {
      const gaps = pays.slice(1).map((p, i) => (Date.parse(p.date) - Date.parse(pays[i].date)) / DAY).sort((a, b) => a - b)
      ppy = gaps.length ? Math.min(12, Math.max(1, Math.round(365 / gaps[Math.floor(gaps.length / 2)]))) : 4
    }
    const recent = pays.slice(-Math.min(ppy, pays.length)).filter((p) => p.shares)
    const perShare = recent.length ? recent.reduce((a, p) => a + p.net / p.shares, 0) / recent.length : null
    const amount = perShare != null ? perShare * pos.shares : last.net
    const step = 365 / ppy
    for (let k = 1; k <= ppy; k++) {
      let d = Date.parse(last.date) + k * step * DAY
      while (d <= t0) d += 365 * DAY
      if (d > Date.parse(until)) continue
      forecast.push({ date: iso(d), id, ticker: last.ticker, name: last.name, logo: last.logo, net: r2(amount) })
    }
  }
  forecast.sort((a, b) => a.date.localeCompare(b.date))

  // Serie mensual: 12 meses cobrados + 12 previstos
  const cur = monthKey(today)
  const months = []
  for (let i = -11; i <= 12; i++) {
    const m = addMonths(cur, i)
    const inM = (x) => monthKey(x.date) === m
    const real = i <= 0
    months.push({
      month: m, forecast: !real,
      dividends: r2(real ? payments.filter(inM).reduce((a, p) => a + p.net, 0) : 0),
      interest: r2(real ? interest.filter(inM).reduce((a, t) => a + t.amount, 0) : 0),
      expected: r2(i >= 0 ? forecast.filter(inM).reduce((a, p) => a + p.net, 0) : 0),
    })
  }

  // Años
  const years = new Map()
  for (const p of payments) { const y = p.date.slice(0, 4); const r = years.get(y) ?? years.set(y, { year: y, net: 0, gross: 0, tax: 0, interest: 0 }).get(y); r.net += p.net; r.gross += p.gross; r.tax += p.tax }
  for (const t of interest) { const y = t.date.slice(0, 4); const r = years.get(y) ?? years.set(y, { year: y, net: 0, gross: 0, tax: 0, interest: 0 }).get(y); r.interest += t.amount }

  // Últimos 12 meses y los 12 anteriores
  const win = (a, b) => payments.filter((p) => p.date > a && p.date <= b)
  const last12 = win(since12, today), prev12 = win(since24, since12)
  const sum = (arr, f) => arr.reduce((a, p) => a + p[f], 0)
  const net12 = sum(last12, 'net'), gross12 = sum(last12, 'gross'), tax12 = sum(last12, 'tax'), prevNet = sum(prev12, 'net')
  const forward = forecast.reduce((a, p) => a + p.net, 0)
  const cost = [...held.values()].reduce((a, p) => a + p.cost, 0)

  // Quién paga
  const payers = new Map()
  for (const p of last12) { const r = payers.get(p.id) ?? payers.set(p.id, { id: p.id, ticker: p.ticker, name: p.name, net: 0, count: 0 }).get(p.id); r.net += p.net; r.count++ }
  const fwdBy = new Map()
  for (const p of forecast) fwdBy.set(p.id, (fwdBy.get(p.id) ?? 0) + p.net)

  return {
    asOf: today,
    net12m: r2(net12), gross12m: r2(gross12), tax12m: r2(tax12), taxRate: gross12 ? r2((tax12 / gross12) * 100) : null,
    interest12m: r2(interest.filter((t) => t.date > since12).reduce((a, t) => a + t.amount, 0)),
    growth: payments.length && payments[0].date <= since24 && prevNet ? r2((net12 / prevNet - 1) * 100) : null,
    forward12m: r2(forward), monthlyAvg: r2(forward / 12),
    yieldOnValue: h.invested ? r2((forward / h.invested) * 100) : null, yieldOnCost: cost ? r2((forward / cost) * 100) : null,
    payersCount: fwdBy.size, months,
    years: [...years.values()].sort((a, b) => a.year.localeCompare(b.year)).map((y) => ({ year: y.year, net: r2(y.net), gross: r2(y.gross), tax: r2(y.tax), interest: r2(y.interest) })),
    payers: [...payers.values()].map((p) => {
      const pos = held.get(p.id), fwd = fwdBy.get(p.id) ?? 0
      return { ...p, logo: payments.find((x) => x.id === p.id)?.logo ?? null, net: r2(p.net), share: net12 ? p.net / net12 : 0, forward: r2(fwd),
        value: pos ? r2(pos.value) : null, yield: pos?.value ? r2((fwd / pos.value) * 100) : null, yoc: pos?.cost ? r2((fwd / pos.cost) * 100) : null }
    }).sort((a, b) => b.net - a.net),
    // Año contra año: cobrado por mes de cada año, y lo que se espera en los meses que quedan
    yoy: yoy(payments, interest, forecast, today),
    forecast,
    upcoming: forecast.filter((p) => p.date <= iso(t0 + 62 * DAY)),
    history: [...payments].reverse(),
  }
}

function yoy(payments, interest, forecast, today) {
  const years = new Map()
  const Y = (y) => years.get(y) ?? years.set(y, { year: y, div: Array(12).fill(0), int: Array(12).fill(0), est: Array(12).fill(0) }).get(y)
  for (const p of payments) Y(p.date.slice(0, 4)).div[+p.date.slice(5, 7) - 1] += p.net
  for (const t of interest) Y(t.date.slice(0, 4)).int[+t.date.slice(5, 7) - 1] += t.amount
  // Previsión: el mes en curso solo suma lo que falta por cobrar; los demás, completos
  for (const f of forecast) Y(f.date.slice(0, 4)).est[+f.date.slice(5, 7) - 1] += f.net
  // Intereses estimados: la media de los últimos 3 meses con datos
  const lastInt = [...interest].slice(-3)
  const intAvg = lastInt.length ? lastInt.reduce((a, t) => a + t.amount, 0) / lastInt.length : 0
  const cur = today.slice(0, 7)
  const end = `${Number(cur.slice(0, 4)) + 1}${cur.slice(4)}`
  // los años de la previsión deben existir aunque aún no tengan cobros
  Y(String(Number(cur.slice(0, 4)) + 1))
  return [...years.values()].sort((a, b) => a.year.localeCompare(b.year)).map((y) => ({
    year: y.year, div: y.div.map(r2), int: y.int.map(r2), est: y.est.map(r2),
    estInt: y.est.map((_, i) => { const m = `${y.year}-${String(i + 1).padStart(2, '0')}`; return m > cur && m <= end ? r2(intAvg) : 0 }),
  }))
}
