// Sincroniza Drive → Supabase. La llama la app (al abrir y con «Sincronizar ahora») y Vercel Cron cada día.
import { getSession } from '../lib/server/session.js'
import { env } from '../lib/server/env.js'
import { runSync } from '../lib/sync/run.js'

export default async function handler(req, res) {
  const isCron = req.headers.authorization === `Bearer ${env.cronSecret}`
  if (!isCron && !getSession(req)) return res.status(401).json({ error: 'No has iniciado sesión' })
  try {
    const result = await runSync({ trigger: isCron ? 'cron' : (req.query.trigger === 'open' ? 'open' : 'manual'), force: req.query.force === '1' })
    res.status(200).json(result)
  } catch (e) {
    res.status(500).json({ status: 'error', error: e.message })
  }
}
