// Completa con Yahoo Finance el histórico que Portfolio Performance no tiene: cierres semanales anteriores
// al primer precio de PP, pasados a la divisa del valor y empalmados con el primer precio de PP.
// Se guarda en view_cache como «history:<id>» (no hace falta tabla nueva) y se descarga una sola vez.
import YahooFinance from 'yahoo-finance2'
import { db, ok } from '../server/supabase.js'

let client
const yf = () => (client ??= new YahooFinance({ suppressNotices: ['yahooSurvey'] }))
export const _setClient = (c) => { client = c } // para pruebas
const iso = (d) => new Date(d).toISOString().slice(0, 10)
export const YEARS = 10
const yearsAgo = (n) => { const t = new Date(); t.setFullYear(t.getFullYear() - n); return iso(t) }

async function weekly(symbol, period1) {
  const c = await yf().chart(symbol, { period1, interval: '1wk', return: 'array' }, { validateResult: false })
  return { currency: c.meta?.currency ?? null, points: (c.quotes ?? []).filter((q) => q.close != null).map((q) => [iso(q.date), q.close]) }
}

// Peniques y agorot cotizan en centésimas
const UNIT = { GBp: ['GBP', 0.01], GBX: ['GBP', 0.01], ZAc: ['ZAR', 0.01], ILA: ['ILS', 0.01] }

export async function fetchHistory(sec, ppFirst) {
  const period1 = new Date(yearsAgo(YEARS))
  const y = await weekly(sec.yahoo_symbol, period1)
  let [cur, k] = UNIT[y.currency] ?? [y.currency, 1]
  let pts = y.points.map(([d, v]) => [d, v * k])
  const target = sec.currency || cur
  if (cur && target && cur !== target) {
    // Tipo de cambio semanal: el del viernes de cada semana o, si falta, el último conocido
    const fx = await weekly(`${cur}${target}=X`, period1)
    if (!fx.points.length) throw new Error(`sin cambio ${cur}${target}`)
    let j = 0
    pts = pts.map(([d, v]) => { while (j + 1 < fx.points.length && fx.points[j + 1][0] <= d) j++; return [d, v * fx.points[j][1]] })
  }
  pts = pts.filter(([d]) => !ppFirst || d < ppFirst.date)
  if (!pts.length) return { points: [], currency: target, reason: 'Yahoo no tiene más histórico' }
  // Empalme: si el último precio de Yahoo y el primero de PP se parecen, se ajusta la escala para que no haya salto;
  // si no se parecen (otra clase de acción o mercado), no se usa
  if (ppFirst) {
    const ratio = ppFirst.close / pts.at(-1)[1]
    if (!(ratio > 0.75 && ratio < 1.33)) return { points: [], currency: target, reason: `no encaja con PP (×${ratio.toFixed(2)})` }
    pts = pts.map(([d, v]) => [d, Math.round(v * ratio * 1e4) / 1e4])
  }
  return { points: pts, currency: target, source: sec.yahoo_symbol }
}

const missingTable = (e) => /view_cache/.test(e?.message ?? '')

export async function readHistories(ids) {
  if (!ids.length) return new Map()
  try {
    const rows = ok(await db().from('view_cache').select('name, data').in('name', ids.map((id) => `history:${id}`)))
    return new Map(rows.map((r) => [r.name.slice(8), r.data]))
  } catch (e) { if (missingTable(e)) return new Map(); throw e }
}

// Descarga lo que falte (valores con poco histórico en PP y sin descarga previa) hasta agotar el tiempo
export async function backfillHistories(items, { deadline = Date.now() + 20000 } = {}) {
  const cutoff = yearsAgo(YEARS - 1)
  const need = items.filter((i) => i.sec.yahoo_symbol && (!i.first || i.first.date > cutoff))
  const have = await readHistories(need.map((i) => i.sec.id))
  const todo = need.filter((i) => !have.has(i.sec.id))
  let done = 0
  for (const i of todo) {
    if (Date.now() > deadline) break
    let data
    try { data = await fetchHistory(i.sec, i.first) } catch { continue } // fallo de red o de Yahoo: se reintenta en la próxima sincronización
    try { ok(await db().from('view_cache').upsert({ name: `history:${i.sec.id}`, data: { ...data, at: new Date().toISOString() }, updated_at: new Date().toISOString() }, { onConflict: 'name' })) } catch (e) { if (!missingTable(e)) throw e }
    done++
  }
  return { done, remaining: todo.length - done }
}
