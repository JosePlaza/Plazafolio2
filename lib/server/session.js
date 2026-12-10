// Sesión mínima en cookie firmada. Solo el dueño (OWNER_EMAIL) puede entrar.
import { env } from './env.js'
import { sign, verify } from './crypto.js'

const COOKIE = 'pf_session'
const DAYS = 90

export function parseCookies(req) {
  return Object.fromEntries((req.headers.cookie ?? '').split(';').filter(Boolean).map((c) => {
    const i = c.indexOf('='); return [c.slice(0, i).trim(), decodeURIComponent(c.slice(i + 1))]
  }))
}
export function cookie(name, value, { maxAge, secure = true } = {}) {
  return [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', secure ? 'Secure' : null,
    maxAge != null ? `Max-Age=${maxAge}` : null].filter(Boolean).join('; ')
}
export const isSecure = (req) => (req.headers['x-forwarded-proto'] ?? 'http') === 'https'

export function createSession(res, req, email) {
  const payload = Buffer.from(JSON.stringify({ email, exp: Date.now() + DAYS * 864e5 })).toString('base64url')
  res.setHeader('Set-Cookie', cookie(COOKIE, `${payload}.${sign(payload)}`, { maxAge: DAYS * 86400, secure: isSecure(req) }))
}
export function clearSession(res, req) {
  res.setHeader('Set-Cookie', cookie(COOKIE, '', { maxAge: 0, secure: isSecure(req) }))
}
export function getSession(req) {
  const raw = parseCookies(req)[COOKIE]
  if (!raw) return null
  const [payload, sig] = raw.split('.')
  if (!verify(payload, sig)) return null
  const s = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
  if (s.exp < Date.now() || s.email !== env.ownerEmail) return null
  return s
}
// Devuelve la sesión o responde 401
export function requireOwner(req, res) {
  const s = getSession(req)
  if (!s) { res.status(401).json({ error: 'No has iniciado sesión' }); return null }
  return s
}
