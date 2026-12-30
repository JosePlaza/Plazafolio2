// Vistas precalculadas: se calculan al sincronizar (y al cambiar grupos o el Ranking) y se guardan en view_cache.
// Abrir una página es leer una fila; si la tabla aún no existe, se calcula al momento como antes.
import { db, ok } from './supabase.js'
import { loadModel, loadTaxonomies, loadBitcoin, loadPriceHistory } from './load.js'
import { backfillHistories, readHistories } from '../history/yahoo.js'
import { ensureGroups } from './groups.js'
import { buildSummary } from '../model/summary.js'
import { buildPortfolio } from '../model/portfolio.js'
import { buildDividends } from '../model/dividends.js'
import { buildAnalysis, dailySeries } from '../model/analysis.js'
import { buildPlan } from '../model/plan.js'
import { buildMovements } from '../model/movements.js'
import { buildAsset } from '../model/asset.js'
import { buildSimulations } from '../model/simulations.js'
import { readRules } from '../model/rules.js'
import { rankingUniverse } from '../ranking/universe.js'
import { readLive, applyLive } from './live.js'
import { planMonthFor } from '../model/plan.js'

export const VIEWS = ['summary', 'portfolio', 'dividends', 'analysis', 'plan', 'movements', 'simulations']
const missingTable = (e) => /view_cache/.test(e?.message ?? '')

async function context() {
  try { await ensureGroups() } catch {}
  const [model, taxonomies, bitcoin, snaps, settings, groups, members, plan, rankRows] = await Promise.all([
    loadModel(), loadTaxonomies(), loadBitcoin(),
    db().from('snapshots').select('date, total, bitcoin, contributed').order('date', { ascending: false }).limit(1).then(ok),
    db().from('settings').select('key, value').then(ok),
    db().from('groups').select('id, name, sort, target_weight').order('sort').then(ok),
    db().from('group_members').select('group_id, security_key, target_weight').then(ok),
    db().from('plan_contributions').select('month, class_code, isin, name, amount').then(ok),
    db().from('rankings').select('date, security_id, score, signal').order('date', { ascending: false }).limit(1000).then(ok),
  ])
  const set = Object.fromEntries(settings.map((s) => [s.key, s.value]))
  const month = new Date().toISOString().slice(0, 7)
  // Activos con aportación en el plan que se ve en Plan (el del mes siguiente si ya está definido)
  const dcaMonth = planMonthFor(plan)
  const dca = new Set(plan.filter((p) => p.month === dcaMonth && p.class_code !== 'BUDGET' && Number(p.amount) > 0 && p.isin).map((p) => p.isin))
  const c = { model, taxonomies, bitcoin, snap: snaps[0], set, rules: readRules(set), groups, members, plan, rankRows, dca }
  // Cotización en directo, si la hay (solo en memoria)
  try { c.live = applyLive(c, await readLive()) } catch { c.live = null }
  return c
}

const portfolioOf = (c) => (c._pf ??= buildPortfolio(c.model, { taxonomies: c.taxonomies, groups: c.groups, members: c.members, bitcoin: c.bitcoin, dca: c.dca }))
const assetOf = (c, key) => {
  const row = portfolioOf(c).positions.find((p) => p.key === key)
  if (!row) return { missing: true }
  const h = c.history?.get(row.id)
  const model = h ? { ...c.model, securities: [{ ...c.model.securities.find((s) => s.id === row.id), prices: h.prices }] } : c.model
  return { ...buildAsset(model, row), groups: c.groups, yahooUntil: h?.yahooUntil ?? null }
}

// Histórico completo de las fichas: todo lo de PP y, antes, lo que se haya descargado de Yahoo
async function loadHistories(c, keys, { backfill }) {
  const rows = portfolioOf(c).positions.filter((p) => keys.includes(p.key))
  const pp = new Map()
  for (let i = 0; i < rows.length; i += 6) await Promise.all(rows.slice(i, i + 6).map(async (r) => pp.set(r.id, await loadPriceHistory(r.id))))
  const items = rows.map((r) => ({ sec: c.model.securities.find((s) => s.id === r.id), first: pp.get(r.id)?.[0] })).filter((i) => i.sec)
  if (backfill) { try { await backfillHistories(items) } catch {} }
  const yh = await readHistories(items.map((i) => i.sec.id))
  c.history = new Map(rows.map((r) => {
    const y = yh.get(r.id)?.points ?? []
    const prices = [...y.map(([date, close]) => ({ date, close })), ...(pp.get(r.id) ?? [])]
    return [r.id, { prices, yahooUntil: y.length ? pp.get(r.id)?.[0]?.date ?? null : null }]
  }))
}

