// Conexión con Google: /api/google/login, /api/google/callback y /api/google/picker en una sola función
import login from '../../lib/routes/google/login.js'
import callback from '../../lib/routes/google/callback.js'
import picker from '../../lib/routes/google/picker.js'

const routes = { login, callback, picker }

export default function handler(req, res) {
  const route = routes[req.query.action]
  if (!route) return res.status(404).json({ error: 'No existe' })
  return route(req, res)
}
