// Qué entra en el Ranking: tus posiciones abiertas y los candidatos del Excel (filas con ticker y sin títulos)
import { computeHoldings } from '../model/holdings.js'
import { matchExcel, yahooSymbol } from '../model/match.js'
import { short, securityKey } from '../model/portfolio.js'
import { logoUrl } from '../model/logo.js'

const CLASS = { RVD: 'RV distribución', RVA: 'RV acumulación', RFD: 'Renta fija', RF: 'Renta fija', ORO: 'Oro', BTC: 'Bitcoin' }
const SKIP = { ORO: 'Oro: no reparte dividendo', BTC: 'Bitcoin: no reparte dividendo', RVA: 'ETF de acumulación: no reparte dividendo', LQ: null, FE: null }

export function rankingUniverse(model, { members = [], bitcoin = null } = {}) {
  const h = computeHoldings(model)
  const total = h.total + (bitcoin?.value ?? 0)
  const byId = new Map(model.securities.map((s) => [s.id, s]))
  const groupOf = new Map(members.map((m) => [m.security_key, m.group_id]))
  const items = []
  const seen = new Set()
  for (const p of h.positions.filter((x) => x.open)) {
    const s = byId.get(p.security)
    const xa = matchExcel(s, model.excelAssets ?? [])
    const code = xa?.class_code
    const symbol = s.yahoo_symbol || yahooSymbol(xa?.ticker)
    const skip = SKIP[code]
    items.push({ key: symbol || s.id, symbol, ticker: short({ ...s, yahoo_symbol: symbol }), name: s.name, isin: s.isin, held: true, weight: p.value / total,
      groupId: groupOf.get(securityKey(s)) ?? null, class: CLASS[code] ?? 'Sin clase', fetch: !!symbol && !skip, reason: skip ?? (symbol ? null : 'Sin ticker de Yahoo en el Excel') })
    if (s.isin) seen.add(s.isin)
    if (symbol) seen.add(symbol)
  }
  if (bitcoin?.value) items.push({ key: 'BTC', symbol: null, ticker: 'BTC', name: 'Bitcoin', isin: null, held: true, weight: bitcoin.value / total, groupId: groupOf.get('BTC') ?? null, class: 'Bitcoin', fetch: false, reason: SKIP.BTC })
  for (const a of model.excelAssets ?? []) {
    const symbol = yahooSymbol(a.ticker)
    if (!symbol || SKIP[a.class_code] !== undefined || seen.has(symbol) || (a.isin && seen.has(a.isin))) continue
    seen.add(symbol)
    items.push({ key: symbol, symbol, ticker: symbol.split('.')[0], name: a.name, isin: a.isin ?? null, held: false, weight: 0, groupId: null, class: CLASS[a.class_code] ?? 'Sin clase', fetch: true, reason: null })
  }
  // Sin tickers del Excel no hay candidatos: falta la columna en Supabase o volver a sincronizar
  items.noTickers = !(model.excelAssets ?? []).some((a) => a.ticker)
  for (const it of items) it.logo = logoUrl({ symbol: it.symbol, name: it.name, isin: it.isin, ticker: it.ticker })
  return items
}
