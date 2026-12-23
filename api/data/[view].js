// Datos de las vistas, ya calculados (tabla view_cache). Una sola función: el plan Hobby de Vercel admite 12.
import { requireOwner } from '../../lib/server/session.js'
import { db, ok } from '../../lib/server/supabase.js'
import { VIEWS, readView } from '../../lib/server/views.js'
import { refreshLive, readLive } from '../../lib/server/live.js'

// Estado de la última sincronización (en vivo, no se guarda en caché)
async function syncStatus() {
  const [runs, sources] = await Promise.all([
    db().from('sync_runs').select('started_at, finished_at, trigger, status, summary').neq('status', 'running').order('started_at', { ascending: false }).limit(1).then(ok),
    db().from('sources').select('kind, file_name, modified_time, last_synced_at, status, error').then(ok),
  ])
  const r = runs[0]
  return r ? { at: r.finished_at ?? r.started_at, trigger: r.trigger, status: r.status, note: r.summary?.motivo ?? r.summary?.error ?? null, sources } : { sources }
}

export default async function handler(req, res) {
  if (!requireOwner(req, res)) return
  // /api/data/asset?key=ISIN → ficha de un activo
  const key = String(req.query.key ?? '').replace(/[^A-Za-z0-9-]/g, '')
  const name = req.query.view === 'asset' && key ? `asset:${key}` : req.query.view
  // POST /api/data/live → pide la cotización en directo si toca (como mucho cada 15 min) y recalcula las vistas
  if (name === 'live') {
    try { res.setHeader('Cache-Control', 'no-store'); return res.status(200).json(req.method === 'POST' ? await refreshLive() : await readLive()) }
    catch (e) { return res.status(500).json({ error: e.message }) }
  }
  if (!VIEWS.includes(name) && !name.startsWith('asset:')) return res.status(404).json({ error: 'Esta vista no existe' })
  try {
    res.setHeader('Cache-Control', 'no-store')
    const data = await readView(name)
    res.status(200).json(name === 'movements' && !data.empty ? { ...data, sync: await syncStatus() } : data)
  } catch (e) { res.status(500).json({ error: e.message }) }
}
