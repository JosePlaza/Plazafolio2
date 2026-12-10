// Actualiza el Ranking del día: descarga de Yahoo y puntúa los activos que aún no tienen resultado hoy, hasta agotar el tiempo
import { db, ok } from '../server/supabase.js'
import { loadModel, loadBitcoin } from '../server/load.js'
import { rankingUniverse } from './universe.js'
import { fetchAsset } from './yahoo.js'
import { scoreAsset } from './score.js'

const today = () => new Date().toISOString().slice(0, 10)

export async function loadUniverse() {
  const [model, bitcoin, members] = await Promise.all([loadModel(), loadBitcoin(), db().from('group_members').select('group_id, security_key').then(ok)])
  return rankingUniverse(model, { members, bitcoin })
}

export async function refreshRanking({ deadline = Date.now() + 45000, force = false, concurrency = 4 } = {}) {
  const date = today()
  if (force) ok(await db().from('rankings').delete().eq('date', date))
  const universe = (await loadUniverse()).filter((i) => i.fetch)
  const done = new Set((ok(await db().from('rankings').select('security_id').eq('date', date)) ?? []).map((r) => r.security_id))
  const todo = universe.filter((i) => !done.has(i.symbol))
  let processed = 0, failed = 0
  const next = () => todo.shift()
  async function worker() {
    for (let it = next(); it; it = next()) {
      if (Date.now() > deadline) { todo.unshift(it); return }
      let row
      try {
        const data = await fetchAsset(it.symbol)
        const r = scoreAsset(data)
        row = { date, security_id: it.symbol, score: r.score ?? null, signal: r.signal, breakdown: { ...r, yahooName: data.name } }
      } catch (e) {
        failed++
        row = { date, security_id: it.symbol, score: null, signal: 'sin datos', breakdown: { reason: `Yahoo no devolvió datos (${String(e.message).slice(0, 80)})` } }
      }
      ok(await db().from('rankings').upsert(row, { onConflict: 'date,security_id' }))
      processed++
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  if (!todo.length) ok(await db().from('rankings').delete().lt('date', new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10)))
  return { date, processed, failed, remaining: todo.length, total: universe.length }
}
