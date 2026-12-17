<script setup>
import Num from '../components/Num.vue'
import LogoLoader from '../components/LogoLoader.vue'
import { ref, computed } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { Search, Info, CircleCheck, TriangleAlert, RefreshCw } from 'lucide-vue-next'
import { eur, pct, byMonth, MONTHS as MONTHS_FULL } from '../lib/format'
import DateTile from '../components/DateTile.vue'
import { useView } from '../lib/useView'
import CashFlowChart from '../components/CashFlowChart.vue'

const { d, error } = useView('data/movements', (r) => Array.isArray(r.ops))
const route = useRoute(), router = useRouter()
const TABS = [['operaciones', 'Operaciones'], ['flujo', 'Flujo mensual'], ['ventas', 'Ventas y fiscalidad']]
const tab = computed(() => (TABS.some((t) => t[0] === route.query.ver) ? route.query.ver : 'operaciones'))
const setTab = (v) => router.replace({ query: { ...route.query, ver: v } })

const TYPE = { PURCHASE: 'Compra', SALE: 'Venta', DIVIDEND: 'Dividendo', INTEREST: 'Interés', DEPOSIT: 'Ingreso', REMOVAL: 'Retirada', FEE: 'Comisión', TAX: 'Impuesto', TAX_REFUND: 'Devolución', FEE_REFUND: 'Devolución', INTEREST_CHARGE: 'Interés pagado', INBOUND_DELIVERY: 'Entrada', OUTBOUND_DELIVERY: 'Salida' }
const FILTERS = [['todo', 'Todo', null], ['compras', 'Compras', ['PURCHASE']], ['ventas', 'Ventas', ['SALE']], ['rentas', 'Dividendos e intereses', ['DIVIDEND', 'INTEREST']], ['cuenta', 'Ingresos y retiradas', ['DEPOSIT', 'REMOVAL']]]
const filter = ref('todo')
const q = ref('')
const limit = ref(60)
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const monthLabel = (m) => `${MES[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`
const fdate = (s) => s && new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
const fwhen = (s) => s && new Date(s).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const n = (v, dec = 4) => (v == null ? '' : v.toLocaleString('es-ES', { maximumFractionDigits: dec }))
const norm = (s) => (s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

const filtered = computed(() => {
  if (!d.value) return []
  const types = FILTERS.find((f) => f[0] === filter.value)[2]
  const s = norm(q.value)
  return d.value.ops.filter((o) => (!types || types.includes(o.t)) && (!s || norm(`${o.n} ${o.k} ${TYPE[o.t]}`).includes(s)))
})
const groups = computed(() => {
  const out = []
  for (const o of filtered.value.slice(0, limit.value)) {
    const m = o.d.slice(0, 7)
    if (out.at(-1)?.month !== m) out.push({ month: m, items: [] })
    out.at(-1).items.push(o)
  }
  return out
})
const filteredTotal = computed(() => filtered.value.reduce((a, o) => a + (o.a ?? 0), 0))

// Flujo
const flowTitle = computed(() => {
  const x = d.value; if (!x) return ''
  const diff = x.avgNet12 - x.planMonthly
  return `En los últimos 12 meses aportaste de media ${eur(x.avgNet12, { decimals: 0 })} netos al mes; el plan prevé ${eur(x.planMonthly, { decimals: 0, hide: false })}`
})
const monthsDesc = computed(() => [...(d.value?.months ?? [])].reverse())

// Ventas y fiscalidad
const year = ref(null)
const years = computed(() => d.value?.tax.map((t) => t.year) ?? [])
const selYear = computed(() => year.value ?? years.value[0])
const taxRow = computed(() => d.value?.tax.find((t) => t.year === selYear.value))
const yearSales = computed(() => d.value?.sales.filter((s) => s.date.startsWith(selYear.value)) ?? [])
const salesTitle = computed(() => {
  const t = taxRow.value; if (!t) return ''
  if (!t.sales) return `En ${t.year} no vendiste nada`
  return `En ${t.year} vendiste ${t.sales} ${t.sales === 1 ? 'posición' : 'posiciones'} con un resultado de ${eur(t.net, { sign: true })}`
})
const syncOk = computed(() => d.value?.sync?.status !== 'error' && d.value?.sync?.sources?.every((s) => s.status !== 'error'))
const SRC = { portfolio_performance: 'Portfolio Performance', excel: 'Excel' }
const TRIG = { cron: 'automática', open: 'al abrir la app', manual: 'manual' }
</script>

<template>
  <section class="page movements">
    <p class="pf-overline">¿Qué he hecho con mi dinero?</p>
    <h1 class="h1 page-title">Movimientos</h1>

    <div v-if="error" class="pf-card empty">
      <h2 class="h2">{{ error.status === 401 ? 'Inicia sesión para ver tus movimientos' : 'No se pudieron cargar los datos' }}</h2>
      <p class="body muted">{{ error.status === 401 ? 'Conecta Google Drive en Ajustes.' : error.message }}</p>
      <RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Ir a Ajustes</RouterLink>
    </div>

    <div v-else-if="d && d.empty" class="pf-card empty"><h2 class="h2">Aún no hay datos</h2><RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Sincronizar en Ajustes</RouterLink></div>

    <template v-else-if="d">
      <div class="toolbar">
        <div class="pf-seg" role="tablist" aria-label="Apartado">
          <button v-for="t in TABS" :key="t[0]" role="tab" :aria-pressed="tab === t[0]" :aria-selected="tab === t[0]" @click="setTab(t[0])">{{ t[1] }}</button>
        </div>
        <span class="body-sm muted">{{ d.count }} movimientos desde {{ fdate(d.since) }}</span>
      </div>

      <!-- Operaciones -->
      <template v-if="tab === 'operaciones'">
        <div class="filters">
          <div class="chips" role="radiogroup" aria-label="Tipo">
            <button v-for="f in FILTERS" :key="f[0]" class="chip" role="radio" :aria-checked="filter === f[0]" @click="filter = f[0]; limit = 60">{{ f[1] }}</button>
          </div>
          <label class="search"><Search :size="16" :stroke-width="1.75" aria-hidden="true" /><input v-model="q" type="search" placeholder="Buscar activo" aria-label="Buscar activo" @input="limit = 60" /></label>
        </div>
        <p class="body-sm muted count"><Num kind="num" :value="filtered.length" :decimals="0" /> movimientos · saldo <Num :value="filteredTotal" sign /> en efectivo</p>
        <div class="pf-card list-card">
          <template v-for="g in groups" :key="g.month">
            <div class="month"><span class="pf-month">{{ MONTHS_FULL[+g.month.slice(5, 7) - 1] }} <span>{{ g.month.slice(0, 4) }}</span></span></div>
            <div v-for="(o, i) in g.items" :key="g.month + i" class="op">
              <DateTile :date="o.d" />
              <span class="who">
                <span class="name">{{ o.n ?? (o.t === 'DEPOSIT' ? 'Ingreso en la cuenta' : o.t === 'REMOVAL' ? 'Retirada de la cuenta' : o.t === 'INTEREST' ? 'Intereses de la cuenta' : TYPE[o.t]) }}</span>
                <span class="pf-asset__ticker"><span class="tag" :class="`tg-${o.t}`">{{ TYPE[o.t] ?? o.t }}</span><template v-if="o.k"> · {{ o.k }}</template><template v-if="o.sh && (o.t === 'PURCHASE' || o.t === 'SALE')"> · <span class="nowrap">{{ n(o.sh) }} títulos</span></template><template v-if="o.f"> · <span class="nowrap">comisión {{ eur(o.f) }}</span></template><template v-if="o.x"> · <span class="nowrap">retención {{ eur(o.x) }}</span></template></span>
              </span>
              <span class="amt pf-num" :class="o.a > 0 ? 't-gain' : ''">{{ eur(o.a, { sign: true }) }}</span>
            </div>
          </template>
          <p v-if="!filtered.length" class="body muted empty-list">No hay movimientos con ese filtro.</p>
          <button v-if="filtered.length > limit" class="pf-btn pf-btn--ghost more" @click="limit += 120">Ver más ({{ filtered.length - limit }})</button>
        </div>
      </template>

      <!-- Flujo mensual -->
      <template v-else-if="tab === 'flujo'">
        <div class="pf-card chart">
          <h2 class="h3">{{ flowTitle }}</h2>
          <p class="body-sm muted"><span class="key key-a" /> Ingresos − retiradas de la cuenta &nbsp; <span class="key key-p" /> Disponible según tu Excel (DCA)</p>
          <CashFlowChart :months="d.months" />
        </div>
        <div class="pf-card list-card scroll">
          <table class="pf-table flow">
            <thead><tr><th>Mes</th><th class="is-num col-m">Ingresos</th><th class="is-num col-m">Retiradas</th><th class="is-num">Neto</th><th class="is-num col-x">Comprado</th><th class="is-num col-x">Vendido</th><th class="is-num col-x">Rentas</th><th class="is-num">Efectivo</th></tr></thead>
            <tbody><tr v-for="m in monthsDesc" :key="m.month">
              <td class="nowrap">{{ monthLabel(m.month) }}<div class="m-only m-meta pf-num">+{{ eur(m.deposits, { decimals: 0 }) }} · −{{ eur(m.removals, { decimals: 0 }) }}</div></td>
              <td class="is-num col-m">{{ eur(m.deposits, { decimals: 0 }) }}</td><td class="is-num col-m">{{ eur(m.removals, { decimals: 0 }) }}</td>
              <td class="is-num" :class="m.net >= 0 ? '' : 't-loss'">{{ eur(m.net, { decimals: 0, sign: true }) }}</td>
              <td class="is-num col-x">{{ eur(m.bought, { decimals: 0 }) }}</td><td class="is-num col-x">{{ eur(m.sold, { decimals: 0 }) }}</td>
              <td class="is-num col-x">{{ eur(m.income) }}</td><td class="is-num">{{ eur(m.cash, { decimals: 0 }) }}</td>
            </tr></tbody>
          </table>
        </div>
        <p class="body-sm muted note"><Info :size="14" :stroke-width="1.75" aria-hidden="true" /> La cuenta de Trade Republic mezcla inversión y gasto del día a día, así que el neto es una aproximación de lo que aportas.</p>
      </template>

      <!-- Ventas y fiscalidad -->
      <template v-else>
        <div class="toolbar">
          <div class="pf-seg" role="group" aria-label="Año">
            <button v-for="y in years" :key="y" :aria-pressed="selYear === y" @click="year = y">{{ y }}</button>
          </div>
        </div>
        <div v-if="taxRow" class="kpis">
          <div class="pf-card pf-stat"><p class="pf-overline">Ganancias y pérdidas</p><p class="pf-stat__value" :class="taxRow.net >= 0 ? 't-gain' : 't-loss'"><Num :value="taxRow.net" sign /></p><div class="pf-stat__meta"><Num :value="taxRow.gains" sign /> · <Num :value="taxRow.losses" sign /><template v-if="taxRow.deferred"> · <Num :value="taxRow.deferred" /> diferidas</template></div></div>
          <div class="pf-card pf-stat"><p class="pf-overline">Dividendos brutos</p><p class="pf-stat__value"><Num :value="taxRow.dividendsGross" /></p><div class="pf-stat__meta">rendimientos del capital mobiliario</div></div>
          <div class="pf-card pf-stat"><p class="pf-overline">Retenido</p><p class="pf-stat__value"><Num :value="taxRow.withheld" /></p><div class="pf-stat__meta">{{ taxRow.dividendsGross ? pct((taxRow.withheld / taxRow.dividendsGross) * 100, { sign: false }) : '—' }} de los dividendos, según PP</div></div>
          <div class="pf-card pf-stat"><p class="pf-overline">Intereses</p><p class="pf-stat__value"><Num :value="taxRow.interest" /></p><div class="pf-stat__meta">de la cuenta</div></div>
        </div>
        <div class="pf-card list-card">
          <div class="pad"><h2 class="h3">{{ salesTitle }}</h2><p class="body-sm muted">Coste calculado por FIFO (primero en entrar, primero en salir), el método de Hacienda, con comisiones incluidas</p></div>
          <table v-if="yearSales.length" class="pf-table sales">
            <thead><tr><th>Fecha</th><th>Activo</th><th class="is-num col-x">Títulos</th><th class="is-num col-m">Venta</th><th class="is-num col-x">Coste</th><th class="is-num">Resultado</th></tr></thead>
            <tbody><template v-for="g in byMonth(yearSales)" :key="g.key">
              <tr class="pf-month-row"><td colspan="6"><span class="pf-month">{{ g.month }} <span>{{ g.year }}</span></span></td></tr>
              <tr v-for="s in g.items" :key="s.date + s.name">
                <td class="date-cell"><DateTile :date="s.date" /></td>
                <td><div class="pf-asset__name">{{ s.name }}</div><div class="pf-asset__ticker">{{ s.ticker }} · <span class="nowrap">{{ s.days }} días</span><span class="m-inline"> · <span class="nowrap">venta {{ eur(s.proceeds) }}</span></span><template v-if="s.deferred"> · <span class="t-warn">pérdida diferida (regla de los 2 meses)</span></template></div></td>
                <td class="is-num col-x">{{ n(s.shares, 2) }}</td><td class="is-num col-m">{{ eur(s.proceeds) }}</td><td class="is-num col-x">{{ eur(s.cost) }}</td>
                <td class="is-num" :class="s.gain >= 0 ? 't-gain' : 't-loss'">{{ eur(s.gain, { sign: true }) }}</td>
              </tr>
            </template></tbody>
          </table>
        </div>
        <p class="body-sm muted note"><Info :size="14" :stroke-width="1.75" aria-hidden="true" /> Es una estimación para preparar la declaración, no un cálculo oficial. Compruébalo con el informe fiscal de Trade Republic.</p>
      </template>

      <!-- Sincronización -->
      <div v-if="d.sync" class="pf-card sync">
        <component :is="syncOk ? CircleCheck : TriangleAlert" :size="18" :stroke-width="1.75" :class="syncOk ? 't-gain' : 't-warn'" aria-hidden="true" />
        <div class="sync-text">
          <p class="body-sm"><b>Última sincronización:</b> {{ fwhen(d.sync.at) }} · {{ TRIG[d.sync.trigger] ?? d.sync.trigger }}<template v-if="d.sync.note"> · {{ d.sync.note }}</template></p>
          <p v-for="s in d.sync.sources" :key="s.kind" class="body-sm muted">{{ SRC[s.kind] }}: {{ s.file_name ?? 'sin archivo' }}<template v-if="s.modified_time"> · modificado {{ fwhen(s.modified_time) }}</template><template v-if="s.status === 'error'"> · <span class="t-loss">{{ s.error }}</span></template></p>
          <p class="body-sm muted">Plazafolio solo lee: los movimientos se cambian en Portfolio Performance o en el Excel.</p>
        </div>
        <RouterLink to="/ajustes" class="pf-btn pf-btn--ghost pf-btn--sm"><RefreshCw :size="16" :stroke-width="1.75" /> Ajustes</RouterLink>
      </div>
    </template>

    <LogoLoader v-else label="Cargando tus movimientos" />
  </section>
</template>

<style scoped>
.movements { display: flex; flex-direction: column; gap: var(--space-4); }
.page-title { margin-bottom: var(--space-2); }
.toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); }
.toolbar .pf-seg { overflow-x: auto; max-width: 100%; }
.toolbar .pf-seg button { white-space: nowrap; flex: none; }
.filters { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: center; justify-content: space-between; }
.chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.chip { font: inherit; font-size: 13px; height: 32px; padding: 0 var(--space-3); border-radius: var(--radius-full); border: 1px solid var(--line-strong); background: transparent; color: var(--ink); cursor: pointer; }
.chip[aria-checked="true"] { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.chip:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.search { display: flex; align-items: center; gap: var(--space-2); height: 36px; padding: 0 var(--space-3); border-radius: var(--radius-md); border: 1px solid var(--line-strong); background: var(--surface); color: var(--ink-muted); min-width: 220px; }
.search input { border: 0; background: transparent; color: var(--ink); font: inherit; font-size: 14px; outline: none; width: 100%; }
.count { margin: 0; }
.list-card { padding: var(--space-2) 0; overflow: hidden; }
.m-only, .m-inline { display: none; }
.m-meta { font-size: 12px; line-height: 1.4; color: var(--ink-muted); margin-top: 2px; }
@media (max-width: 599px) { .flow th, .flow td, .sales th, .sales td { padding-left: var(--space-3); padding-right: var(--space-3); } .flow .col-m { display: none; } .flow .m-only { display: block; } .flow { width: 100%; } .flow td { vertical-align: top; } .flow .is-num { white-space: nowrap; } .sales .col-m { display: none; } .sales .m-only { display: block; } .sales .m-inline { display: inline; } .sales { width: 100%; } .sales td { vertical-align: top; } .sales td:nth-child(2) { width: 100%; } .flow td:first-child { width: 100%; } .sales .is-num { white-space: nowrap; } }
.scroll { overflow-x: auto; }
.month { padding: var(--space-5) var(--space-4) var(--space-3); margin: 0; }
.op { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; gap: var(--space-3); align-items: start; padding: var(--space-4); border-top: 1px solid var(--line); }
.op .amt { padding-top: 2px; }
.who { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.name { font-size: 15px; line-height: 20px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.who .pf-asset__ticker { line-height: 18px; }
.tag { font-weight: 500; }
.tg-PURCHASE { color: var(--chart-1); } .tg-SALE { color: var(--chart-2); } .tg-DIVIDEND, .tg-INTEREST { color: var(--gain); } .tg-REMOVAL { color: var(--loss); }
.amt { text-align: right; white-space: nowrap; }
.t-gain { color: var(--gain); } .t-loss { color: var(--loss); } .t-warn { color: var(--chart-2); }
.more { margin: var(--space-2) var(--space-4); }
.empty-list { padding: var(--space-4); margin: 0; }
.chart { display: flex; flex-direction: column; gap: var(--space-2); }
.chart .h3, .chart p { margin: 0; }
.key { display: inline-block; width: 10px; height: 10px; border-radius: 2px; vertical-align: -1px; margin-right: 4px; background: var(--chart-1); }
.key-p { height: 0; width: 14px; border-radius: 0; background: none; border-top: 2px dashed var(--ink-subtle); vertical-align: middle; }
.nowrap { white-space: nowrap; }
.kpis { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3); }
.kpis .pf-stat { min-width: 0; padding: var(--space-5); }
.kpis .pf-stat .pf-overline { margin: 0; }
.pad { padding: var(--space-3) var(--space-4) var(--space-2); }
.pad .h3, .pad p { margin: 0 0 var(--space-1); }
.note { display: flex; gap: var(--space-2); align-items: flex-start; margin: 0; }
.note svg { flex: none; margin-top: 3px; }
.sync { display: flex; gap: var(--space-3); align-items: flex-start; }
.sync svg { flex: none; margin-top: 2px; }
.sync-text { flex: 1; min-width: 0; }
.sync-text p { margin: 0 0 2px; }
.skeleton { background: var(--surface); border-radius: var(--radius-lg); min-height: 96px; animation: pulse 1.4s ease-in-out infinite; }
.big { min-height: 480px; }
@keyframes pulse { 50% { opacity: .55; } }
@media (min-width: 900px) { .kpis { grid-template-columns: repeat(4, 1fr); } }
@media (max-width: 699px) { .col-x { display: none; } .search { min-width: 0; flex: 1; } .kpis .pf-stat { padding: var(--space-4); } .sync { flex-wrap: wrap; } }
</style>
