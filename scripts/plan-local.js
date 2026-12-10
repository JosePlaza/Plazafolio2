// Prueba del Plan con fixtures/ y el ranking simulado de out/ranking.json: node scripts/plan-local.js
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { decodePortfolio } from '../lib/pp/readPortfolio.js'
import { normalize } from '../lib/model/normalize.js'
import { readCartera } from '../lib/excel/readCartera.js'
import { matchExcel, yahooSymbol } from '../lib/model/match.js'
import { buildPlan } from '../lib/model/plan.js'
const m = normalize(decodePortfolio(readFileSync('fixtures/Porfolio.portfolio')))
const x = readCartera(readFileSync('fixtures/Cartera.xlsx'))
for (const s of m.securities) s.yahoo_symbol = yahooSymbol(matchExcel(s, x.assets)?.ticker)
const model = { securities: m.securities, transactions: m.transactions, excelAssets: x.assets.map((a) => ({ isin: a.isin, name: a.name, class_code: a.classCode, ticker: a.ticker })) }
const plan = x.plan.map((p) => ({ month: p.month, class_code: p.classCode, isin: p.isin, name: p.name, amount: p.amount }))
const rk = JSON.parse(readFileSync('out/ranking.json'))
const ranking = rk.items.filter((i) => i.result).map((i) => ({ key: i.key, isin: i.isin, ticker: i.ticker, name: i.name, held: i.held, weight: i.weight, date: i.date, score: i.result.score ?? null, signal: i.result.signal }))
const p = buildPlan(model, { plan, ranking, bitcoin: x.bitcoin, taxonomies: m.taxonomies, today: '2026-12-10' })
const { projection, ...rest } = p
console.log(JSON.stringify(rest, null, 1))
console.log(projection.map((s) => [s.name, s.goalDate, s.planTargetDate, s.atRetirement, s.monthlyIncome, s.points.length]))
mkdirSync('out', { recursive: true }); writeFileSync('out/plan.json', JSON.stringify(p))
