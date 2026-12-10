<script setup>
import { ref, computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { X, ChevronDown, ChevronRight } from 'lucide-vue-next'
import { api } from '../lib/api'
import { eur, pct, tone, privateMode } from '../lib/format'

const d = ref(null)
const error = ref(null)
const by = ref((() => { try { return localStorage.getItem('pf-cartera-by') || 'group' } catch { return 'group' } })())
const selected = ref(null)
const showClosed = ref(false)
const saving = ref(false)

onMounted(load)
async function load() {
  try {
    const r = await api('data/portfolio')
    if (!r.empty && !Array.isArray(r.positions)) throw new Error('La respuesta del servidor no tiene el formato esperado')
    d.value = r
  } catch (e) { error.value = e }
}
function setBy(v) { by.value = v; try { localStorage.setItem('pf-cartera-by', v) } catch {} }

const MODES = [['group', 'Grupo'], ['class', 'Clase'], ['sector', 'Sector'], ['region', 'Región']]
const groupName = (id) => d.value?.groups.find((g) => g.id === id)?.name ?? 'Sin grupo'
const keyOf = (p) => (by.value === 'group' ? groupName(p.groupId) : p[by.value])

// Secciones con los datos agregados de cada grupo
const sections = computed(() => {
  if (!d.value?.positions) return []
  const map = new Map()
  for (const p of d.value.positions) {
    const k = keyOf(p)
    if (!map.has(k)) map.set(k, { name: k, items: [] })
    map.get(k).items.push(p)
  }
  const order = by.value === 'group' ? [...d.value.groups.map((g) => g.name), 'Sin grupo'] : null
  return [...map.values()].map((s) => {
    const sum = (f) => s.items.reduce((a, p) => a + (p[f] ?? 0), 0)
    const value = sum('value'), cost = sum('cost'), income = sum('income12m'), unreal = sum('unrealized')
    const withChange = s.items.filter((p) => p.change != null)
    const best = [...withChange].sort((a, b) => b.unrealizedPct - a.unrealizedPct)[0]
    const g = by.value === 'group' ? d.value.groups.find((x) => x.name === s.name) : null
    return { ...s, value, weight: value / d.value.total, target: g?.target_weight ?? null, unrealized: unreal, unrealizedPct: cost ? (unreal / cost) * 100 : null, income, yoc: cost ? (income / cost) * 100 : null, count: s.items.length, best }
  }).sort((a, b) => (order ? order.indexOf(a.name) - order.indexOf(b.name) : b.value - a.value))
})

const w = (x) => (x == null ? '—' : `${(x * 100).toFixed(1).replace('.', ',')} %`)
const num = (n, dec = 4) => (n == null ? '—' : n.toLocaleString('es-ES', { maximumFractionDigits: dec }))
const fdate = (s) => (s ? new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
const initials = (p) => p.ticker.slice(0, 2)

async function assign(groupId) {
  const p = selected.value
  saving.value = true
  try {
    await api('groups', { method: 'POST', body: { key: p.key, groupId } })
    p.groupId = groupId
    d.value.positions.find((x) => x.id === p.id).groupId = groupId
  } catch (e) { alert(e.message) } finally { saving.value = false }
}
</script>

<template>
  <section class="page portfolio">
    <p class="pf-overline">¿Qué tengo?</p>
    <h1 class="h1 page-title">Cartera</h1>

    <div v-if="error" class="pf-card empty">
      <h2 class="h2">{{ error.status === 401 ? 'Inicia sesión para ver tu cartera' : 'No se pudieron cargar los datos' }}</h2>
      <p class="body muted">{{ error.status === 401 ? 'Conecta Google Drive en Ajustes.' : error.message }}</p>
      <RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Ir a Ajustes</RouterLink>
    </div>

    <div v-else-if="d && d.empty" class="pf-card empty"><h2 class="h2">Aún no hay datos</h2><RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Sincronizar en Ajustes</RouterLink></div>

    <template v-else-if="d">
      <div class="toolbar">
        <div class="pf-seg" role="group" aria-label="Agrupar por">
          <button v-for="m in MODES" :key="m[0]" :aria-pressed="by === m[0]" @click="setBy(m[0])">{{ m[1] }}</button>
        </div>
        <span class="body-sm muted">{{ d.positions.length }} posiciones · {{ eur(d.total) }}</span>
      </div>

      <!-- Resumen por grupo -->
      <div class="group-cards">
        <div v-for="s in sections" :key="s.name" class="pf-card gcard">
          <p class="pf-overline">{{ s.name }}</p>
          <p class="gcard-value">{{ eur(s.value, { decimals: 0 }) }}</p>
          <div class="wbar" :title="`Peso ${w(s.weight)}${s.target != null ? ' · objetivo ' + w(s.target) : ''}`">
            <span :style="{ width: `${Math.min(s.weight * 100, 100)}%` }" />
            <i v-if="s.target != null" :style="{ left: `${s.target * 100}%` }" />
          </div>
          <dl class="gcard-stats">
            <div><dt>Peso</dt><dd class="pf-num">{{ w(s.weight) }}</dd></div>
            <div><dt>Plusvalía</dt><dd class="pf-num" :class="`t-${tone(s.unrealizedPct)}`">{{ pct(s.unrealizedPct) }}</dd></div>
            <div><dt>Renta 12 m</dt><dd class="pf-num">{{ eur(s.income, { decimals: 0 }) }}</dd></div>
            <div><dt>YoC</dt><dd class="pf-num">{{ s.yoc == null ? '—' : pct(s.yoc, { sign: false }) }}</dd></div>
          </dl>
          <p class="body-sm muted">{{ s.count }} {{ s.count === 1 ? 'activo' : 'activos' }}<template v-if="s.best"> · mejor: {{ s.best.ticker }} {{ pct(s.best.unrealizedPct) }}</template></p>
        </div>
      </div>

      <!-- Posiciones -->
      <div class="pf-card list-card">
        <table class="pf-table">
          <thead><tr><th>Activo</th><th class="is-num">Valor</th><th class="is-num col-w">Peso</th><th class="is-num">Hoy</th><th class="is-num">Plusvalía</th><th class="is-num col-inc">Renta 12 m</th></tr></thead>
          <tbody v-for="s in sections" :key="s.name">
            <tr class="sec-row"><td colspan="6"><span class="pf-overline">{{ s.name }}</span> <span class="body-sm muted pf-num">{{ w(s.weight) }}</span></td></tr>
            <tr v-for="p in s.items" :key="p.id" class="pos-row" tabindex="0" @click="selected = p" @keydown.enter="selected = p">
              <td>
                <div class="pf-asset">
                  <span class="pf-asset__logo">{{ initials(p) }}</span>
                  <div class="asset-text">
                    <div class="pf-asset__name">{{ p.name }}</div>
                    <div class="pf-asset__ticker">{{ p.ticker }}<span class="m-only"> · {{ w(p.weight) }}</span></div>
                  </div>
                  <div class="m-only m-right">
                    <div class="pf-num">{{ eur(p.value) }}</div>
                    <span class="pf-delta pf-delta--bare" :class="`pf-delta--${tone(p.change)}`">{{ p.change == null ? 's/d' : pct(p.change) }}</span>
                  </div>
                </div>
              </td>
              <td class="is-num">{{ eur(p.value) }}</td>
              <td class="is-num col-w">{{ w(p.weight) }}</td>
              <td class="is-num"><span class="pf-delta pf-delta--bare" :class="`pf-delta--${tone(p.change)}`">{{ p.change == null ? 's/d' : pct(p.change) }}</span></td>
              <td class="is-num"><span class="pf-delta pf-delta--bare" :class="`pf-delta--${tone(p.unrealized)}`">{{ eur(p.unrealized, { sign: true }) }}</span><div class="body-sm muted pf-num">{{ pct(p.unrealizedPct) }}</div></td>
              <td class="is-num col-inc">{{ eur(p.income12m) }}<div class="body-sm muted pf-num">{{ p.yieldOnCost ? 'YoC ' + pct(p.yieldOnCost, { sign: false }) : '' }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Vendidos -->
      <div v-if="d.closed.length" class="pf-card list-card">
        <button class="closed-toggle" :aria-expanded="showClosed" @click="showClosed = !showClosed">
          <component :is="showClosed ? ChevronDown : ChevronRight" :size="18" :stroke-width="1.75" />
          <span class="h3">Vendidos</span><span class="body-sm muted">{{ d.closed.length }} activos · resultado {{ eur(d.closed.reduce((a, c) => a + c.result, 0), { sign: true }) }}</span>
        </button>
        <table v-if="showClosed" class="pf-table">
          <thead><tr><th>Activo</th><th class="is-num">Vendido</th><th class="is-num">Plusvalía</th><th class="is-num">Dividendos</th><th class="is-num">Resultado</th></tr></thead>
          <tbody><tr v-for="c in d.closed" :key="c.id">
            <td><div class="pf-asset__name">{{ c.name }}</div></td>
            <td class="is-num">{{ fdate(c.soldOn) }}</td>
            <td class="is-num"><span class="pf-delta pf-delta--bare" :class="`pf-delta--${tone(c.realized)}`">{{ eur(c.realized, { sign: true }) }}</span></td>
            <td class="is-num">{{ eur(c.dividends) }}</td>
            <td class="is-num"><span class="pf-delta pf-delta--bare" :class="`pf-delta--${tone(c.result)}`">{{ eur(c.result, { sign: true }) }}</span></td>
          </tr></tbody>
        </table>
      </div>
    </template>

    <div v-else class="skeleton big" />

    <!-- Ficha del activo -->
    <div v-if="selected" class="drawer-backdrop" @click.self="selected = null">
      <aside class="drawer" role="dialog" :aria-label="selected.name">
        <header class="drawer-head">
          <div class="pf-asset">
            <span class="pf-asset__logo">{{ initials(selected) }}</span>
            <div><div class="h3">{{ selected.name }}</div><div class="pf-asset__ticker">{{ selected.ticker }}{{ selected.isin ? ' · ' + selected.isin : '' }}</div></div>
          </div>
          <button class="pf-btn pf-btn--ghost pf-btn--sm icon-only" aria-label="Cerrar" @click="selected = null"><X :size="20" :stroke-width="1.75" /></button>
        </header>
        <p class="drawer-value pf-num">{{ eur(selected.value) }}</p>
        <p class="body-sm muted">
          <span class="pf-delta" :class="`pf-delta--${tone(selected.change)}`">{{ selected.change == null ? 's/d' : pct(selected.change) }}</span>
          hoy · {{ w(selected.weight) }} de la cartera
        </p>
        <dl class="facts">
          <div><dt>Títulos</dt><dd class="pf-num">{{ privateMode ? '•••' : num(selected.shares) }}</dd></div>
          <div><dt>Precio medio</dt><dd class="pf-num">{{ eur(selected.avgCost, { hide: false }) }}</dd></div>
          <div><dt>Precio actual</dt><dd class="pf-num">{{ eur(selected.price, { hide: false }) }}</dd></div>
          <div><dt>Coste</dt><dd class="pf-num">{{ eur(selected.cost) }}</dd></div>
          <div><dt>Plusvalía</dt><dd class="pf-num" :class="`t-${tone(selected.unrealized)}`">{{ eur(selected.unrealized, { sign: true }) }} · {{ pct(selected.unrealizedPct) }}</dd></div>
          <div><dt>Dividendos cobrados</dt><dd class="pf-num">{{ eur(selected.dividends) }}</dd></div>
          <div><dt>Renta 12 meses</dt><dd class="pf-num">{{ eur(selected.income12m) }}</dd></div>
          <div><dt>Yield on cost</dt><dd class="pf-num">{{ selected.yieldOnCost ? pct(selected.yieldOnCost, { sign: false }) : '—' }}</dd></div>
          <div><dt>Clase</dt><dd>{{ selected.class }}</dd></div>
          <div><dt>Sector</dt><dd>{{ selected.sector }}</dd></div>
          <div><dt>Región</dt><dd>{{ selected.region }}</dd></div>
          <div><dt>Primera compra</dt><dd>{{ fdate(selected.firstBuy) }}</dd></div>
        </dl>
        <h3 class="h3">Grupo</h3>
        <div class="chips" role="radiogroup" aria-label="Grupo">
          <button v-for="g in [...d.groups, { id: null, name: 'Sin grupo' }]" :key="g.id ?? 'none'" class="chip" role="radio"
            :aria-checked="selected.groupId === g.id" :disabled="saving" @click="assign(g.id)">{{ g.name }}</button>
        </div>
        <p class="body-sm muted">Los grupos se crean y ordenan en Ajustes. Cambiar el grupo no toca tus datos de Portfolio Performance.</p>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.portfolio { display: flex; flex-direction: column; gap: var(--space-4); }
.page-title { margin-bottom: var(--space-2); }
.toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); }
.toolbar .pf-seg { overflow-x: auto; max-width: 100%; }
.group-cards { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(240px, 80%); gap: var(--space-3); overflow-x: auto; padding-bottom: var(--space-1); scroll-snap-type: x mandatory; }
.gcard { display: flex; flex-direction: column; gap: var(--space-2); padding: var(--space-5); scroll-snap-align: start; }
.gcard p { margin: 0; }
.gcard-value { font-family: var(--font-mono); font-size: 22px; line-height: 28px; font-weight: 500; }
.wbar { position: relative; height: 6px; border-radius: var(--radius-full); background: var(--surface-sunken); }
.wbar span { display: block; height: 100%; border-radius: inherit; background: var(--accent); }
.wbar i { position: absolute; top: -3px; width: 2px; height: 12px; background: var(--ink); }
.gcard-stats { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-2) var(--space-4); margin: 0; }
.gcard-stats dt, .facts dt { font-size: 12px; line-height: 16px; color: var(--ink-subtle); }
.gcard-stats dd, .facts dd { margin: 0; font-size: 14px; }
.t-gain { color: var(--gain); } .t-loss { color: var(--loss); }
.list-card { padding: var(--space-2) 0; overflow: hidden; }
.sec-row td { padding-top: var(--space-5); background: transparent !important; border-bottom-color: var(--line); }
.pos-row { cursor: pointer; }
.pos-row:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
.asset-text { min-width: 0; }
.pf-asset__name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 32ch; }
.m-only { display: none; }
.closed-toggle { display: flex; align-items: center; gap: var(--space-2); width: 100%; padding: var(--space-3) var(--space-4); background: none; border: 0; color: var(--ink); cursor: pointer; font: inherit; text-align: left; }
.closed-toggle .h3 { margin: 0; }
.drawer-backdrop { position: fixed; inset: 0; z-index: 40; background: var(--overlay); display: flex; justify-content: flex-end; }
.drawer { width: min(var(--layout-drawer), 100%); height: 100%; overflow-y: auto; background: var(--surface-raised); box-shadow: var(--shadow-3); padding: var(--space-6); display: flex; flex-direction: column; gap: var(--space-3); }
.drawer > * { flex-shrink: 0; }
.drawer-head { display: flex; justify-content: space-between; align-items: flex-start; gap: var(--space-3); }
.drawer-head .h3, .drawer .h3 { margin: 0; }
.drawer-value { margin: var(--space-2) 0 0; font-size: 32px; line-height: 40px; font-weight: 500; }
.drawer p { margin: 0; }
.facts { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3) var(--space-4); margin: var(--space-2) 0; padding: var(--space-4) 0; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
.chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.chip { font: inherit; font-size: 13px; height: 36px; padding: 0 var(--space-4); border-radius: var(--radius-full); border: 1px solid var(--line-strong); background: transparent; color: var(--ink); cursor: pointer; }
.chip[aria-checked="true"] { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.chip:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.skeleton { background: var(--surface); border-radius: var(--radius-lg); animation: pulse 1.4s ease-in-out infinite; }
.big { min-height: 480px; }
@keyframes pulse { 50% { opacity: .55; } }

/* Móvil: lista de dos líneas */
@media (max-width: 899px) {
  .pf-table thead, .pf-table td:not(:first-child) { display: none; }
  .pf-table td { padding: var(--space-3) var(--space-4); }
  .m-only { display: inline; }
  .m-right { display: block; margin-left: auto; text-align: right; font-size: 14px; }
  .pf-asset__name { max-width: 20ch; }
  .drawer-backdrop { align-items: flex-end; }
  .drawer { height: auto; max-height: 88dvh; border-radius: var(--radius-xl) var(--radius-xl) 0 0; padding-bottom: calc(env(safe-area-inset-bottom) + var(--space-6)); }
}
@media (min-width: 900px) { .group-cards { grid-auto-flow: row; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); overflow: visible; } }
@media (max-width: 1199px) { .col-w, .col-inc { display: none; } }
</style>
