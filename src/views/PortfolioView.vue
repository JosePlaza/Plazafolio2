<script setup>
import Num from '../components/Num.vue'
import { ref, computed, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { ArrowLeft } from 'lucide-vue-next'
import { eur, pct, tone, css, byMonth } from '../lib/format'
import DateTile from '../components/DateTile.vue'
import { useView } from '../lib/useView'
import PriceTag from '../components/PriceTag.vue'
import PortfolioEvolution from '../components/PortfolioEvolution.vue'
import AssetAvatar from '../components/AssetAvatar.vue'
import Sparkline from '../components/Sparkline.vue'
import AllocationPie from '../components/AllocationPie.vue'
import LogoLoader from '../components/LogoLoader.vue'

const { d, error } = useView('data/portfolio', (r) => Array.isArray(r.positions), { live: true })
// Fecha de la cotización más reciente (sin Bitcoin, que cotiza siempre)
const lastDate = computed(() => (d.value?.positions ?? []).filter((p) => p.id !== 'BTC').map((p) => p.priceDate).filter(Boolean).sort().at(-1) ?? null)
const router = useRouter()
const by = ref((() => { try { return localStorage.getItem('pf-cartera-by') || 'group' } catch { return 'group' } })())
const picked = ref(null)
const showClosed = ref(false)
function setBy(v) { by.value = v; picked.value = null; try { localStorage.setItem('pf-cartera-by', v) } catch {} }

const MODES = [['none', 'Sin grupo'], ['group', 'Grupo'], ['class', 'Clase'], ['sector', 'Sector'], ['region', 'Región']]
const PALETTE = ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'accent', 'chart-6']
const groupName = (id) => d.value?.groups.find((g) => g.id === id)?.name ?? 'Sin grupo'
const keyOf = (p) => (by.value === 'group' ? groupName(p.groupId) : p[by.value])

const agg = (name, items) => {
  const sum = (f) => items.reduce((a, p) => a + (p[f] ?? 0), 0)
  const value = sum('value'), cost = sum('cost'), income = sum('fwdGross'), unreal = sum('unrealized')
  const g = by.value === 'group' ? d.value.groups.find((x) => x.name === name) : null
  return { name, items, value, weight: value / d.value.total, target: g?.target_weight ?? null, unrealized: unreal, unrealizedPct: cost ? (unreal / cost) * 100 : null,
    income, yld: value ? (income / value) * 100 : null, yoc: cost ? (income / cost) * 100 : null, count: items.length, change: value ? items.reduce((a, p) => a + (p.change ?? 0) * p.value, 0) / value : null }
}
// Secciones de la tabla (con «Sin grupo», una sola sin cabecera)
const sections = computed(() => {
  if (!d.value?.positions) return []
  if (by.value === 'none') return [agg('Todas', d.value.positions)]
  const map = new Map()
  for (const p of d.value.positions) { const k = keyOf(p); if (!map.has(k)) map.set(k, []); map.get(k).push(p) }
  const order = by.value === 'group' ? [...d.value.groups.map((g) => g.name), 'Sin grupo'] : null
  return [...map].map(([k, items]) => agg(k, items)).sort((a, b) => (order ? order.indexOf(a.name) - order.indexOf(b.name) : b.value - a.value))
})
// Tramos del donut: por sección o, sin grupo, por activo (los pequeños juntos en «Otros»)
const slices = computed(() => {
  if (!d.value) return []
  const base = by.value === 'none'
    ? (() => { const ps = d.value.positions; const top = ps.slice(0, 10).map((p) => agg(p.ticker, [p])); const rest = ps.slice(10); return rest.length ? [...top, agg('Otros', rest)] : top })()
    : sections.value
  return base.map((s, i) => ({ ...s, color: s.name === 'Sin grupo' || s.name === 'Otros' || /^Sin /.test(s.name) ? css('chart-6') : css(PALETTE[i % (PALETTE.length - 1)]) }))
})
const detail = computed(() => slices.value.find((s) => s.name === picked.value) ?? null)
// El detalle se queda pintado (oculto) para que la card no cambie de alto y el fundido de salida tenga contenido
const lastPicked = ref(null)
watch(detail, (v) => { if (v) lastPicked.value = v.name })
const shown = computed(() => detail.value ?? slices.value.find((s) => s.name === lastPicked.value) ?? slices.value[0] ?? null)
// Toda la cartera: yield y YoC del cálculo común (sobre el patrimonio, con efectivo), los mismos que Dividendos y Simulaciones
const total = computed(() => (d.value ? { ...agg('Cartera', d.value.positions), ...(d.value.yields ? { yld: d.value.yields.all.yield, yoc: d.value.yields.all.yoc } : {}) } : null))

