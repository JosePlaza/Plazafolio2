// Prueba del Ranking SIN Yahoo: precios de PP y dividendos SIMULADOS desde el Excel. Solo para ver la vista: node scripts/ranking-local.js
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { decodePortfolio } from '../lib/pp/readPortfolio.js'
import { normalize } from '../lib/model/normalize.js'
import { readCartera } from '../lib/excel/readCartera.js'
import { matchExcel, yahooSymbol } from '../lib/model/match.js'
import { rankingUniverse } from '../lib/ranking/universe.js'
import { scoreAsset } from '../lib/ranking/score.js'
const m = normalize(decodePortfolio(readFileSync('fixtures/Porfolio.portfolio')))
const x = readCartera(readFileSync('fixtures/Cartera.xlsx'))
for (const s of m.securities) s.yahoo_symbol = yahooSymbol(matchExcel(s, x.assets)?.ticker)
const excelAssets = x.assets.map((a) => ({ isin: a.isin, name: a.name, class_code: a.classCode, annual_dividend: a.annualDividend, payments_per_year: a.paymentsPerYear, ticker: a.ticker }))
const model = { securities: m.securities, transactions: m.transactions, excelAssets }
const members = [{ security_key: 'BTC', group_id: 3 }, { security_key: 'IE000U9J8HX9', group_id: 2 }, { security_key: 'US7134481081', group_id: 1 }]
const items = rankingUniverse(model, { members, bitcoin: x.bitcoin })
const today = new Date().toISOString().slice(0, 10)
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
for (const it of items) {
  if (!it.fetch) { it.result = null; continue }
  const s = m.securities.find((z) => z.yahoo_symbol === it.symbol)
  const xa = excelAssets.find((a) => yahooSymbol(a.ticker) === it.symbol)
  if (!s || s.prices.length < 600 || !xa?.annual_dividend) { it.result = null; it.date = null; continue }
  // dividendo simulado: el anual del Excel, creciendo entre 0 y 9 % al año hacia el presente
  const g = rnd() * 0.09, ppy = xa.payments_per_year || 4, last = xa.annual_dividend / ppy
  const div = []
  for (let d = Date.parse(s.prices[0].date) + 20 * 864e5; d < Date.now(); d += (365 / ppy) * 864e5) {
    const yrs = (Date.now() - d) / (365 * 864e5)
    const date = s.prices.find((p) => p.date >= new Date(d).toISOString().slice(0, 10))?.date
    if (date && div.at(-1)?.date !== date) div.push({ date, dividend: last / Math.pow(1 + g, Math.floor(yrs)) })
  }
  const fundamentals = [{ date: '2025-12-31', cashDividendsPaid: -40, freeCashFlow: 40 + rnd() * 80, netIncome: 60, EBITDA: 100, totalDebt: rnd() * 400 }]
  const r = scoreAsset({ prices: s.prices, dividends: div, fundamentals, currency: 'EUR' })
  it.date = today; it.result = { ...r, score: r.score ?? null }
}
const out = { date: today, items, groups: [{ id: 1, name: 'Núcleo' }, { id: 2, name: 'Satélite' }, { id: 5, name: 'Dividendos Núcleo' }, { id: 6, name: 'Dividendos Satélite' }, { id: 3, name: 'Dejar diluir' }, { id: 4, name: 'Lista de sustitución' }], pending: 0, simulated: true }
for (const i of items) console.log(i.held ? 'C' : '·', i.ticker.padEnd(6), (i.symbol ?? '-').padEnd(9), i.result ? `${i.result.score} ${i.result.signal} y=${i.result.yield} [${i.result.low}-${i.result.high}] cagr=${i.result.cagr} bands=${i.result.bands?.length}` : (i.reason ?? 'pendiente'))
mkdirSync('out', { recursive: true }); writeFileSync('out/ranking.json', JSON.stringify(out))
