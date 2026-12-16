// Prueba de la Cartera con fixtures/: node scripts/portfolio-local.js
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { decodePortfolio } from '../lib/pp/readPortfolio.js'
import { normalize } from '../lib/model/normalize.js'
import { readCartera } from '../lib/excel/readCartera.js'
import { matchExcel, yahooSymbol } from '../lib/model/match.js'
import { buildPortfolio } from '../lib/model/portfolio.js'
const m = normalize(decodePortfolio(readFileSync('fixtures/Porfolio.portfolio')))
const x = readCartera(readFileSync('fixtures/Cartera.xlsx'))
for (const s of m.securities) s.yahoo_symbol = yahooSymbol(matchExcel(s, x.assets)?.ticker)
const model = { securities: m.securities, transactions: m.transactions, excelAssets: x.assets.map((a) => ({ isin: a.isin, name: a.name, class_code: a.classCode })) }
const groups = [{ id: 1, name: 'Núcleo', sort: 1 }, { id: 2, name: 'Satélite', sort: 2 }, { id: 5, name: 'Dividendos Núcleo', sort: 3 }, { id: 6, name: 'Dividendos Satélite', sort: 4 }, { id: 3, name: 'Dejar diluir', sort: 5 }, { id: 4, name: 'Lista de sustitución', sort: 6 }]
const members = [{ security_key: 'BTC', group_id: 3 }, { security_key: 'IE000U9J8HX9', group_id: 2, target_weight: 0.03 }]
const p = buildPortfolio(model, { taxonomies: m.taxonomies, groups, members, bitcoin: x.bitcoin, today: '2026-12-10' })
console.log('abiertas', p.positions.length, 'cerradas', p.closed.length)
for (const r of p.positions.slice(0, 6)) console.log(r.ticker, '|', r.class, '|', r.sector, '|', r.region, '| grupo', r.groupId, '|', r.value, r.unrealizedPct, '% | renta12', r.income12m, 'YoC', r.yieldOnCost)
console.log('sectores:', [...new Set(p.positions.map((r) => r.sector))].join(', '))
console.log('regiones:', [...new Set(p.positions.map((r) => r.region))].join(', '))
console.log('cerradas:', p.closed.slice(0, 4))
mkdirSync('out', { recursive: true }); writeFileSync('out/portfolio.json', JSON.stringify(p))
