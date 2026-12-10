// Prueba de Análisis con fixtures/: node scripts/analysis-local.js
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { decodePortfolio } from '../lib/pp/readPortfolio.js'
import { normalize } from '../lib/model/normalize.js'
import { readCartera } from '../lib/excel/readCartera.js'
import { matchExcel, yahooSymbol } from '../lib/model/match.js'
import { buildAnalysis } from '../lib/model/analysis.js'
const m = normalize(decodePortfolio(readFileSync('fixtures/Porfolio.portfolio')))
const x = readCartera(readFileSync('fixtures/Cartera.xlsx'))
for (const s of m.securities) s.yahoo_symbol = yahooSymbol(matchExcel(s, x.assets)?.ticker)
const model = { securities: m.securities, transactions: m.transactions, excelAssets: x.assets.map((a) => ({ isin: a.isin, name: a.name, class_code: a.classCode })) }
const t = performance.now()
const a = buildAnalysis(model, { taxonomies: m.taxonomies, bitcoin: x.bitcoin, today: '2026-12-10' })
console.log('ms', Math.round(performance.now() - t), 'puntos', a.series.length)
const { series, ...rest } = a
console.log(JSON.stringify(rest, null, 1).slice(0, 4000))
console.log(series.filter((_, i) => i % 60 === 0).map((p) => p.join(' ')).join('\n'))
mkdirSync('out', { recursive: true }); writeFileSync('out/analysis.json', JSON.stringify(a))
