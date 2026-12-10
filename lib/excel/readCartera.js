// Lee del Excel de control solo lo que Portfolio Performance no tiene:
// Bitcoin, la clase de activo propia, la frecuencia de pago y el plan mensual (DCA).
import * as XLSX from 'xlsx'

const CLASSES = { FE: 'Fondo de emergencia', LQ: 'Liquidez', BTC: 'Bitcoin', ORO: 'Oro', RVA: 'RV acumulación', RVD: 'RV distribución', RFD: 'Renta fija', RF: 'Renta fija' }
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const str = (v) => (v == null ? '' : String(v).trim())

function rowsOf(wb, name) {
  const ws = wb.Sheets[name]
  if (!ws) throw new Error(`Falta la hoja ${name} en el Excel`)
  return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null })
}
const findHeader = (rows, first) => rows.findIndex((r) => r.some((c) => str(c).toUpperCase() === first))

export function readCartera(buffer) {
  const wb = XLSX.read(buffer, { type: 'buffer', cellFormula: false })

  // CARTERA: clase, ISIN, ticker, nombre, títulos, precio de entrada, ..., dividendo anual, ..., frecuencia
  const rows = rowsOf(wb, 'CARTERA')
  const h = findHeader(rows, 'ISIN')
  const head = rows[h].map((c) => str(c).toUpperCase())
  const col = (label) => head.findIndex((c) => c.startsWith(label))
  const C = { isin: col('ISIN'), ticker: col('TICKER'), name: col('ASSET'), shares: col('ACCIONES'), entry: col('PRECIO DE ENTRADA'), price: col('COTIZACI'), value: col('VALOR DE POSICI'), div: col('DIVIDENDO'), freq: col('DIST') }
  const assets = []
  for (const r of rows.slice(h + 1)) {
    const code = str(r[C.isin - 1])
    if (!CLASSES[code]) continue
    assets.push({
      classCode: code, className: CLASSES[code],
      isin: /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(str(r[C.isin])) ? str(r[C.isin]) : null,
      ticker: str(r[C.ticker]) || null, name: str(r[C.name]),
      shares: num(r[C.shares]), entryPrice: num(r[C.entry]), price: num(r[C.price]), value: num(r[C.value]),
      annualDividend: num(r[C.div]), paymentsPerYear: num(r[C.freq]),
    })
  }
  const btc = assets.find((a) => a.classCode === 'BTC')

  // DCA: aportación prevista por activo y mes
  const dca = rowsOf(wb, 'DCA')
  const dh = findHeader(dca, 'ISIN')
  const yearRow = dca[dh - 1] ?? []
  const MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']
  let year = null
  const monthCols = []
  dca[dh].forEach((c, i) => {
    if (num(yearRow[i])) year = num(yearRow[i])
    const m = MONTHS.indexOf(str(c).toUpperCase().slice(0, 3))
    if (m >= 0 && year) monthCols.push({ i, month: `${year}-${String(m + 1).padStart(2, '0')}` })
  })
  // si la fila de años no marca el cambio de año, se deduce del paso DIC → ENE
  for (let k = 1; k < monthCols.length; k++) {
    if (monthCols[k].month <= monthCols[k - 1].month) {
      const [y, m] = monthCols[k].month.split('-')
      monthCols[k].month = `${Number(monthCols[k - 1].month.slice(0, 4)) + (m === '01' ? 1 : 0)}-${m}`
    }
  }
  const ic = dca[dh].findIndex((c) => str(c).toUpperCase() === 'ISIN')
  const plan = []
  // DISPONIBLE: lo que hay para invertir cada mes (encima de la cabecera); se guarda como clase BUDGET
  const avail = dca.slice(0, dh).find((r) => /^DISPONIBLE$/i.test(str(r[ic + 2])))
  if (avail) for (const { i, month } of monthCols) { const v = num(avail[i]); if (v) plan.push({ classCode: 'BUDGET', isin: null, name: 'DISPONIBLE', month, amount: v }) }
  for (const r of dca.slice(dh + 1)) {
    let code = str(r[ic - 1])
    if (code === 'ALT') code = /BTC|BITCOIN/i.test(`${str(r[ic + 1])} ${str(r[ic + 2])}`) ? 'BTC' : 'ORO' // oro y Bitcoin vienen como ALT
    if (!CLASSES[code]) continue
    for (const { i, month } of monthCols) {
      const v = num(r[i]); if (v) plan.push({ classCode: code, isin: /^[A-Z]{2}/.test(str(r[ic])) ? str(r[ic]) : null, name: str(r[ic + 2]), month, amount: v })
    }
  }

  return {
    assets,
    bitcoin: btc ? { units: btc.shares, entryPrice: btc.entryPrice, price: btc.price, value: btc.value } : null,
    plan,
  }
}
