// Sincroniza Drive → Supabase. La llama la app (al abrir y con «Sincronizar ahora») y Vercel Cron cada día.
import { getSession } from '../lib/server/session.js'
import { env } from '../lib/server/env.js'
import { runSync } from '../lib/sync/run.js'
import { refreshRanking } from '../lib/ranking/refresh.js'
import { buildViews, viewsStale } from '../lib/server/views.js'

export default async function handler(req, res) {
  const isCron = req.headers.authorization === `Bearer ${env.cronSecret}`
  if (!isCron && !getSession(req)) return res.status(401).json({ error: 'No has iniciado sesión' })
  try {
    const started = Date.now()
    const result = await runSync({ trigger: isCron ? 'cron' : (req.query.trigger === 'open' ? 'open' : 'manual'), force: req.query.force === '1' })
    // Si han llegado datos nuevos (o las vistas no son de hoy), se recalculan y se guardan
    // Si se ha unido a otra sincronización en marcha, las vistas las recalcula esa
    if (result.status === 'ok' || (!['joined', 'busy'].includes(result.status) && await viewsStale())) { await buildViews(); result.views = true }
    // El cron de cada mañana aprovecha el tiempo que sobra para adelantar el Ranking; lo que falte se completa al abrirlo
    if (isCron) { try { result.ranking = await refreshRanking({ deadline: started + 45000 }); if (!result.ranking.remaining && result.ranking.processed) await buildViews(['plan']) } catch (e) { result.ranking = { error: e.message } } }
    res.status(200).json(result)
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message })
  }
}
