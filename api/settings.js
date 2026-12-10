// Ajustes de la persona usuaria: meta y reglas de EL PLAN. GET → valores; POST { rules } → guarda y recalcula las vistas
import { requireOwner } from '../lib/server/session.js'
import { db, ok } from '../lib/server/supabase.js'
import { DEFAULT_RULES, readRules } from '../lib/model/rules.js'
import { buildViews } from '../lib/server/views.js'

const NUM = ['goal', 'planTarget', 'retireYear', 'coreCount', 'satelliteCount', 'coreWeight', 'satelliteWeight', 'weightTolerance', 'positionMax', 'jeqpTarget', 'jeqpMax', 'btcMin', 'btcMax', 'btcReview', 'withdrawal']

export default async function handler(req, res) {
  if (!requireOwner(req, res)) return
  res.setHeader('Cache-Control', 'no-store')
  try {
    if (req.method === 'POST') {
      const body = req.body?.rules ?? {}
      const clean = {}
      for (const k of NUM) if (k in body) clean[k] = body[k] === '' || body[k] == null ? null : Number(body[k])
      if ('dilute' in body) clean.dilute = String(body.dilute ?? '').slice(0, 200)
      if (Array.isArray(body.scenarios) && body.scenarios.length === 3) clean.scenarios = body.scenarios.map(Number)
      for (const [k, v] of Object.entries(clean)) if (v != null && typeof v === 'number' && !isFinite(v)) return res.status(400).json({ error: `Valor no válido: ${k}` })
      const { goal, ...rest } = clean
      if (goal) ok(await db().from('settings').upsert({ key: 'goal', value: { amount: goal, currency: 'EUR' } }, { onConflict: 'key' }))
      ok(await db().from('settings').upsert({ key: 'rules', value: rest }, { onConflict: 'key' }))
      await buildViews(['summary', 'plan', 'analysis'])
    }
    const rows = ok(await db().from('settings').select('key, value'))
    res.status(200).json({ rules: readRules(Object.fromEntries(rows.map((r) => [r.key, r.value]))), defaults: DEFAULT_RULES })
  } catch (e) { res.status(500).json({ error: e.message }) }
}
