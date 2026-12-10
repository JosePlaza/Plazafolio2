// Prueba de Movimientos con fixtures/: node scripts/movements-local.js
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { decodePortfolio } from '../lib/pp/readPortfolio.js'
import { normalize } from '../lib/model/normalize.js'
import { readCartera } from '../lib/excel/readCartera.js'
import { buildMovements } from '../lib/model/movements.js'
import { matchExcel, yahooSymbol } from '../lib/model/match.js'
const m = normalize(decodePortfolio(readFileSync('fixtures/Porfolio.portfolio')))
const x = readCartera(readFileSync('fixtures/Cartera.xlsx'))
for (const s of m.securities) s.yahoo_symbol = yahooSymbol(matchExcel(s, x.assets)?.ticker)
const plan = x.plan.map((p) => ({ month: p.month, class_code: p.classCode, isin: p.isin, name: p.name, amount: p.amount }))
const t = performance.now()
const d = buildMovements({ securities: m.securities, transactions: m.transactions }, { plan, today: '2026-12-10' })
console.log('ms', Math.round(performance.now() - t), 'ops', d.count, 'desde', d.since, 'media neta 12m', d.avgNet12, 'plan', d.planMonthly)
console.log(d.ops.slice(0, 3)); console.log(d.months.slice(-4)); console.log(d.sales.slice(0, 4)); console.log(d.tax)
d.sync = { at: '2026-12-10T06:02:00Z', status: 'ok', trigger: 'cron', sources: [{ kind: 'portfolio_performance', file_name: 'PorfolioV2.portfolio', modified_time: '2026-12-09T20:11:00Z', status: 'ok' }, { kind: 'excel', file_name: 'Cartera', modified_time: '2026-12-08T10:00:00Z', status: 'ok' }] }
mkdirSync('out', { recursive: true }); writeFileSync('out/movements.json', JSON.stringify(d))
console.log('KB', Math.round(JSON.stringify(d).length / 1024))
