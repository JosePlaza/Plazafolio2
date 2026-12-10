// Datos para abrir el selector de archivos de Google en el navegador
import { requireOwner } from '../../lib/server/session.js'
import { accessToken } from '../../lib/server/google.js'
import { env } from '../../lib/server/env.js'

export default async function handler(req, res) {
  if (!requireOwner(req, res)) return
  try {
    res.setHeader('Cache-Control', 'no-store')
    res.status(200).json({ accessToken: await accessToken(), apiKey: env.googleApiKey, appId: env.googleAppId, clientId: env.googleClientId })
  } catch (e) { res.status(400).json({ error: e.message }) }
}
