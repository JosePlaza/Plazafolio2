// Prueba del importador con archivos locales: node scripts/import-local.js [archivo.portfolio] [archivo.xlsx]
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { decodePortfolio } from '../lib/pp/readPortfolio.js'
import { normalize } from '../lib/model/normalize.js'
import { computeHoldings } from '../lib/model/holdings.js'
import { readCartera } from '../lib/excel/readCartera.js'

const ppPath = process.argv[2] ?? 'fixtures/Porfolio.portfolio'
const xlPath = process.argv[3] ?? 'fixtures/Cartera.xlsx'
const eur = (n) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'

const model = normalize(decodePortfolio(readFileSync(ppPath)))
const excel = readCartera(readFileSync(xlPath))
const h = computeHoldings(model)
const counts = model.transactions.reduce((m, t) => ((m[t.type] = (m[t.type] ?? 0) + 1), m), {})

console.log(`Portfolio Performance: ${model.securities.length} valores · ${model.transactions.length} movimientos (${model.transactions[0].date} → ${model.transactions.at(-1).date})`)
console.log('  tipos:', counts)
console.log(`  posiciones abiertas: ${h.positions.filter((p) => p.open).length} · invertido ${eur(h.invested)} · efectivo ${eur(h.cash)}`)
console.log(`Excel: ${excel.assets.length} filas de cartera · Bitcoin ${excel.bitcoin?.units} BTC (${eur(excel.bitcoin?.value ?? 0)}) · ${excel.plan.length} aportaciones planificadas`)

// Cruce de títulos PP ↔ Excel por ISIN
const xl = new Map(excel.assets.filter((a) => a.isin).map((a) => [a.isin, a]))
const diffs = h.positions.filter((p) => p.open && p.isin && xl.has(p.isin) && Math.abs(xl.get(p.isin).shares - p.shares) > 1e-4)
const missing = h.positions.filter((p) => p.open && (!p.isin || !xl.has(p.isin))).map((p) => p.name)
console.log(diffs.length ? `  títulos distintos: ${diffs.map((p) => `${p.name} PP ${p.shares} / Excel ${xl.get(p.isin).shares}`).join('; ')}` : '  títulos: PP y Excel cuadran en todas las posiciones con ISIN')
if (missing.length) console.log(`  sin cruzar (sin ISIN en PP o fuera del Excel): ${missing.join(', ')}`)
console.log(`Patrimonio consolidado: ${eur(h.total + (excel.bitcoin?.value ?? 0))}`)

mkdirSync('out', { recursive: true })
writeFileSync('out/snapshot.json', JSON.stringify({ model: { ...model, securities: model.securities.map(({ prices, ...s }) => ({ ...s, prices: prices.length })) }, holdings: h, excel }, null, 2))
console.log('Resumen guardado en out/snapshot.json')
