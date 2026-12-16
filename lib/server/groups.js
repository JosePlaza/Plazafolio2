// Grupos fijos de la cartera, en su orden. Se crean (o se reordenan) solos: no hace falta tocar Supabase a mano.
import { db, ok } from './supabase.js'

export const DEFAULT_GROUPS = ['Núcleo', 'Satélite', 'Dividendos Núcleo', 'Dividendos Satélite', 'Dejar diluir', 'Lista de sustitución']

let ensured = false
export async function ensureGroups() {
  if (ensured) return
  ok(await db().from('groups').upsert(DEFAULT_GROUPS.map((name, i) => ({ name, sort: i + 1 })), { onConflict: 'name' }))
  ensured = true
}
