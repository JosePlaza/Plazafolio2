// Ranking: GET devuelve los activos con su última puntuación; POST descarga de Yahoo lo que falte hoy (por tandas)
import { requireOwner } from '../lib/server/session.js'
import { db, ok } from '../lib/server/supabase.js'
import { loadUniverse, refreshRanking } from '../lib/ranking/refresh.js'
import { buildViews } from '../lib/server/views.js'

export default async function handler(req, res) {
  if (!requireOwner(req, res)) return
  res.setHeader('Cache-Control', 'no-store')
  try {
    if (req.method === 'POST') {
      const r = await refreshRanking({ force: req.query.force === '1', deadline: Date.now() + 40000 })
      if (!r.remaining && r.processed) await buildViews(['plan']) // el Plan usa las señales del Ranking
      return res.status(200).json(r)
    }
    const [universe, rows, groups] = await Promise.all([
      loadUniverse(),
      db().from('rankings').select('date, security_id, score, signal, breakdown').order('date', { ascending: false }).limit(1000).then(ok),
      db().from('groups').select('id, name').order('sort').then(ok),
    ])
    const latest = new Map()
    for (const r of rows) if (!latest.has(r.security_id)) latest.set(r.security_id, r)
    const date = rows[0]?.date ?? null
    const items = universe.map((u) => {
      const r = u.symbol ? latest.get(u.symbol) : null
      return { ...u, date: r?.date ?? null, result: r ? { ...r.breakdown, score: r.score == null ? null : Number(r.score), signal: r.signal } : null }
    })
    const pending = universe.filter((u) => u.fetch && latest.get(u.symbol)?.date !== new Date().toISOString().slice(0, 10)).length
    res.status(200).json({ date, items, groups, pending, noTickers: !!universe.noTickers })
  } catch (e) { res.status(500).json({ error: e.message }) }
}