const builders = {
  summary: (c) => (c.snap ? buildSummary(c.model, c.snap, { amount: c.rules.goal }) : { empty: true }),
  // Cartera + serie diaria para la gráfica de evolución: [fecha, valor, índice de rentabilidad (TTWROR), aportado neto].
  // Sin Bitcoin (no hay histórico de unidades); el índice descuenta las aportaciones
  portfolio: (c) => ({ ...portfolioOf(c), history: dailySeries(c.model, new Date().toISOString().slice(0, 10)).map((p) => [p.date, Math.round(p.value * 100) / 100, Math.round(p.index * 1e6) / 1e6, Math.round(p.contributed * 100) / 100]) }),
  dividends: (c) => ({ ...buildDividends(c.model), yields: portfolioOf(c).yields }),
  movements: (c) => buildMovements(c.model, { plan: c.plan }),
  simulations: (c) => {
    const year = new Date().toISOString().slice(0, 4)
    const mv = buildMovements(c.model, { plan: c.plan })
    const month = new Date().toISOString().slice(0, 7)
    const budget = c.plan.filter((p) => p.class_code === 'BUDGET')
    const monthly = Number(budget.find((b) => b.month === month)?.amount ?? budget.at(-1)?.amount ?? 0) || null
    return buildSimulations(c.model, portfolioOf(c), { yearGains: mv.tax?.find((t) => t.year === year)?.net ?? 0, monthly })
  },
  analysis: (c) => buildAnalysis(c.model, { taxonomies: c.taxonomies, bitcoin: c.bitcoin, rules: c.rules }),
  plan: (c) => {
    const latest = new Map()
    for (const r of c.rankRows) if (!latest.has(r.security_id)) latest.set(r.security_id, r)
    const ranking = rankingUniverse(c.model, { bitcoin: c.bitcoin }).filter((u) => u.symbol && latest.has(u.symbol)).map((u) => {
      const r = latest.get(u.symbol)
      return { key: u.key, isin: u.isin, ticker: u.ticker, name: u.name, held: u.held, weight: u.weight, date: r.date, score: r.score == null ? null : Number(r.score), signal: r.signal }
    })
    return buildPlan(c.model, { plan: c.plan, ranking, bitcoin: c.bitcoin, taxonomies: c.taxonomies, groups: c.groups, members: c.members, rules: c.rules })
  },
}

// Súbelo cuando cambie la forma de alguna vista: las guardadas con otra versión se recalculan en la siguiente sincronización
export const VIEWS_VERSION = 8

// Calcula las vistas indicadas y las guarda; «assets» se convierte en una ficha por cada posición abierta
export async function buildViews(names = [...VIEWS, 'assets'], { backfill = true } = {}) {
  const c = await context()
  const at = new Date().toISOString()
  const list = names.flatMap((n) => (n === 'assets' ? portfolioOf(c).positions.map((p) => `asset:${p.key}`) : [n]))
  const assetKeys = list.filter((n) => n.startsWith('asset:')).map((n) => n.slice(6))
  if (assetKeys.length) await loadHistories(c, assetKeys, { backfill: backfill && names.includes('assets') })
  const out = {}
  for (const n of list) {
    if (!c.model.transactions.length) { out[n] = { empty: true }; continue }
    out[n] = { ...(n.startsWith('asset:') ? assetOf(c, n.slice(6)) : builders[n](c)), cachedAt: at, v: VIEWS_VERSION, live: c.live }
  }
  try {
    const rows = list.map((n) => ({ name: n, data: out[n], updated_at: at }))
    for (let i = 0; i < rows.length; i += 10) ok(await db().from('view_cache').upsert(rows.slice(i, i + 10), { onConflict: 'name' }))
    // fichas de posiciones que ya no existen
    if (names.includes('assets')) ok(await db().from('view_cache').delete().like('name', 'asset:%').lt('updated_at', at))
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
    const rows = ok(await db().from('view_cache').select('name, updated_at, v:data->v').not('name', 'like', 'asset:%'))
    if (rows.length < VIEWS.length) return true
    const today = new Date().toISOString().slice(0, 10)
    return rows.some((r) => String(r.updated_at).slice(0, 10) < today || r.v !== VIEWS_VERSION)
  } catch { return true }
}
