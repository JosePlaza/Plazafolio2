// Variables de entorno del servidor (nunca llegan al navegador)
const need = (k) => {
  const v = process.env[k]
  if (!v) throw new Error(`Falta la variable de entorno ${k}`)
  return v
}
export const env = {
  get supabaseUrl() { return need('VITE_SUPABASE_URL') },
  get serviceKey() { return need('SUPABASE_SERVICE_ROLE_KEY') },
  get anonKey() { return process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || null },
  get googleClientId() { return need('GOOGLE_CLIENT_ID') },
  get googleClientSecret() { return need('GOOGLE_CLIENT_SECRET') },
  get googleApiKey() { return need('GOOGLE_API_KEY') },
  get googleAppId() { return need('GOOGLE_APP_ID') },
  get encryptionKey() { return need('TOKEN_ENCRYPTION_KEY') },
  get cronSecret() { return need('CRON_SECRET') },
  get ownerEmail() { return need('OWNER_EMAIL').toLowerCase() },
}
export function baseUrl(req) {
  const proto = req.headers['x-forwarded-proto'] ?? 'http'
  return `${proto}://${req.headers['x-forwarded-host'] ?? req.headers.host}`
}
