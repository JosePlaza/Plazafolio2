// Inicia sesión con Google y pide el permiso de solo lectura (drive.file)
import { randomBytes } from 'node:crypto'
import { authUrl } from '../../lib/server/google.js'
import { baseUrl } from '../../lib/server/env.js'
import { cookie, isSecure } from '../../lib/server/session.js'

export default function handler(req, res) {
  const state = randomBytes(16).toString('hex')
  res.setHeader('Set-Cookie', cookie('pf_oauth_state', state, { maxAge: 600, secure: isSecure(req) }))
  res.redirect(302, authUrl(`${baseUrl(req)}/api/google/callback`, state))
}
