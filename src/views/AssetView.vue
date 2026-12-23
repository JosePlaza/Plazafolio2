<script setup>
import Num from '../components/Num.vue'
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { ChevronRight, ChevronDown, Check, Layers } from 'lucide-vue-next'
import { api } from '../lib/api'
import { eur, pct, tone, privateMode, byMonth } from '../lib/format'
import DateTile from '../components/DateTile.vue'
import { useView, clearViewCache } from '../lib/useView'
import AssetAvatar from '../components/AssetAvatar.vue'
import AssetChart from '../components/AssetChart.vue'
import LogoLoader from '../components/LogoLoader.vue'
import PriceTag from '../components/PriceTag.vue'

const route = useRoute()
const { d, error } = useView(`data/asset?key=${encodeURIComponent(route.params.key)}`, (r) => r.missing || Array.isArray(r.prices), { live: true })
const menu = ref(false)
const saving = ref(false)
const TYPE = { PURCHASE: 'Compra', SALE: 'Venta', DIVIDEND: 'Dividendo' }
const w = (x) => (x == null ? '—' : `${(x * 100).toFixed(1).replace('.', ',')} %`)
const num = (n, dec = 4) => (n == null ? '—' : n.toLocaleString('es-ES', { maximumFractionDigits: dec }))
const fdate = (s) => (s ? new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
const group = computed(() => d.value?.groups?.find((g) => g.id === d.value.groupId)?.name ?? 'Sin grupo')
const buys = computed(() => d.value?.trades?.filter((t) => t.type === 'PURCHASE').length ?? 0)
const vsAvg = computed(() => (d.value?.price && d.value?.avgCost ? (d.value.price / d.value.avgCost - 1) * 100 : null))
const RANGES = [['compra', 'Desde la compra'], ['1', '1A'], ['3', '3A'], ['5', '5A'], ['todo', 'Todo']]
const range = ref((() => { try { return localStorage.getItem('pf-asset-range') ?? '5' } catch { return '5' } })())
watch(range, (v) => { try { localStorage.setItem('pf-asset-range', v) } catch {} })
const yearsAgo = (n) => { const t = new Date(Date.parse(d.value?.asOf ?? new Date().toISOString().slice(0, 10))); t.setFullYear(t.getFullYear() - n); return t.toISOString().slice(0, 10) }
// Solo los periodos para los que hay cotizaciones (PP no siempre guarda años de histórico)
const ranges = computed(() => {
  const oldest = d.value?.prices?.[0]?.[0]
  return oldest ? RANGES.filter((r) => !/^\d+$/.test(r[0]) || oldest <= yearsAgo(+r[0])) : RANGES
})
const curRange = computed(() => (ranges.value.some((r) => r[0] === range.value) ? range.value : 'todo'))
const rangeFrom = computed(() => {
  if (!d.value) return null
  if (curRange.value === 'todo') return null
  if (curRange.value === 'compra') return d.value.firstBuy ? new Date(Date.parse(d.value.firstBuy) - 30 * 864e5).toISOString().slice(0, 10) : null
  return yearsAgo(+curRange.value)
})
const chartTitle = computed(() => {
  if (!d.value) return ''
  const n = `${buys.value} ${buys.value === 1 ? 'compra' : 'compras'}`
  if (vsAvg.value == null) return `Cotización y tus ${n}`
  return `Con ${n}, hoy cotiza un ${Math.abs(vsAvg.value).toFixed(1).replace('.', ',')} % ${vsAvg.value >= 0 ? 'por encima' : 'por debajo'} de tu precio medio`
})

async function assign(groupId) {
  menu.value = false
  if (groupId === d.value.groupId) return
  saving.value = true
  try {
    await api('groups', { method: 'POST', body: { key: d.value.key, groupId } })
    d.value.groupId = groupId
    clearViewCache() // Cartera debe pedir la versión nueva
  } catch (e) { alert(e.message) } finally { saving.value = false }
}
const close = (e) => { if (!e.target.closest?.('.group-menu')) menu.value = false }
onMounted(() => document.addEventListener('click', close))
onUnmounted(() => document.removeEventListener('click', close))
</script>

<template>
  <section class="page asset">
    <nav class="crumbs body-sm" aria-label="Migas de pan">
      <RouterLink to="/cartera">Cartera</RouterLink><ChevronRight :size="14" :stroke-width="1.75" aria-hidden="true" />
      <span aria-current="page">{{ d?.ticker ?? route.params.key }}</span>
    </nav>

    <div v-if="error" class="pf-card empty">
      <h2 class="h2">{{ error.status === 401 ? 'Inicia sesión para ver este activo' : 'No se pudo cargar el activo' }}</h2>
      <p class="body muted">{{ error.message }}</p>
      <RouterLink to="/cartera" class="pf-btn pf-btn--primary">Volver a Cartera</RouterLink>
    </div>

    <div v-else-if="d && (d.missing || d.empty)" class="pf-card empty">
      <h2 class="h2">Este activo ya no está en tu cartera</h2>
      <RouterLink to="/cartera" class="pf-btn pf-btn--primary">Volver a Cartera</RouterLink>
    </div>

    <template v-else-if="d">
      <header class="head">
        <AssetAvatar :logo="d.logo" :ticker="d.ticker" :dca="d.dca" :size="56" />
        <div class="title">
          <h1 class="h2">{{ d.name }}</h1>
          <p class="body-sm muted">{{ d.ticker }}{{ d.isin ? ' · ' + d.isin : '' }} · {{ d.class }}<template v-if="d.dca"> · <span class="t-gain">con plan de inversión este mes</span></template></p>
        </div>
        <div class="group-menu">
          <button class="pf-btn pf-btn--secondary pf-btn--sm" :aria-expanded="menu" aria-haspopup="listbox" :disabled="saving" @click.stop="menu = !menu">
            <Layers :size="16" :stroke-width="1.75" /> {{ group }} <ChevronDown :size="16" :stroke-width="1.75" />
          </button>
          <ul v-if="menu" class="menu" role="listbox" aria-label="Grupo">
            <li v-for="g in [...d.groups, { id: null, name: 'Sin grupo' }]" :key="g.id ?? 'none'" role="option" :aria-selected="d.groupId === g.id" @click="assign(g.id)">
              <span>{{ g.name }}</span><Check v-if="d.groupId === g.id" :size="16" :stroke-width="2" />
            </li>
          </ul>
        </div>
      </header>

      <div class="hero">
        <p class="value pf-num"><Num :value="d.value" /></p>
        <p class="body-sm muted">
          <span class="pf-delta" :class="`pf-delta--${tone(d.change)}`">{{ d.change == null ? 's/d' : pct(d.change) }}</span>
          hoy · <Num kind="pct" :value="(d.weight) == null ? null : (d.weight) * 100" :decimals="1" :sign="false" /> de la cartera · plusvalía <span :class="`t-${tone(d.unrealized)}`"><Num :value="d.unrealized" sign /> (<Num kind="pct" :value="d.unrealizedPct" />)</span>
        </p>
      </div>

      <div class="pf-card">
        <dl class="facts">
          <div><dt>Títulos</dt><dd class="pf-num">{{ privateMode ? '•••' : num(d.shares) }}</dd></div>
          <div><dt>Precio medio</dt><dd class="pf-num"><Num :value="d.avgCost" :hide="false" /></dd></div>
          <div><dt>Precio actual</dt><dd class="pf-num"><Num :value="d.price" :hide="false" /></dd></div>
          <div><dt>Coste</dt><dd class="pf-num"><Num :value="d.cost" /></dd></div>
          <div><dt>Dividendos cobrados</dt><dd class="pf-num"><Num :value="d.totals.dividends" /></dd></div>
          <div><dt>Dividendo anual (bruto)</dt><dd class="pf-num"><Num :value="d.fwdGross || null" /></dd></div>
          <div><dt>Yield · YoC</dt><dd class="pf-num">{{ d.fwdGross ? `${pct(d.yieldFwd, { sign: false })} · ${pct(d.yocFwd, { sign: false })}` : '—' }}</dd></div>
          <div><dt>Comisiones</dt><dd class="pf-num"><Num :value="d.totals.fees" /></dd></div>
          <div><dt>Sector</dt><dd>{{ d.sector }}</dd></div>
          <div><dt>Región</dt><dd>{{ d.region }}</dd></div>
          <div><dt>Primera compra</dt><dd>{{ fdate(d.firstBuy) }}</dd></div>
          <div><dt>Cotización</dt><dd><PriceTag plain :id="d.id" :date="d.priceDate" :live="d.live" :at="d.cachedAt" /></dd></div>
        </dl>
      </div>

      <div v-if="d.prices.length > 1" class="pf-card chart">
        <h2 class="h3">{{ chartTitle }}</h2>
        <p class="body-sm muted"><span class="key key-a" /> Cotización &nbsp; <span class="key key-avg" /> Tu precio medio &nbsp; <i class="dotk g" /> Compras (tamaño = importe) &nbsp; <i class="dotk l" /> Ventas</p>
        <div class="pf-seg range" role="group" aria-label="Periodo">
          <button v-for="r in ranges" :key="r[0]" :aria-pressed="curRange === r[0]" @click="range = r[0]">{{ r[1] }}</button>
        </div>
        <AssetChart :prices="d.prices" :avg="d.avg" :trades="d.trades" :from="rangeFrom" />
        <p v-if="d.yahooUntil" class="body-sm muted src-note">Hasta el {{ fdate(d.yahooUntil) }}, cotizaciones semanales de Yahoo Finance pasadas a la divisa del valor; desde entonces, las de Portfolio Performance.</p>
      </div>

      <div class="pf-card list-card">
        <div class="pad"><h2 class="h3">Movimientos</h2>
          <p class="body-sm muted">{{ d.totals.count }} movimientos · comprado <Num :value="d.totals.bought" /><template v-if="d.totals.sold"> · vendido <Num :value="d.totals.sold" /></template> · dividendos <Num :value="d.totals.dividends" /> netos (<Num :value="d.totals.withheld" /> retenidos)</p></div>
        <table class="pf-table">
          <thead><tr><th>Fecha</th><th>Tipo</th><th class="is-num col-x">Títulos</th><th class="is-num col-x">Precio</th><th class="is-num">Importe</th><th class="is-num col-x">Comisión / retención</th></tr></thead>
          <tbody><template v-for="g in byMonth(d.movements)" :key="g.key">
            <tr class="pf-month-row"><td colspan="6"><span class="pf-month">{{ g.month }} <span>{{ g.year }}</span></span></td></tr>
            <tr v-for="(m, i) in g.items" :key="g.key + i">
            <td class="date-cell"><DateTile :date="m.date" /></td>
            <td><span class="tag" :class="`tg-${m.type}`">{{ TYPE[m.type] ?? m.type }}</span></td>
            <td class="is-num col-x">{{ num(m.shares) }}</td>
            <td class="is-num col-x">{{ m.price ? eur(m.price, { hide: false }) : '—' }}</td>
            <td class="is-num" :class="m.type === 'PURCHASE' ? '' : 't-gain'">{{ eur(m.type === 'PURCHASE' ? -m.amount : m.amount, { sign: true }) }}</td>
            <td class="is-num col-x muted">{{ m.fees ? eur(m.fees) : m.taxes ? eur(m.taxes) : '—' }}</td>
          </tr>
          </template></tbody>
        </table>
      </div>
    </template>

    <LogoLoader v-else label="Cargando el activo" />
  </section>
</template>

<style scoped>
.asset { display: flex; flex-direction: column; gap: var(--space-4); }
.crumbs { display: flex; align-items: center; gap: var(--space-1); color: var(--ink-subtle); }
.crumbs a { color: var(--accent); text-decoration: none; }
.crumbs [aria-current] { color: var(--ink); }
.head { display: flex; align-items: center; gap: var(--space-4); flex-wrap: wrap; }
.title { flex: 1; min-width: 200px; }
.title .h2, .title p { margin: 0; }
.group-menu { position: relative; }
.menu { position: absolute; right: 0; top: calc(100% + 6px); z-index: 30; min-width: 220px; list-style: none; margin: 0; padding: var(--space-1); background: var(--surface-raised); border: 1px solid var(--line); border-radius: var(--radius-md); box-shadow: var(--shadow-3); }
.menu li { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); padding: var(--space-2) var(--space-3); border-radius: var(--radius-sm); cursor: pointer; font-size: 14px; }
.menu li:hover { background: var(--surface); }
.menu li[aria-selected="true"] { color: var(--accent); }
.hero p { margin: 0; }
.value { font-size: 36px; line-height: 44px; font-weight: 500; letter-spacing: -.02em; }
.facts { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--space-4) var(--space-5); margin: 0; }
.facts dt { font-size: 12px; line-height: 16px; color: var(--ink-subtle); }
.facts dd { margin: 0; font-size: 15px; }
.chart { display: flex; flex-direction: column; gap: var(--space-2); }
.chart .h3, .chart p { margin: 0; }
.key { display: inline-block; width: 14px; height: 0; vertical-align: middle; margin-right: 4px; border-top: 2px solid var(--chart-1); }
.key-avg { border-top: 2px dashed var(--chart-yellow); }
.src-note { margin: var(--space-2) 0 0; }
.range { margin: var(--space-2) 0 var(--space-1); width: fit-content; max-width: 100%; overflow-x: auto; }
.dotk { display: inline-block; width: 9px; height: 9px; border-radius: 50%; vertical-align: 0; margin-right: 4px; }
.dotk.g { background: var(--gain); } .dotk.l { background: var(--loss); transform: rotate(45deg); border-radius: 1px; }
.t-gain { color: var(--gain); } .t-loss { color: var(--loss); }
.list-card { padding: var(--space-2) 0; overflow: hidden; }
.pad { padding: var(--space-3) var(--space-4) var(--space-2); }
.pad .h3, .pad p { margin: 0 0 var(--space-1); }
.tag { font-weight: 500; font-size: 13px; }
.tg-PURCHASE { color: var(--chart-1); } .tg-SALE { color: var(--chart-2); } .tg-DIVIDEND { color: var(--gain); }
.nowrap { white-space: nowrap; }
@media (min-width: 700px) { .facts { grid-template-columns: repeat(4, 1fr); } }
@media (max-width: 699px) { .menu { left: 0; right: auto; max-width: calc(100vw - 32px); } .col-x { display: none; } .value { font-size: 30px; line-height: 38px; } }
</style>
