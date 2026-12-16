// Prueba de la ficha de activo con fixtures/: node scripts/asset-local.js [ISIN]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { decodePortfolio } from '../lib/pp/readPortfolio.js'
import { normalize } from '../lib/model/normalize.js'
import { readCartera } from '../lib/excel/readCartera.js'
import { matchExcel, yahooSymbol } from '../lib/model/match.js'
import { buildPortfolio } from '../lib/model/portfolio.js'
import { buildAsset } from '../lib/model/asset.js'
const m = normalize(decodePortfolio(readFileSync('fixtures/Porfolio.portfolio')))
const x = readCartera(readFileSync('fixtures/Cartera.xlsx'))
for (const s of m.securities) s.yahoo_symbol = yahooSymbol(matchExcel(s, x.assets)?.ticker)
const model = { securities: m.securities, transactions: m.transactions, excelAssets: x.assets.map((a) => ({ isin: a.isin, name: a.name, class_code: a.classCode })) }
const groups = [{ id: 1, name: 'Núcleo', sort: 1 }, { id: 2, name: 'Satélite', sort: 2 }, { id: 5, name: 'Dividendos Núcleo', sort: 3 }, { id: 6, name: 'Dividendos Satélite', sort: 4 }, { id: 3, name: 'Dejar diluir', sort: 5 }, { id: 4, name: 'Lista de sustitución', sort: 6 }]
const dca = new Set(x.plan.filter((p) => p.month === '2026-12' && p.isin).map((p) => p.isin))
const pf = buildPortfolio(model, { taxonomies: m.taxonomies, groups, members: [{ security_key: 'US03784Y2000', group_id: 2 }], bitcoin: x.bitcoin, dca, today: '2026-12-10' })
const key = process.argv[2] ?? 'US03784Y2000'
const a = { ...buildAsset(model, pf.positions.find((p) => p.key === key), { today: '2026-12-10' }), groups }
console.log(a.ticker, a.logo, 'precios', a.prices.length, 'operaciones', a.trades.length, 'medio', a.avg.slice(-2), a.totals, a.movements.slice(0, 3))
console.log('dca:', pf.positions.filter((p) => p.dca).map((p) => p.ticker).join(' '), '| logos:', pf.positions.slice(0, 6).map((p) => p.logo))
mkdirSync('out', { recursive: true }); writeFileSync('out/asset.json', JSON.stringify(a)); writeFileSync('out/portfolio.json', JSON.stringify(pf))
