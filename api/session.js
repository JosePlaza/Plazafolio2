// Sesión. GET → estado; DELETE → cerrar sesión;
// POST { action: login | register | forgot | reset } → email y contraseña (Supabase Auth), además de Google
import { getSession, clearSession, createSession } from '../lib/server/session.js'
import { hasCredentials } from '../lib/server/google.js'
import { login, register, forgot, reset } from '../lib/server/auth.js'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'DELETE') { clearSession(res, req); return res.status(204).end() }
  if (req.method === 'POST') {
    const { action, email, password, accessToken } = req.body ?? {}
    try {
      if (action === 'login') { createSession(res, req, await login(email, password)); return res.status(200).json({ signedIn: true }) }
      if (action === 'register') return res.status(200).json({ ok: true, ...(await register(req, email, password)) })
      if (action === 'forgot') { await forgot(req, email); return res.status(200).json({ ok: true }) }
      if (action === 'reset') { createSession(res, req, await reset(accessToken, password)); return res.status(200).json({ signedIn: true }) }
      return res.status(400).json({ error: 'Acción no válida' })
    } catch (e) { return res.status(e.status ?? 500).json({ error: e.message }) }
  }
  const s = getSession(req)
  if (!s) return res.status(200).json({ signedIn: false })
  res.status(200).json({ signedIn: true, email: s.email, driveConnectedAt: await hasCredentials().catch(() => null) })
}
