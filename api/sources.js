// Archivos elegidos en Drive: GET → estado; POST → guardar elección
import { requireOwner } from '../lib/server/session.js'
import { db, ok } from '../lib/server/supabase.js'

export default async function handler(req, res) {
  if (!requireOwner(req, res)) return
  try {
    res.setHeader('Cache-Control', 'no-store')
    if (req.method === 'POST') {
      const { portfolio, excel } = req.body ?? {}
      const rows = []
      if (portfolio?.id) rows.push({ kind: 'portfolio_performance', drive_file_id: portfolio.id, file_name: portfolio.name, modified_time: null, status: 'pending', error: null })
      if (excel?.id) rows.push({ kind: 'excel', drive_file_id: excel.id, file_name: excel.name, modified_time: null, status: 'pending', error: null })
      if (!rows.length) return res.status(400).json({ error: 'No se ha elegido ningún archivo' })
      ok(await db().from('sources').upsert(rows, { onConflict: 'kind' }))
    }
    const sources = ok(await db().from('sources').select('kind, file_name, modified_time, last_synced_at, status, error'))
    const lastRun = ok(await db().from('sync_runs').select('started_at, finished_at, status, trigger, summary').order('started_at', { ascending: false }).limit(1))
    res.status(200).json({ sources, lastRun: lastRun[0] ?? null })
  } catch (e) { res.status(500).json({ error: e.message }) }
}
