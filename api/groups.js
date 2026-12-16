// Grupos (configuración de la persona usuaria): GET → lista; POST → asignar un activo a un grupo
import { requireOwner } from '../lib/server/session.js'
import { db, ok } from '../lib/server/supabase.js'
import { buildViews } from '../lib/server/views.js'
import { ensureGroups } from '../lib/server/groups.js'

export default async function handler(req, res) {
  if (!requireOwner(req, res)) return
  try {
    res.setHeader('Cache-Control', 'no-store')
    await ensureGroups()
    if (req.method === 'POST') {
      const { key, groupId, targetWeight } = req.body ?? {}
      if (!key) return res.status(400).json({ error: 'Falta el activo' })
      if (groupId == null) ok(await db().from('group_members').delete().eq('security_key', key))
      else ok(await db().from('group_members').upsert({ security_key: key, group_id: groupId, target_weight: targetWeight ?? null }, { onConflict: 'security_key' }))
      await buildViews(['portfolio', `asset:${key}`])
    }
    const groups = ok(await db().from('groups').select('id, name, sort, target_weight').order('sort'))
    const members = ok(await db().from('group_members').select('group_id, security_key, target_weight'))
    res.status(200).json({ groups, members })
  } catch (e) { res.status(500).json({ error: e.message }) }
}
