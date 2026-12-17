// Prueba de Simulaciones con fixtures/: node scripts/simulations-local.js
import { readFileSync, writeFileSync } from 'node:fs'
import { decodePortfolio } from '../lib/pp/readPortfolio.js'
import { normalize } from '../lib/model/normalize.js'
import { readCartera } from '../lib/excel/readCartera.js'
import { matchExcel, yahooSymbol } from '../lib/model/match.js'
import { buildPortfolio } from '../lib/model/portfolio.js'
import { buildMovements } from '../lib/model/movements.js'
import { buildSimulations } from '../lib/model/simulations.js'
const m = normalize(decodePortfolio(readFileSync('fixtures/Porfolio.portfolio')))
const x = readCartera(readFileSync('fixtures/Cartera.xlsx'))
for (const s of m.securities) s.yahoo_symbol = yahooSymbol(matchExcel(s, x.assets)?.ticker)
const model = { securities: m.securities, transactions: m.transactions, excelAssets: x.assets.map((a) => ({ isin: a.isin, name: a.name, class_code: a.classCode })) }
const pf = buildPortfolio(model, { taxonomies: m.taxonomies, bitcoin: x.bitcoin, today: '2026-12-10' })
const mv = buildMovements(model, { plan: [] })
const s = buildSimulations(model, pf, { yearGains: mv.tax.find((t) => t.year === '2026')?.net ?? 0, monthly: 215, today: '2026-12-10' })
const nke = s.positions.find((p) => p.ticker === 'NKE')
const lotShares = nke.lots.reduce((a, l) => a + l.shares, 0)
console.log(s.positions.length, 'posiciones · ganancias del año', s.yearGains, s.defaults)
console.log('NKE', nke.shares, 'títulos; en lotes', lotShares.toFixed(4), '; medio', nke.avgCost, 'precio', nke.price, nke.lots)
const bad = s.positions.filter((p) => p.key !== 'BTC' && Math.abs(p.lots.reduce((a, l) => a + l.shares, 0) - p.shares) > 1e-3)
console.log('posiciones con lotes que no cuadran:', bad.map((p) => p.ticker))
writeFileSync('out/simulations.json', JSON.stringify(s))
