// Cifrado del permiso de Google (AES-256-GCM) y firma de la sesión (HMAC-SHA256)
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { env } from './env.js'

const key = () => {
  const k = Buffer.from(env.encryptionKey, 'base64')
  if (k.length !== 32) throw new Error('TOKEN_ENCRYPTION_KEY debe tener 32 bytes en base64')
  return k
}
export function encrypt(text) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key(), iv)
  const data = Buffer.concat([c.update(text, 'utf8'), c.final()])
  return [iv, c.getAuthTag(), data].map((b) => b.toString('base64')).join('.')
}
export function decrypt(payload) {
  const [iv, tag, data] = payload.split('.').map((s) => Buffer.from(s, 'base64'))
  const d = createDecipheriv('aes-256-gcm', key(), iv)
  d.setAuthTag(tag)
  return Buffer.concat([d.update(data), d.final()]).toString('utf8')
}
export function sign(value) {
  return createHmac('sha256', key()).update(value).digest('base64url')
}
export function verify(value, signature) {
  const a = Buffer.from(sign(value)), b = Buffer.from(signature ?? '')
  return a.length === b.length && timingSafeEqual(a, b)
}
