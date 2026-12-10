// Última foto de la cartera, para el Resumen
import { requireOwner } from '../../lib/server/session.js'
import { db, ok } from '../../lib/server/supabase.js'

export default async function handler(req, res) {
  if (!requireOwner(req, res)) return
  try {
    res.setHeader('Cache-Control', 'no-store')
    const snaps = ok(await db().from('snapshots').select('*').order('date', { ascending: false }).limit(2))
    const goal = ok(await db().from('settings').select('value').eq('key', 'goal'))
    res.status(200).json({ snapshot: snaps[0] ?? null, previous: snaps[1] ?? null, goal: goal[0]?.value ?? { amount: 100000 } })
  } catch (e) { res.status(500).json({ error: e.message }) }
}