const w = (x) => (x == null ? '—' : `${(x * 100).toFixed(1).replace('.', ',')} %`)
const fdate = (s) => (s ? new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
const open = (p) => router.push({ name: 'activo', params: { key: p.key } })
</script>

<template>
  <section class="page portfolio">
    <p class="pf-overline">¿Qué tengo?</p>
    <div class="title-row"><h1 class="h1 page-title">Cartera</h1><PriceTag v-if="d && !d.empty" :date="lastDate" :live="d.live" :at="d.cachedAt" /></div>

    <div v-if="error" class="pf-card empty">
      <h2 class="h2">{{ error.status === 401 ? 'Inicia sesión para ver tu cartera' : 'No se pudieron cargar los datos' }}</h2>
      <p class="body muted">{{ error.status === 401 ? 'Conecta Google Drive en Ajustes.' : error.message }}</p>
      <RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Ir a Ajustes</RouterLink>
    </div>

    <div v-else-if="d && d.empty" class="pf-card empty"><h2 class="h2">Aún no hay datos</h2><RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Sincronizar en Ajustes</RouterLink></div>

    <template v-else-if="d">
      <PortfolioEvolution v-if="d.history?.length > 1" :history="d.history" class="evo-card" />

      <div class="toolbar">
        <div class="pf-seg" role="group" aria-label="Agrupar por">
          <button v-for="m in MODES" :key="m[0]" :aria-pressed="by === m[0]" @click="setBy(m[0])">{{ m[1] }}</button>
        </div>
        <span class="body-sm muted">{{ d.positions.length }} posiciones · <Num :value="d.total" /></span>
      </div>

      <!-- Distribución: donut + resumen o detalle del tramo elegido -->
      <div class="pf-card alloc">
        <div class="pie">
          <AllocationPie :items="slices" :selected="picked" :center-value="detail ? detail.weight * 100 : d.total" :center-kind="detail ? 'pct' : 'eur'" :center-decimals="detail ? 1 : 0" :sub="detail ? detail.name : 'en total'" @select="picked = $event" />
        </div>
        <div class="panel">
          <section class="face" :class="{ on: !detail }" :inert="!!detail" :aria-hidden="!!detail">
            <p class="pf-overline">Resumen</p>
            <dl class="stats">
              <div><dt>Patrimonio</dt><dd class="pf-num big"><Num :value="d.total" /></dd></div>
              <div><dt>Posiciones</dt><dd class="pf-num big">{{ d.positions.length }}</dd></div>
              <div><dt>Plusvalía latente</dt><dd class="pf-num" :class="`t-${tone(total.unrealized)}`"><span class="nw"><Num :value="total.unrealized" sign /></span> <span class="nw sub"><Num kind="pct" :value="total.unrealizedPct" /></span></dd></div>
              <div><dt>Hoy</dt><dd class="pf-num" :class="`t-${tone(total.change)}`"><Num kind="pct" :value="total.change" /></dd></div>
              <div><dt>Dividendo anual (bruto)</dt><dd class="pf-num"><Num :value="total.income" /></dd></div>
              <div><dt>Yield · YoC</dt><dd class="pf-num"><Num kind="pct" :value="total.yld" :sign="false" /> <span class="nw sub">YoC <Num kind="pct" :value="total.yoc" :sign="false" /></span></dd></div>
            </dl>
            <ul class="legend">
              <li v-for="s in slices" :key="s.name"><button @click="picked = s.name"><i :style="{ background: s.color }" /><span class="lg-name">{{ s.name }}</span><b class="pf-num"><Num kind="pct" :value="s.weight * 100" :decimals="1" :sign="false" /></b></button></li>
            </ul>
            <p class="body-sm muted">Pulsa un tramo para ver su detalle.</p>
          </section>
          <section v-if="shown" class="face" :class="{ on: !!detail }" :inert="!detail" :aria-hidden="!detail">
            <div class="det-head">
              <p class="pf-overline"><i class="sw" :style="{ background: shown.color }" /> {{ shown.name }}</p>
              <button class="back body-sm" @click="picked = null"><ArrowLeft :size="16" :stroke-width="1.75" /> Resumen</button>
            </div>
            <dl class="stats">
              <div><dt>Valor</dt><dd class="pf-num big"><Num :value="shown.value" /></dd></div>
              <div><dt>Peso</dt><dd class="pf-num big"><Num kind="pct" :value="(shown.weight) == null ? null : (shown.weight) * 100" :decimals="1" :sign="false" /><span v-if="shown.target != null" class="muted small"> / objetivo <Num kind="pct" :value="(shown.target) == null ? null : (shown.target) * 100" :decimals="1" :sign="false" /></span></dd></div>
              <div><dt>Plusvalía</dt><dd class="pf-num" :class="`t-${tone(shown.unrealized)}`"><span class="nw"><Num :value="shown.unrealized" sign /></span> <span class="nw sub"><Num kind="pct" :value="shown.unrealizedPct" /></span></dd></div>
              <div><dt>Hoy</dt><dd class="pf-num" :class="`t-${tone(shown.change)}`"><Num kind="pct" :value="shown.change" /></dd></div>
              <div><dt>Dividendo anual (bruto)</dt><dd class="pf-num"><Num :value="shown.income" /></dd></div>
              <div><dt>Yield · YoC</dt><dd class="pf-num"><Num kind="pct" :value="shown.yld" :sign="false" /> <span class="nw sub">YoC <Num kind="pct" :value="shown.yoc" :sign="false" /></span></dd></div>
            </dl>
            <p class="pf-overline chips-title">{{ shown.items.length }} {{ shown.items.length === 1 ? 'activo' : 'activos' }}</p>
            <ul class="chips">
              <li v-for="p in shown.items" :key="p.id"><button class="chip" :title="p.name" @click="open(p)">
                <AssetAvatar :logo="p.logo" :ticker="p.ticker" :size="20" />
                <span class="chip-tk">{{ p.ticker }}</span><span class="chip-v pf-num">{{ eur(p.value, { decimals: 0 }) }}</span>
              </button></li>
            </ul>
          </section>
        </div>
      </div>

      <!-- Posiciones -->
      <div class="pf-card list-card">
        <table class="pf-table">
          <thead><tr><th>Activo</th><th class="is-num">Posición</th><th class="col-spark">6 meses</th><th class="is-num">Hoy</th><th class="is-num">Plusvalía</th><th class="is-num col-inc">Div. anual</th></tr></thead>
          <tbody v-for="s in sections" :key="s.name">
            <tr v-if="by !== 'none'" class="sec-row"><td colspan="6"><span class="pf-overline">{{ s.name }}</span> <span class="body-sm muted pf-num"><Num kind="pct" :value="s.weight * 100" :decimals="1" :sign="false" /> · <Num :value="s.value" :decimals="0" /></span></td></tr>
            <tr v-for="p in s.items" :key="p.id" class="pos-row" tabindex="0" @click="open(p)" @keydown.enter="open(p)">
              <td>
                <div class="pf-asset">
                  <AssetAvatar :logo="p.logo" :ticker="p.ticker" :dca="p.dca" />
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
              <td class="is-num"><div class="pf-num">{{ eur(p.value) }}</div><div class="body-sm muted pf-num">{{ w(p.weight) }}</div></td>
              <td class="col-spark"><Sparkline :values="p.spark" /></td>
              <td class="is-num"><span class="pf-delta pf-delta--bare" :class="`pf-delta--${tone(p.change)}`">{{ p.change == null ? 's/d' : pct(p.change) }}</span></td>
              <td class="is-num"><span class="pf-delta pf-delta--bare" :class="`pf-delta--${tone(p.unrealized)}`">{{ eur(p.unrealized, { sign: true }) }}</span><div class="body-sm muted pf-num">{{ pct(p.unrealizedPct) }}</div></td>
              <td class="is-num col-inc">{{ p.fwdGross ? eur(p.fwdGross) : '—' }}<div class="body-sm muted pf-num">{{ p.fwdGross ? `${pct(p.yieldFwd, { sign: false })} · YoC ${pct(p.yocFwd, { sign: false })}` : '' }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="body-sm muted legend-dca"><i class="dot-demo" /> Con plan de inversión (DCA) este mes</p>

      <!-- Vendidos -->
      <div v-if="d.closed.length" class="pf-card list-card">
        <button class="closed-toggle" :aria-expanded="showClosed" @click="showClosed = !showClosed">
          <span class="h3">Vendidos</span><span class="body-sm muted">{{ d.closed.length }} activos · resultado <Num :value="d.closed.reduce((a, c) => a + c.result, 0)" sign /></span>
        </button>
        <table v-if="showClosed" class="pf-table closed">
          <thead><tr><th>Vendido</th><th>Activo</th><th class="is-num col-m">Plusvalía</th><th class="is-num col-m">Dividendos</th><th class="is-num">Resultado</th></tr></thead>
          <tbody><template v-for="g in byMonth([...d.closed].sort((x, y) => String(y.soldOn).localeCompare(String(x.soldOn))), (c) => c.soldOn)" :key="g.key">
            <tr class="pf-month-row"><td colspan="5"><span class="pf-month">{{ g.month }} <span>{{ g.year }}</span></span></td></tr>
            <tr v-for="c in g.items" :key="c.id">
              <td class="date-cell"><DateTile :date="c.soldOn" /></td>
              <td><div class="pf-asset"><AssetAvatar class="cl-av" :logo="c.logo" :ticker="c.ticker" :size="28" /><div class="cl-who"><div class="pf-asset__name cl-name">{{ c.name }}</div><div class="pf-asset__ticker cl-only"><span class="nowrap">plusvalía {{ eur(c.realized, { sign: true }) }}</span> · <span class="nowrap">div. {{ eur(c.dividends) }}</span></div></div></div></td>
              <td class="is-num col-m"><span class="pf-delta pf-delta--bare" :class="`pf-delta--${tone(c.realized)}`">{{ eur(c.realized, { sign: true }) }}</span></td>
              <td class="is-num col-m">{{ eur(c.dividends) }}</td>
              <td class="is-num"><span class="pf-delta pf-delta--bare" :class="`pf-delta--${tone(c.result)}`">{{ eur(c.result, { sign: true }) }}</span></td>
            </tr>
          </template></tbody>
        </table>
      </div>
    </template>

    <LogoLoader v-else label="Cargando tu cartera" />
  </section>
</template>

<style scoped>
.portfolio { display: flex; flex-direction: column; gap: var(--space-4); }
.page-title { margin-bottom: var(--space-2); }
.title-row { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-3); flex-wrap: wrap; }
.toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); }
.toolbar .pf-seg { overflow-x: auto; max-width: 100%; }
.toolbar .pf-seg button { white-space: nowrap; flex: none; }
.alloc { display: grid; grid-template-columns: 1fr; gap: var(--space-4); align-items: center; }
.panel { display: grid; min-width: 0; align-self: stretch; }
/* Resumen y detalle ocupan la misma celda: la card mide lo que el más alto y nunca cambia de alto; se cambia con un fundido */
.face { grid-area: 1 / 1; display: flex; flex-direction: column; gap: var(--space-3); min-width: 0; opacity: 0; visibility: hidden; transition: opacity .22s ease, visibility 0s linear .22s; }
.face.on { opacity: 1; visibility: visible; transition: opacity .22s ease .08s, visibility 0s; }
@media (prefers-reduced-motion: reduce) { .face, .face.on { transition: none; } }
.det-head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
.chips-title { margin-top: var(--space-1) !important; }
.chips { list-style: none; margin: 0; padding: 0 2px 2px 0; display: flex; flex-wrap: wrap; align-content: flex-start; gap: var(--space-2); flex: 1 1 0; min-height: 76px; overflow-y: auto; -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 18px), transparent); mask-image: linear-gradient(to bottom, #000 calc(100% - 18px), transparent); padding-bottom: 14px; }
.chip { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 10px 0 6px; border-radius: var(--radius-full); border: 1px solid var(--line); background: var(--surface-raised); color: var(--ink); font: inherit; font-size: 13px; cursor: pointer; }
.chip:hover { border-color: var(--line-strong); }
.chip-tk { font-weight: 500; }
.chip-v { color: var(--ink-muted); font-size: 12px; }
.panel p { margin: 0; }
.stats { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3) var(--space-5); margin: 0; }
.stats dt { font-size: 12px; line-height: 16px; color: var(--ink-subtle); }
.stats dd { margin: 0; font-size: 14px; }
.stats .big { font-size: 20px; line-height: 28px; }
.small { font-size: 12px; }
.legend { list-style: none; margin: 0; padding: 0 0 12px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: 26px; align-content: start; gap: 2px var(--space-4);
  /* Alto fijo (5 filas) para que la card no cambie entre Grupo, Clase, Sector, Región o Sin grupo; si hay más tramos, se desplaza por dentro */
  height: 152px; overflow-y: auto; -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 16px), transparent); mask-image: linear-gradient(to bottom, #000 calc(100% - 16px), transparent); }
.legend button { display: flex; align-items: center; gap: var(--space-2); width: 100%; padding: 4px 0; background: none; border: 0; color: var(--ink); font: inherit; font-size: 13px; cursor: pointer; text-align: left; }
.legend button:hover { color: var(--accent); }
.legend i, .sw { width: 10px; height: 10px; border-radius: 3px; flex: none; display: inline-block; }
.legend b { margin-left: auto; font-size: 12px; font-weight: 500; white-space: nowrap; flex: none; }
.lg-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.legend li + li button { border-top: 0; }
.nw { white-space: nowrap; }
.sub { font-size: 12px; opacity: .85; }
.back { display: inline-flex; align-items: center; gap: var(--space-1); align-self: flex-start; background: none; border: 0; padding: 0; color: var(--accent); cursor: pointer; font: inherit; }
.t-gain { color: var(--gain); } .t-loss { color: var(--loss); }
.list-card { padding: var(--space-2) 0; overflow: hidden; }
.sec-row td { padding-top: var(--space-5); background: transparent !important; border-bottom-color: var(--line); }
.pos-row { cursor: pointer; }
.pos-row:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
.asset-text { min-width: 0; }
.pf-asset__name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 32ch; }
.col-spark { width: 112px; }
.m-only { display: none; }
.legend-dca { display: flex; align-items: center; gap: var(--space-2); margin: calc(var(--space-2) * -1) 0 0; }
.dot-demo { width: 9px; height: 9px; border-radius: 50%; background: var(--gain); display: inline-block; }
.closed-toggle { display: flex; align-items: baseline; gap: var(--space-2); width: 100%; padding: var(--space-3) var(--space-4); background: none; border: 0; color: var(--ink); cursor: pointer; font: inherit; text-align: left; }
.closed-toggle .h3 { margin: 0; }
@media (min-width: 900px) { .alloc { grid-template-columns: minmax(240px, 300px) 1fr; gap: var(--space-8); } .stats { grid-template-columns: repeat(3, 1fr); } }
@media (max-width: 599px) {
  .legend { grid-template-columns: 1fr; grid-auto-rows: 37px; gap: 0; height: 197px; }
  .legend button { height: 37px; padding: 0; border-top: 1px solid var(--line); }
  .stats .sub { display: block; }
}
@media (max-width: 899px) {
  .pf-table thead, .pf-table td:not(:first-child) { display: none; }
  .pf-table td { padding: var(--space-3) var(--space-4); }
  .m-only { display: inline; }
  .m-right { display: block; margin-left: auto; text-align: right; font-size: 14px; }
  .pf-asset__name { max-width: 20ch; }
}
@media (max-width: 1199px) { .col-inc { display: none; } }

.cl-only { display: none; }
.cl-meta { font-size: 12px; line-height: 1.4; color: var(--ink-muted); margin-top: 2px; }
@media (max-width: 899px) { .pf-table.closed thead { display: table-header-group; } .pf-table.closed td:not(.col-m) { display: table-cell; } .pf-table.closed .col-m { display: none; } .pf-table.closed td:nth-child(2) { width: 100%; } .pf-table.closed td { padding-left: var(--space-3); padding-right: var(--space-3); vertical-align: top; } .pf-table.closed .is-num { white-space: nowrap; } .cl-only { display: block; } .pf-table.closed .cl-av { display: none; } .cl-who { min-width: 0; } .cl-name { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; white-space: normal; } }
.evo-card { margin-bottom: var(--space-4); }
</style>
