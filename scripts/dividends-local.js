// Prueba de Dividendos con fixtures/: node scripts/dividends-local.js
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { decodePortfolio } from '../lib/pp/readPortfolio.js'
import { normalize } from '../lib/model/normalize.js'
import { readCartera } from '../lib/excel/readCartera.js'
import { matchExcel, yahooSymbol } from '../lib/model/match.js'
import { buildDividends } from '../lib/model/dividends.js'
const m = normalize(decodePortfolio(readFileSync('fixtures/Porfolio.portfolio')))
const x = readCartera(readFileSync('fixtures/Cartera.xlsx'))
for (const s of m.securities) s.yahoo_symbol = yahooSymbol(matchExcel(s, x.assets)?.ticker)
const model = { securities: m.securities, transactions: m.transactions, excelAssets: x.assets.map((a) => ({ isin: a.isin, name: a.name, class_code: a.classCode, annual_dividend: a.annualDividend, payments_per_year: a.paymentsPerYear })) }
const t = performance.now()
const d = buildDividends(model, { today: '2026-12-10' })
console.log('ms', Math.round(performance.now() - t))
const { months, history, payers, upcoming, ...k } = d
console.log(k)
console.log(months.map((m) => `${m.month} ${m.dividends}+${m.interest} prev ${m.expected}`).join('\n'))
console.log(payers.slice(0, 6)); console.log(upcoming)
mkdirSync('out', { recursive: true }); writeFileSync('out/dividends.json', JSON.stringify(d))
