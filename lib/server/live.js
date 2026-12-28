// Cotización en directo: se pide a Yahoo como mucho cada 15 minutos, se guarda en view_cache («live»)
// y se aplica en memoria al calcular las vistas (no toca la tabla de precios ni la foto del día).
import { db, ok } from './supabase.js'
import { liveQuotes, todayMadrid } from '../history/quotes.js'

export const LIVE_EVERY = 15 * 60e3
const LIVE_VIEWS = ['summary', 'portfolio', 'dividends', 'simulations', 'plan', 'assets']
const missingTable = (e) => /view_cache/.test(e?.message ?? '')
const dayOf = (iso) => todayMadrid(new Date(iso))

export async function readLive() {
  try { return ok(await db().from('view_cache').select('data').eq('name', 'live').maybeSingle())?.data ?? null } catch (e) { if (missingTable(e)) return null; throw e }
}

// Cambia en memoria el último precio de cada valor por el del momento (si es de ese día o posterior al último guardado)
export function applyLive(c, live) {
  if (!live?.quotes) return null
  const applied = {}
  for (const [id, q] of Object.entries(live.quotes)) {
    const day = dayOf(q.time)
    if (id === 'BTC') {
      if (c.bitcoin?.units) {
        const value = c.bitcoin.units * q.price
        c.bitcoin = { ...c.bitcoin, price: q.price, value }
        if (c.snap) c.snap = { ...c.snap, bitcoin: value }
        const s = c.model.securities.find((x) => x.id === 'BTC')
        if (s) s.prices = s.prices.filter((p) => p.date < day).concat({ date: day, close: q.price })
        applied[id] = { ...q, day }
      }
      continue
    }
    const s = c.model.securities.find((x) => x.id === id)
    if (!s) continue
    const last = s.prices.at(-1)
    if (last && day < last.date) continue // ya hay un precio más reciente guardado
    s.prices = s.prices.filter((p) => p.date < day).concat({ date: day, close: q.price })
    applied[id] = { ...q, day }
  }
  return { at: live.at, quotes: applied }
}

// Pide las cotizaciones si toca; si alguna ha cambiado, recalcula las vistas que usan precios
export async function refreshLive({ force = false } = {}) {
  const prev = await readLive()
  if (!force && prev?.at && Date.now() - Date.parse(prev.at) < LIVE_EVERY) return { status: 'fresh', at: prev.at }
  const pf = ok(await db().from('view_cache').select('data').eq('name', 'portfolio').maybeSingle())?.data
  const open = (pf?.positions ?? []).filter((p) => p.id)
  const secs = open.length ? ok(await db().from('securities').select('id, yahoo_symbol, currency').in('id', open.map((p) => p.id))) : []
  const bySec = new Map(secs.map((s) => [s.id, s]))
  const items = open.map((p) => {
    const s = bySec.get(p.id)
    // referencia para descartar símbolos que no encajan: el precio que muestra ahora la vista
    return { id: p.id, symbol: p.id === 'BTC' ? 'BTC-EUR' : s?.yahoo_symbol, currency: p.id === 'BTC' ? 'EUR' : s?.currency, last: p.price ? { date: p.priceDate, close: p.price } : null }
  })
  const { quotes, skipped } = await liveQuotes(items)
  const at = new Date().toISOString()
  const changed = Object.entries(quotes).some(([id, q]) => prev?.quotes?.[id]?.time !== q.time || prev?.quotes?.[id]?.price !== q.price)
  try { ok(await db().from('view_cache').upsert({ name: 'live', data: { at, quotes, skipped }, updated_at: at }, { onConflict: 'name' })) } catch (e) { if (!missingTable(e)) throw e }
  if (!changed) return { status: 'unchanged', at }
  const { buildViews } = await import('./views.js')
  await buildViews(LIVE_VIEWS, { backfill: false })
  return { status: 'updated', at, quotes: Object.keys(quotes).length, skipped }
}
