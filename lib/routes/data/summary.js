// Datos del Resumen: patrimonio, variación del día, rentas, meta, mapa de calor y evolución mensual
import { requireOwner } from '../../server/session.js'
import { db, ok } from '../../server/supabase.js'
import { loadModel } from '../../server/load.js'
import { buildSummary } from '../../model/summary.js'

export default async function handler(req, res) {
  if (!requireOwner(req, res)) return
  try {
    res.setHeader('Cache-Control', 'no-store')
    const [snaps, goalRows, model] = await Promise.all([
      db().from('snapshots').select('date, total, bitcoin, contributed').order('date', { ascending: false }).limit(1).then(ok),
      db().from('settings').select('value').eq('key', 'goal').then(ok),
      loadModel(),
    ])
    if (!snaps.length) return res.status(200).json({ empty: true })
    res.status(200).json(buildSummary(model, snaps[0], goalRows[0]?.value))
  } catch (e) { res.status(500).json({ error: e.message }) }
}
