// Vistas precalculadas: se calculan al sincronizar (y al cambiar grupos o el Ranking) y se guardan en view_cache.
// Abrir una página es leer una fila; si la tabla aún no existe, se calcula al momento como antes.
import { db, ok } from './supabase.js'
import { loadModel, loadTaxonomies, loadBitcoin } from './load.js'
import { buildSummary } from '../model/summary.js'
import { buildPortfolio } from '../model/portfolio.js'
import { buildDividends } from '../model/dividends.js'
import { buildAnalysis } from '../model/analysis.js'
import { buildPlan } from '../model/plan.js'
import { buildMovements } from '../model/movements.js'
import { rankingUniverse } from '../ranking/universe.js'

export const VIEWS = ['summary', 'portfolio', 'dividends', 'analysis', 'plan', 'movements']
const missingTable = (e) => /view_cache/.test(e?.message ?? '')

async function context() {
  const [model, taxonomies, bitcoin, snaps, settings, groups, members, plan, rankRows] = await Promise.all([
    loadModel(), loadTaxonomies(), loadBitcoin(),
    db().from('snapshots').select('date, total, bitcoin, contributed').order('date', { ascending: false }).limit(1).then(ok),
    db().from('settings').select('key, value').then(ok),
    db().from('groups').select('id, name, sort, target_weight').order('sort').then(ok),
    db().from('group_members').select('group_id, security_key, target_weight').then(ok),
    db().from('plan_contributions').select('month, class_code, isin, name, amount').then(ok),
    db().from('rankings').select('date, security_id, score, signal').order('date', { ascending: false }).limit(1000).then(ok),
  ])
  return { model, taxonomies, bitcoin, snap: snaps[0], set: Object.fromEntries(settings.map((s) => [s.key, s.value])), groups, members, plan, rankRows }
}

const builders = {
  summary: (c) => (c.snap ? buildSummary(c.model, c.snap, c.set.goal) : { empty: true }),
  portfolio: (c) => buildPortfolio(c.model, { taxonomies: c.taxonomies, groups: c.groups, members: c.members, bitcoin: c.bitcoin }),
  dividends: (c) => buildDividends(c.model),
  movements: (c) => buildMovements(c.model, { plan: c.plan }),
  analysis: (c) => buildAnalysis(c.model, { taxonomies: c.taxonomies, bitcoin: c.bitcoin }),
  plan: (c) => {
    const latest = new Map()
    for (const r of c.rankRows) if (!latest.has(r.security_id)) latest.set(r.security_id, r)
    const ranking = rankingUniverse(c.model, { bitcoin: c.bitcoin }).filter((u) => u.symbol && latest.has(u.symbol)).map((u) => {
      const r = latest.get(u.symbol)
      return { key: u.key, isin: u.isin, ticker: u.ticker, name: u.name, held: u.held, weight: u.weight, date: r.date, score: r.score == null ? null : Number(r.score), signal: r.signal }
    })
    return buildPlan(c.model, { plan: c.plan, ranking, bitcoin: c.bitcoin, taxonomies: c.taxonomies, goal: c.set.goal?.amount ?? 100000, retireYear: c.set.retireYear ?? 2046 })
  },
}

// Calcula las vistas indicadas y las guarda; devuelve { nombre: datos }
export async function buildViews(names = VIEWS) {
  const c = await context()
  const at = new Date().toISOString()
  const out = {}
  for (const n of names) out[n] = c.model.transactions.length ? { ...builders[n](c), cachedAt: at } : { empty: true }
  try {
    ok(await db().from('view_cache').upsert(names.map((n) => ({ name: n, data: out[n], updated_at: at })), { onConflict: 'name' }))
  } catch (e) { if (!missingTable(e)) throw e }
  return out
}

// Lee una vista guardada; si no está, la calcula
export async function readView(name) {
  try {
    const row = ok(await db().from('view_cache').select('data').eq('name', name).maybeSingle())
    if (row?.data) return row.data
  } catch (e) { if (!missingTable(e)) throw e }
  return (await buildViews([name]))[name]
}

// ¿Hay que recalcular? Si falta alguna vista o la más antigua no es de hoy
export async function viewsStale() {
  try {
    const rows = ok(await db().from('view_cache').select('name, updated_at'))
    if (rows.length < VIEWS.length) return true
    const today = new Date().toISOString().slice(0, 10)
    return rows.some((r) => String(r.updated_at).slice(0, 10) < today)
  } catch { return true }
}
