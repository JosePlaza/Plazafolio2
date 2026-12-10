// Cartera: posiciones, vendidas, clasificaciones y grupos
import { requireOwner } from '../../lib/server/session.js'
import { db, ok } from '../../lib/server/supabase.js'
import { loadModel, loadTaxonomies, loadBitcoin } from '../../lib/server/load.js'
import { buildPortfolio } from '../../lib/model/portfolio.js'

export default async function handler(req, res) {
  if (!requireOwner(req, res)) return
  try {
    res.setHeader('Cache-Control', 'no-store')
    const [model, taxonomies, bitcoin, groups, members] = await Promise.all([
      loadModel(), loadTaxonomies(), loadBitcoin(),
      db().from('groups').select('id, name, sort, target_weight').order('sort').then(ok),
      db().from('group_members').select('group_id, security_key, target_weight').then(ok),
    ])
    if (!model.transactions.length) return res.status(200).json({ empty: true })
    res.status(200).json(buildPortfolio(model, { taxonomies, groups, members, bitcoin }))
  } catch (e) { res.status(500).json({ error: e.message }) }
}
