// Google OAuth y Drive con fetch (sin dependencias). Permiso: drive.file (solo los archivos elegidos).
import { env } from './env.js'
import { db, ok } from './supabase.js'
import { encrypt, decrypt } from './crypto.js'

export const SCOPES = ['openid', 'email', 'https://www.googleapis.com/auth/drive.file']

export function authUrl(redirectUri, state) {
  const p = new URLSearchParams({
    client_id: env.googleClientId, redirect_uri: redirectUri, response_type: 'code',
    scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state,
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`
}

async function tokenRequest(params) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.googleClientId, client_secret: env.googleClientSecret, ...params }),
  })
  const j = await r.json()
  if (!r.ok) throw new Error(`Google: ${j.error_description ?? j.error ?? r.status}`)
  return j
}
export const exchangeCode = (code, redirectUri) => tokenRequest({ code, redirect_uri: redirectUri, grant_type: 'authorization_code' })

export function emailFromIdToken(idToken) {
  const payload = JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString('utf8'))
  if (payload.aud !== env.googleClientId || !payload.email_verified) throw new Error('Token de Google no válido')
  return payload.email.toLowerCase()
}

export async function saveRefreshToken(refreshToken, scope) {
  ok(await db().from('google_credentials').upsert({ id: true, refresh_token_encrypted: encrypt(refreshToken), scope, updated_at: new Date().toISOString() }))
}
export async function hasCredentials() {
  const rows = ok(await db().from('google_credentials').select('updated_at'))
  return rows.length ? rows[0].updated_at : null
}
export async function accessToken() {
  const rows = ok(await db().from('google_credentials').select('refresh_token_encrypted'))
  if (!rows.length) throw new Error('Google Drive no está conectado')
  const t = await tokenRequest({ refresh_token: decrypt(rows[0].refresh_token_encrypted), grant_type: 'refresh_token' })
  return t.access_token
}

const DRIVE = 'https://www.googleapis.com/drive/v3/files'
async function drive(url, token) {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  if (r.status === 404) throw Object.assign(new Error('El archivo ya no está accesible: vuelve a elegirlo en Ajustes'), { code: 'not_found' })
  if (!r.ok) throw new Error(`Drive ${r.status}: ${(await r.text()).slice(0, 200)}`)
  return r
}
export const fileMeta = async (id, token) =>
  (await drive(`${DRIVE}/${id}?fields=id,name,mimeType,modifiedTime,md5Checksum,trashed&supportsAllDrives=true`, token)).json()
export const download = async (id, token) =>
  Buffer.from(await (await drive(`${DRIVE}/${id}?alt=media&supportsAllDrives=true`, token)).arrayBuffer())
export const exportFile = async (id, mime, token) =>
  Buffer.from(await (await drive(`${DRIVE}/${id}/export?mimeType=${encodeURIComponent(mime)}`, token)).arrayBuffer())
export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
export const SHEET_MIME = 'application/vnd.google-apps.spreadsheet'
