// Datos de las vistas, ya calculados (tabla view_cache). Una sola función: el plan Hobby de Vercel admite 12.
import { requireOwner } from '../../lib/server/session.js'
import { VIEWS, readView } from '../../lib/server/views.js'

export default async function handler(req, res) {
  if (!requireOwner(req, res)) return
  const name = req.query.view
  if (!VIEWS.includes(name)) return res.status(404).json({ error: 'Esta vista no existe' })
  try {
    res.setHeader('Cache-Control', 'no-store')
    res.status(200).json(await readView(name))
  } catch (e) { res.status(500).json({ error: e.message }) }
}
