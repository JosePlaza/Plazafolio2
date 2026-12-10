import { createClient } from '@supabase/supabase-js'
import { env } from './env.js'
let client
export function db() {
  if (!client) client = createClient(env.supabaseUrl, env.serviceKey, { auth: { persistSession: false } })
  return client
}
// Lanza si Supabase devuelve error
export const ok = ({ data, error }) => { if (error) throw new Error(`Supabase: ${error.message}`); return data }
