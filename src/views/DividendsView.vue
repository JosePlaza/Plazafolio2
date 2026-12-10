<script setup>
import { ref, computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { CalendarClock } from 'lucide-vue-next'
import { api } from '../lib/api'
import { eur, pct } from '../lib/format'
import IncomeChart from '../components/IncomeChart.vue'

const d = ref(null)
const error = ref(null)
const showAll = ref(false)
onMounted(async () => {
  try {
    const r = await api('data/dividends')
    if (!r.empty && !Array.isArray(r.months)) throw new Error('La respuesta del servidor no tiene el formato esperado')
    d.value = r
  } catch (e) { error.value = e }
})

const fday = (s) => new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
const fdate = (s) => new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
const daysTo = (s) => Math.round((Date.parse(s) - Date.parse(d.value.asOf)) / 864e5)
const chartTitle = computed(() => {
  const x = d.value
  if (!x) return ''
  const diff = x.net12m ? (x.forward12m / x.net12m - 1) * 100 : null
  const base = `Los próximos 12 meses cobrarás unos ${eur(x.forward12m, { decimals: 0 })} netos`
  if (diff == null) return base
  return Math.abs(diff) < 2 ? `${base}, lo mismo que en los últimos 12` : `${base}, un ${Math.abs(diff).toFixed(0)} % ${diff > 0 ? 'más' : 'menos'} que en los últimos 12`
})
const bestMonth = computed(() => d.value && [...d.value.months].filter((m) => m.forecast).sort((a, b) => b.expected - a.expected)[0])
const monthName = (m) => new Date(m + '-01').toLocaleDateString('es-ES', { month: 'long' })
const upcomingTotal = computed(() => d.value?.upcoming.reduce((a, p) => a + p.net, 0) ?? 0)
const maxShare = computed(() => d.value?.payers[0]?.share || 1)
const history = computed(() => (showAll.value ? d.value.history : d.value.history.slice(0, 12)))
const nextYear = computed(() => String(Number(d.value.asOf.slice(0, 4)) + 1))
</script>

<template>
  <section class="page dividends">
    <p class="pf-overline">¿Cuánto me paga la cartera?</p>
    <h1 class="h1 page-title">Dividendos</h1>

    <div v-if="error" class="pf-card empty">
      <h2 class="h2">{{ error.status === 401 ? 'Inicia sesión para ver tus dividendos' : 'No se pudieron cargar los datos' }}</h2>
      <p class="body muted">{{ error.status === 401 ? 'Conecta Google Drive en Ajustes.' : error.message }}</p>
      <RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Ir a Ajustes</RouterLink>
    </div>

    <div v-else-if="d && d.empty" class="pf-card empty"><h2 class="h2">Aún no hay datos</h2><RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Sincronizar en Ajustes</RouterLink></div>

    <template v-else-if="d">
      <!-- KPIs -->
      <div class="kpis">
        <div class="pf-card pf-stat"><p class="pf-overline">Cobrado 12 meses</p><p class="pf-stat__value">{{ eur(d.net12m) }}</p>
          <div class="pf-stat__meta">neto · {{ eur(d.gross12m, { decimals: 0 }) }} bruto<template v-if="d.growth != null"> · <span :class="d.growth >= 0 ? 't-gain' : 't-loss'">{{ pct(d.growth) }}</span></template></div></div>
        <div class="pf-card pf-stat"><p class="pf-overline">Previsión 12 meses</p><p class="pf-stat__value">{{ eur(d.forward12m) }}</p>
          <div class="pf-stat__meta">unos {{ eur(d.monthlyAvg) }} al mes · {{ d.payersCount }} pagadores</div></div>
        <div class="pf-card pf-stat"><p class="pf-overline">Rentabilidad por dividendo</p><p class="pf-stat__value">{{ pct(d.yieldOnValue, { sign: false }) }}</p>
          <div class="pf-stat__meta">neta sobre el valor actual · {{ pct(d.yieldOnCost, { sign: false }) }} sobre lo invertido</div></div>
        <div class="pf-card pf-stat"><p class="pf-overline">Retenido 12 meses</p><p class="pf-stat__value">{{ eur(d.tax12m) }}</p>
          <div class="pf-stat__meta">{{ pct(d.taxRate, { sign: false }) }} del bruto · intereses {{ eur(d.interest12m, { decimals: 0 }) }}</div></div>
      </div>

      <!-- Mes a mes -->
      <div class="pf-card chart">
        <h2 class="h3">{{ chartTitle }}</h2>
        <p class="body-sm muted">
          <span class="key key-a" /> Dividendos &nbsp; <span class="key key-b" /> Intereses &nbsp; <span class="key key-c" /> Previsto
          <template v-if="bestMonth"> · el mes más fuerte será {{ monthName(bestMonth.month) }} ({{ eur(bestMonth.expected, { decimals: 0 }) }})</template>
        </p>
        <IncomeChart :months="d.months" />
      </div>

      <div class="cols">
        <!-- Próximos cobros -->
        <div class="pf-card block">
          <div class="block-head"><h2 class="h3">Próximos cobros</h2><span class="body-sm muted">{{ eur(upcomingTotal) }} en 2 meses</span></div>
          <ul v-if="d.upcoming.length" class="rows">
            <li v-for="p in d.upcoming" :key="p.id + p.date">
              <span class="date pf-num">{{ fday(p.date) }}</span>
              <span class="who"><span class="name">{{ p.name }}</span><span class="pf-asset__ticker">{{ p.ticker }} · {{ daysTo(p.date) === 0 ? 'hoy' : `en ${daysTo(p.date)} días` }}</span></span>
              <span class="pf-num">{{ eur(p.net) }}</span>
            </li>
          </ul>
          <p v-else class="body-sm muted">No hay cobros previstos en los próximos dos meses.</p>
          <p class="body-sm muted note"><CalendarClock :size="14" :stroke-width="1.75" aria-hidden="true" /> Fechas e importes estimados con tu último cobro y los títulos que tienes hoy.</p>
        </div>

        <!-- Quién paga -->
        <div class="pf-card block">
          <div class="block-head"><h2 class="h3">Quién te paga</h2><span class="body-sm muted">últimos 12 meses</span></div>
          <ul class="rows payers">
            <li v-for="p in d.payers.slice(0, 10)" :key="p.id">
              <span class="who"><span class="name">{{ p.name }}</span><span class="pf-asset__ticker">{{ p.ticker }} · {{ p.count }} {{ p.count === 1 ? 'cobro' : 'cobros' }}{{ p.forward ? '' : ' · ya no la tienes' }}</span></span>
              <span class="pf-num">{{ eur(p.net) }}</span>
              <span class="bar"><span :style="{ width: `${(p.share / maxShare) * 100}%` }" :class="{ gone: !p.forward }" /></span>
              <span class="share pf-num muted">{{ (p.share * 100).toFixed(1).replace('.', ',') }} %</span>
            </li>
          </ul>
        </div>
      </div>

      <!-- Por año -->
      <div class="pf-card list-card">
        <div class="block-head pad"><h2 class="h3">Por año</h2></div>
        <table class="pf-table">
          <thead><tr><th>Año</th><th class="is-num">Bruto</th><th class="is-num">Retenido</th><th class="is-num">Neto</th><th class="is-num">Intereses</th></tr></thead>
          <tbody>
            <tr v-for="y in d.years" :key="y.year"><td class="pf-num">{{ y.year }}</td><td class="is-num">{{ eur(y.gross) }}</td><td class="is-num">{{ eur(y.tax) }}</td><td class="is-num">{{ eur(y.net) }}</td><td class="is-num">{{ eur(y.interest) }}</td></tr>
            <tr class="muted-row"><td class="pf-num">Próx. 12 meses</td><td class="is-num">—</td><td class="is-num">—</td><td class="is-num">{{ eur(d.forward12m) }}</td><td class="is-num">—</td></tr>
          </tbody>
        </table>
      </div>

      <!-- Historial -->
      <div class="pf-card list-card">
        <div class="block-head pad"><h2 class="h3">Historial de cobros</h2><span class="body-sm muted">{{ d.history.length }} cobros</span></div>
        <table class="pf-table hist">
          <thead><tr><th>Fecha</th><th>Activo</th><th class="is-num col-x">Bruto</th><th class="is-num col-x">Retenido</th><th class="is-num">Neto</th></tr></thead>
          <tbody>
            <tr v-for="p in history" :key="p.id + p.date + p.net">
              <td class="pf-num nowrap">{{ fdate(p.date) }}</td>
              <td><div class="pf-asset__name">{{ p.name }}</div><div class="pf-asset__ticker">{{ p.ticker }}</div></td>
              <td class="is-num col-x">{{ eur(p.gross) }}</td><td class="is-num col-x">{{ eur(p.tax) }}</td><td class="is-num">{{ eur(p.net) }}</td>
            </tr>
          </tbody>
        </table>
        <button v-if="d.history.length > 12" class="pf-btn pf-btn--ghost more" @click="showAll = !showAll">{{ showAll ? 'Ver menos' : `Ver los ${d.history.length} cobros` }}</button>
      </div>
    </template>

    <template v-else><div class="kpis"><div class="skeleton" /><div class="skeleton" /><div class="skeleton" /><div class="skeleton" /></div><div class="skeleton big" /></template>
  </section>
</template>

<style scoped>
.dividends { display: flex; flex-direction: column; gap: var(--space-4); }
.page-title { margin-bottom: var(--space-2); }
.kpis { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3); }
.kpis .pf-stat { min-width: 0; padding: var(--space-5); }
.kpis .pf-stat .pf-overline { margin: 0; }
.t-gain { color: var(--gain); } .t-loss { color: var(--loss); }
.chart, .block { display: flex; flex-direction: column; gap: var(--space-2); }
.chart .h3, .chart p, .block .h3, .block p { margin: 0; }
.key { display: inline-block; width: 10px; height: 10px; border-radius: 2px; vertical-align: -1px; margin-right: 4px; background: var(--chart-1); }
.key-b { background: var(--chart-4); }
.key-c { background: var(--accent-soft); border: 1px dashed var(--chart-1); }
.cols { display: grid; grid-template-columns: 1fr; gap: var(--space-4); }
.block-head { display: flex; justify-content: space-between; align-items: baseline; gap: var(--space-2); }
.block-head .h3 { margin: 0; }
.pad { padding: var(--space-3) var(--space-4) var(--space-2); }
.rows { list-style: none; margin: 0; padding: 0; }
.rows li { display: grid; grid-template-columns: 56px 1fr auto; align-items: center; gap: var(--space-3); padding: var(--space-3) 0; border-bottom: 1px solid var(--line); font-size: 14px; }
.rows li:last-child { border-bottom: 0; }
.date { color: var(--ink-muted); font-size: 13px; }
.who { display: flex; flex-direction: column; min-width: 0; }
.name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.payers li { grid-template-columns: 1fr auto; row-gap: var(--space-1); }
.bar { height: 6px; border-radius: var(--radius-full); background: var(--surface-sunken); }
.bar span { display: block; height: 100%; border-radius: inherit; background: var(--chart-1); }
.bar span.gone { background: var(--chart-6); }
.share { font-size: 12px; text-align: right; }
.note { display: flex; gap: var(--space-2); align-items: center; }
.list-card { padding: var(--space-2) 0; overflow: hidden; }
.muted-row td { color: var(--ink-muted); }
.nowrap { white-space: nowrap; }
.hist .pf-asset__name { max-width: 34ch; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.more { margin: var(--space-2) var(--space-4); }
.skeleton { background: var(--surface); border-radius: var(--radius-lg); min-height: 96px; animation: pulse 1.4s ease-in-out infinite; }
.big { min-height: 380px; }
@keyframes pulse { 50% { opacity: .55; } }
@media (min-width: 900px) { .kpis { grid-template-columns: repeat(4, 1fr); } .cols { grid-template-columns: 1fr 1fr; align-items: start; } }
@media (max-width: 599px) { .col-x { display: none; } .hist .pf-asset__name { max-width: 18ch; } .kpis .pf-stat { padding: var(--space-4); } }
</style>
