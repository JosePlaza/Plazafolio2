// Plan: reparto del mes, oportunidades del Ranking, reglas de EL PLAN y proyección
import { requireOwner } from '../../lib/server/session.js'
import { db, ok } from '../../lib/server/supabase.js'
import { loadModel, loadTaxonomies, loadBitcoin } from '../../lib/server/load.js'
import { rankingUniverse } from '../../lib/ranking/universe.js'
import { buildPlan } from '../../lib/model/plan.js'

export default async function handler(req, res) {
  if (!requireOwner(req, res)) return
  try {
    res.setHeader('Cache-Control', 'no-store')
    const [model, taxonomies, bitcoin, plan, rows, settings] = await Promise.all([
      loadModel(), loadTaxonomies(), loadBitcoin(),
      db().from('plan_contributions').select('month, class_code, isin, name, amount').then(ok),
      db().from('rankings').select('date, security_id, score, signal').order('date', { ascending: false }).limit(1000).then(ok),
      db().from('settings').select('key, value').then(ok),
    ])
    if (!model.transactions.length) return res.status(200).json({ empty: true })
    const latest = new Map()
    for (const r of rows) if (!latest.has(r.security_id)) latest.set(r.security_id, r)
    const ranking = rankingUniverse(model, { bitcoin }).filter((u) => u.symbol && latest.has(u.symbol)).map((u) => {
      const r = latest.get(u.symbol)
      return { key: u.key, isin: u.isin, ticker: u.ticker, name: u.name, held: u.held, weight: u.weight, date: r.date, score: r.score == null ? null : Number(r.score), signal: r.signal }
    })
    const set = Object.fromEntries(settings.map((s) => [s.key, s.value]))
    res.status(200).json(buildPlan(model, { plan, ranking, bitcoin, taxonomies, goal: set.goal?.amount ?? 100000, retireYear: set.retireYear ?? 2046 }))
  } catch (e) { res.status(500).json({ error: e.message }) }
}
