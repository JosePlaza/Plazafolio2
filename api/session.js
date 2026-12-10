// ¿Hay sesión? GET → estado; DELETE → cerrar sesión
import { getSession, clearSession } from '../lib/server/session.js'
import { hasCredentials } from '../lib/server/google.js'

export default async function handler(req, res) {
  if (req.method === 'DELETE') { clearSession(res, req); return res.status(204).end() }
  const s = getSession(req)
  if (!s) return res.status(200).json({ signedIn: false })
  res.status(200).json({ signedIn: true, email: s.email, driveConnectedAt: await hasCredentials().catch(() => null) })
}
