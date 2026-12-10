// Cruza un valor de Portfolio Performance con su fila del Excel: por ISIN o, si falta, por la primera palabra del nombre
const key = (s) => (s ?? '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[\s,.\-_]+/).filter(Boolean)[0] ?? ''
export function matchExcel(security, excelAssets) {
  if (security.isin) { const a = excelAssets.find((x) => x.isin === security.isin); if (a) return a }
  const k = key(security.name)
  return k.length > 2 ? excelAssets.find((x) => key(x.name) === k) ?? null : null
}
// Símbolo de Yahoo válido a partir del ticker del Excel (PEP, IBE.MC, EUNL.DE…)
export const yahooSymbol = (t) => (t && t !== '-' && /^[A-Z0-9^][A-Z0-9.\-^=]{0,14}$/i.test(t) && !/^[A-Z]{2}[A-Z0-9]{9}\d/.test(t) ? t.toUpperCase() : null)
