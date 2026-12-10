// Prueba del Resumen con fixtures/: node scripts/summary-local.js
import { readFileSync } from 'node:fs'
import { decodePortfolio } from '../lib/pp/readPortfolio.js'
import { normalize } from '../lib/model/normalize.js'
import { readCartera } from '../lib/excel/readCartera.js'
import { buildSummary } from '../lib/model/summary.js'
import { matchExcel, yahooSymbol } from '../lib/model/match.js'
const m = normalize(decodePortfolio(readFileSync('fixtures/Porfolio.portfolio')))
const x = readCartera(readFileSync('fixtures/Cartera.xlsx'))
for (const sec of m.securities) sec.yahoo_symbol = yahooSymbol(matchExcel(sec, x.assets)?.ticker)
const model = { securities: m.securities, transactions: m.transactions, excelAssets: x.assets.map((a) => ({ isin: a.isin, name: a.name, class_code: a.classCode })) }
const t0 = Date.now()
const s = buildSummary(model, { date: '2026-12-10', bitcoin: x.bitcoin.value }, { amount: 100000 })
console.log(`calculado en ${Date.now() - t0} ms`)
const { positions, series, ...rest } = s
console.log(rest)
console.log('posiciones:', positions.length, positions.slice(0, 4).map((p) => `${p.ticker} ${p.group} ${p.value} ${p.change}`))
console.log('grupos:', [...new Set(positions.map((p) => p.group))])
console.log('serie:', series.length, 'meses', series.slice(-3))
