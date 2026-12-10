// Vuelta de Google: comprueba que eres el dueño, guarda el permiso cifrado y abre sesión
import { exchangeCode, emailFromIdToken, saveRefreshToken } from '../../lib/server/google.js'
import { env, baseUrl } from '../../lib/server/env.js'
import { createSession, parseCookies } from '../../lib/server/session.js'

export default async function handler(req, res) {
  const back = (q) => res.redirect(302, `/ajustes?${new URLSearchParams(q)}`)
  try {
    const { code, state, error } = req.query
    if (error) return back({ drive: 'cancelado' })
    if (!state || state !== parseCookies(req).pf_oauth_state) return back({ drive: 'error', motivo: 'La sesión de inicio caducó; vuelve a intentarlo' })
    const tokens = await exchangeCode(code, `${baseUrl(req)}/api/google/callback`)
    const email = emailFromIdToken(tokens.id_token)
    if (email !== env.ownerEmail) return back({ drive: 'error', motivo: `La cuenta ${email} no tiene acceso a Plazafolio` })
    if (tokens.refresh_token) await saveRefreshToken(tokens.refresh_token, tokens.scope)
    createSession(res, req, email)
    back({ drive: 'conectado' })
  } catch (e) {
    back({ drive: 'error', motivo: e.message })
  }
}
