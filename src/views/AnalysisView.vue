<script setup>
import Num from '../components/Num.vue'
import { ref, computed } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ChartColumn, ChevronRight, Info } from 'lucide-vue-next'
import { api } from '../lib/api'
import { useView } from '../lib/useView'
import { eur, pct } from '../lib/format'
import CompareChart from '../components/CompareChart.vue'
import RiskReturnChart from '../components/RiskReturnChart.vue'
import LogoLoader from '../components/LogoLoader.vue'

const route = useRoute(), router = useRouter()
const { d, error, load } = useView('data/analysis', (r) => Array.isArray(r.series))
const TABS = [['rentabilidad', 'Rentabilidad'], ['riesgo', 'Riesgo'], ['diversificacion', 'Diversificación'], ['costes', 'Costes']]
const tab = computed(() => (TABS.some((t) => t[0] === route.query.ver) ? route.query.ver : 'rentabilidad'))
const setTab = (v) => router.replace({ query: { ...route.query, ver: v } })
const period = ref('todo')
const LIMIT_DEFAULT = 0.10
const bench = ref((() => { try { return localStorage.getItem('pf-bench') || 'msci' } catch { return 'msci' } })())
const setBench = (v) => { bench.value = v; try { localStorage.setItem('pf-bench', v) } catch {} }
const benchName = computed(() => (bench.value === 'sp' ? 'S&P 500' : 'MSCI World'))
const benchCol = computed(() => (bench.value === 'sp' ? 7 : 2))


const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const fmon = (s) => `${MES[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`
const fdate = (s) => s && new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
const w = (x) => `${(x * 100).toFixed(1).replace('.', ',')} %`
const pp = (x) => `${Math.abs(x).toFixed(1).replace('.', ',')} puntos`

// Rentabilidad del periodo, en base 100
const win = computed(() => {
  if (!d.value) return null
  const s = d.value.series
  const from = period.value === 'año' ? `${d.value.asOf.slice(0, 4)}-01-01` : period.value === '12m' ? new Date(Date.parse(d.value.asOf) - 365 * 864e5).toISOString().slice(0, 10) : s[0][0]
  const c = benchCol.value
  const sub = s.filter((p) => p[0] >= from && p[c] != null)
  const a = sub[0]
  const points = sub.map((p) => ({ date: p[0], mine: (p[1] / a[1]) * 100, bench: (p[c] / a[c]) * 100 }))
  const last = points.at(-1)
  return { from: a[0], points, mine: last.mine - 100, bench: last.bench - 100 }
})
const returnsTitle = computed(() => {
  const x = win.value; if (!x) return ''
  const diff = x.mine - x.bench
  const since = period.value === 'año' ? 'este año' : period.value === '12m' ? 'en los últimos 12 meses' : `desde ${fmon(x.from)}`
  if (Math.abs(diff) < 0.5) return `Vas a la par del ${benchName.value} ${since}`
  return `Vas ${pp(diff)} ${diff > 0 ? 'por delante' : 'por detrás'} del ${benchName.value} ${since}`
})
const ddPoints = computed(() => d.value?.series.filter((p) => p[6] != null).map((p) => ({ date: p[0], mine: p[5] * 100, bench: p[6] * 100 })))
const riskTitle = computed(() => {
  const m = d.value?.risk.maxDrawdown
  if (!m) return 'Tu cartera no ha tenido caídas desde máximos'
  return `Tu peor caída fue del ${pct(m.pct, { sign: false }).replace('−', '−')} y ${m.recovered ? `tardó ${m.days} días en recuperarse` : `sigue sin recuperarse (${m.days} días)`}`
})

// Diversificación
const LIMIT_ = computed(() => d.value?.positionMax ?? LIMIT_DEFAULT)
const over = computed(() => d.value?.diversification.top.filter((p) => p.weight > LIMIT_.value) ?? [])
const divTitle = computed(() => {
  const x = d.value?.diversification; if (!x) return ''
  if (over.value.length === 1) return `${over.value[0].name === 'Bitcoin' ? 'Bitcoin' : over.value[0].ticker} pesa un ${w(over.value[0].weight)}, por encima del ${Math.round(LIMIT_.value * 100)} %`
  if (over.value.length > 1) return `${over.value.length} posiciones pesan más del ${Math.round(LIMIT_.value * 100)} % cada una`
  return `Ninguna posición pasa del ${Math.round(LIMIT_.value * 100)} %; las 5 mayores suman el ${w(x.top5)}`
})
const maxTop = computed(() => Math.max(LIMIT_.value * 1.25, ...(d.value?.diversification.top.map((p) => p.weight) ?? [0])))
const blocks = computed(() => {
  const x = d.value?.diversification; if (!x) return []
  const first = (arr) => arr.find((g) => !/^Sin |Cripto|Global/.test(g.name)) ?? arr[0]
  const region = first(x.region), sector = first(x.sector), usd = x.currency.find((c) => c.name === 'USD'), cls = x.class[0]
  return [
    { key: 'region', lead: region.name, title: `El ${w(region.weight)} está en ${region.name}`, sub: 'Región MSCI', items: x.region },
    { key: 'sector', lead: sector.name, title: `${sector.name} es el sector con más peso (${w(sector.weight)})`, sub: 'Sector GICS', items: x.sector },
    { key: 'currency', lead: 'USD', title: usd ? `El ${w(usd.weight)} de tu dinero depende del dólar` : 'Exposición por divisa', sub: 'Divisa del negocio, según ISIN y región; todo cotiza en euros', items: x.currency },
    { key: 'class', lead: cls.name, title: `${cls.name} es el ${w(cls.weight)} de la cartera`, sub: 'Clase de activo (Excel)', items: x.class },
  ]
})
const unclassified = computed(() => d.value?.diversification.sector.find((g) => g.name === 'Sin sector'))

// Mapa rentabilidad / riesgo
const rrTitle = computed(() => {
  const r = d.value?.riskReturn; if (!r) return ''
  const ref = bench.value === 'sp' ? r.sp500 : r.msci
  if (!ref) return 'Rentabilidad frente a riesgo en el último año'
  const good = r.points.filter((p) => p.ret > ref.ret && p.vol < ref.vol)
  return good.length ? `${good.length} de tus ${r.points.length} posiciones rindieron más que el ${benchName.value} con menos riesgo` : `Ninguna posición batió al ${benchName.value} con menos riesgo en el último año`
})

// Costes
const costTotal = computed(() => (d.value ? d.value.costs.fees12m + d.value.costs.tax12m : 0))
</script>

<template>
  <section class="page analysis">
    <p class="pf-overline">¿Lo estoy haciendo bien?</p>
    <h1 class="h1 page-title">Análisis</h1>

    <div v-if="error" class="pf-card empty">
      <h2 class="h2">{{ error.status === 401 ? 'Inicia sesión para ver el análisis' : 'No se pudieron cargar los datos' }}</h2>
      <p class="body muted">{{ error.status === 401 ? 'Conecta Google Drive en Ajustes.' : error.message }}</p>
      <RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Ir a Ajustes</RouterLink>
    </div>

    <div v-else-if="d && d.empty" class="pf-card empty"><h2 class="h2">Aún no hay datos</h2><RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Sincronizar en Ajustes</RouterLink></div>

    <template v-else-if="d">
      <div class="toolbar">
        <div class="pf-seg" role="tablist" aria-label="Apartado">
          <button v-for="t in TABS" :key="t[0]" role="tab" :aria-pressed="tab === t[0]" :aria-selected="tab === t[0]" @click="setTab(t[0])">{{ t[1] }}</button>
        </div>
        <RouterLink to="/ranking" class="ranking-link body-sm"><ChartColumn :size="16" :stroke-width="1.75" /> Ranking <ChevronRight :size="16" :stroke-width="1.75" /></RouterLink>
      </div>

      <!-- Rentabilidad -->
      <template v-if="tab === 'rentabilidad'">
        <div class="kpis">
          <div class="pf-card pf-stat"><p class="pf-overline">Tu cartera</p><p class="pf-stat__value" :class="`t-${win.mine >= 0 ? 'gain' : 'loss'}`"><Num kind="pct" :value="win.mine" /></p><div class="pf-stat__meta">rentabilidad del periodo (TTWROR)</div></div>
          <div class="pf-card pf-stat"><p class="pf-overline">{{ benchName }}</p><p class="pf-stat__value"><Num kind="pct" :value="win.bench" /></p><div class="pf-stat__meta">{{ bench === 'sp' ? d.benchmarkSp : d.benchmark }}</div></div>
          <div class="pf-card pf-stat"><p class="pf-overline">Anualizada</p><p class="pf-stat__value">{{ d.returns.ttwrorAnnual == null ? '—' : pct(d.returns.ttwrorAnnual) }}</p><div class="pf-stat__meta">desde {{ fmon(d.start) }}, al año</div></div>
          <div class="pf-card pf-stat"><p class="pf-overline">TIR</p><p class="pf-stat__value"><Num kind="pct" :value="d.returns.irr" /></p><div class="pf-stat__meta">anual, teniendo en cuenta cuándo aportas</div></div>
        </div>
        <div class="pf-card chart">
          <div class="chart-head">
            <h2 class="h3">{{ returnsTitle }}</h2>
            <div class="pf-seg pf-seg--sm" role="group" aria-label="Comparar con">
              <button v-for="b in [['msci', 'MSCI World'], ['sp', 'S&P 500']]" :key="b[0]" :aria-pressed="bench === b[0]" :disabled="b[0] === 'sp' && !d.benchmarkSp" @click="setBench(b[0])">{{ b[1] }}</button>
            </div>
            <div class="pf-seg pf-seg--sm" role="group" aria-label="Periodo">
              <button v-for="p in [['todo', 'Todo'], ['12m', '12 meses'], ['año', 'Este año']]" :key="p[0]" :aria-pressed="period === p[0]" @click="period = p[0]">{{ p[1] }}</button>
            </div>
          </div>
          <p class="body-sm muted"><span class="key-grad" /> Tu cartera &nbsp; <span class="key key-g" /> {{ benchName }} · base 100 al inicio del periodo</p>
          <CompareChart :points="win.points" mode="returns" :bench-name="benchName" />
        </div>
        <div class="pf-card note-card">
          <p class="body">De los <b class="pf-num"><Num :value="d.returns.value" :decimals="0" /></b> que tienes en Trade Republic, <b class="pf-num"><Num :value="d.returns.contributed" :decimals="0" /></b> los has aportado tú y <b class="pf-num" :class="`t-${d.returns.gain >= 0 ? 'gain' : 'loss'}`"><Num :value="d.returns.gain" :decimals="0" sign /></b> los ha puesto el mercado.</p>
          <p class="body-sm muted"><Info :size="14" :stroke-width="1.75" aria-hidden="true" /> La TTWROR mide cómo lo han hecho tus inversiones sin el efecto de cuándo aportas; la TIR sí lo tiene en cuenta. Incluye el efectivo de la cuenta y deja fuera Bitcoin.</p>
        </div>
      </template>

      <!-- Riesgo -->
      <template v-else-if="tab === 'riesgo'">
        <div class="pf-card chart">
          <h2 class="h3">{{ riskTitle }}</h2>
          <p class="body-sm muted"><span class="key key-l" /> Tu cartera &nbsp; <span class="key key-g" /> MSCI World · distancia a su máximo anterior</p>
          <CompareChart :points="ddPoints" mode="drawdown" />
        </div>
        <div class="kpis kpis-3">
          <div class="pf-card pf-stat"><p class="pf-overline">Caída máxima</p><p class="pf-stat__value"><Num kind="pct" :value="d.risk.maxDrawdown?.pct ?? 0" /></p>
            <div class="pf-stat__meta"><template v-if="d.risk.maxDrawdown">del {{ fdate(d.risk.maxDrawdown.peak) }} al {{ fdate(d.risk.maxDrawdown.trough) }} · </template>MSCI World <Num kind="pct" :value="d.risk.benchMaxDrawdown" /></div></div>
          <div class="pf-card pf-stat"><p class="pf-overline">Volatilidad anual</p><p class="pf-stat__value"><Num kind="pct" :value="d.risk.volatility" :sign="false" /></p><div class="pf-stat__meta">MSCI World <Num kind="pct" :value="d.risk.benchVolatility" :sign="false" /></div></div>
          <div class="pf-card pf-stat"><p class="pf-overline">Distancia a máximos</p><p class="pf-stat__value"><Num kind="pct" :value="d.risk.fromPeak" /></p><div class="pf-stat__meta">MSCI World <Num kind="pct" :value="d.risk.benchFromPeak" /></div></div>
        </div>
        <p class="body-sm muted note"><Info :size="14" :stroke-width="1.75" aria-hidden="true" /> El efectivo de la cuenta cuenta como parte de la cartera, así que amortigua las caídas. Sin Bitcoin.</p>
        <div v-if="d.riskReturn?.points?.length" class="pf-card chart">
          <div class="chart-head">
            <h2 class="h3">{{ rrTitle }}</h2>
            <div class="pf-seg pf-seg--sm" role="group" aria-label="Índice de referencia">
              <button v-for="b in [['msci', 'MSCI World'], ['sp', 'S&P 500']]" :key="b[0]" :aria-pressed="bench === b[0]" @click="setBench(b[0])">{{ b[1] }}</button>
            </div>
          </div>
          <p class="body-sm muted">Cada burbuja es una posición (tamaño = peso). Las líneas discontinuas marcan el {{ benchName }}: arriba a la izquierda, lo que ha rendido más con menos sustos.</p>
          <RiskReturnChart :data="d.riskReturn" :bench="bench" />
          <p class="body-sm muted">Solo precio (sin dividendos) y posiciones con al menos un año de cotización.</p>
        </div>
      </template>

      <!-- Diversificación -->
      <template v-else-if="tab === 'diversificacion'">
        <div class="pf-card chart">
          <h2 class="h3">{{ divTitle }}</h2>
          <p class="body-sm muted">Las 10 mayores posiciones · la línea marca el peso máximo por posición de tus reglas ({{ Math.round(LIMIT_ * 100) }} %) · las 5 mayores suman el <Num kind="pct" :value="(d.diversification.top5) == null ? null : (d.diversification.top5) * 100" :decimals="1" :sign="false" /></p>
          <ul class="bars">
            <li v-for="p in d.diversification.top" :key="p.ticker">
              <span class="lbl"><b>{{ p.ticker }}</b> <span class="muted">{{ p.name }}</span></span>
              <span class="track"><span class="fill" :class="{ hot: p.weight > LIMIT_ }" :style="{ width: `${(p.weight / maxTop) * 100}%` }" /><i class="limit" :style="{ left: `${(LIMIT_ / maxTop) * 100}%` }" /></span>
              <span class="val pf-num">{{ w(p.weight) }}</span>
            </li>
          </ul>
        </div>
        <div class="grid2">
          <div v-for="b in blocks" :key="b.key" class="pf-card chart">
            <h2 class="h3">{{ b.title }}</h2>
            <p class="body-sm muted">{{ b.sub }}</p>
            <ul class="bars">
              <li v-for="g in b.items" :key="g.name">
                <span class="lbl">{{ g.name === 'Sin sector' || g.name === 'Sin región' ? 'Sin clasificar en PP' : g.name }}</span>
                <span class="track"><span class="fill" :class="{ lead: g.name === b.lead, dim: /^Sin /.test(g.name) }" :style="{ width: `${(g.weight / b.items[0].weight) * 100}%` }" /></span>
                <span class="val pf-num">{{ w(g.weight) }}</span>
              </li>
            </ul>
          </div>
        </div>
        <p v-if="unclassified" class="body-sm muted note"><Info :size="14" :stroke-width="1.75" aria-hidden="true" /> Un <Num kind="pct" :value="(unclassified.weight) == null ? null : (unclassified.weight) * 100" :decimals="1" :sign="false" /> de la cartera no tiene sector ni región en las taxonomías de Portfolio Performance. Asígnaselos en PP y aparecerán aquí.</p>
      </template>

      <!-- Costes -->
      <template v-else>
        <div class="pf-card chart">
          <h2 class="h3">Invertir te ha costado <Num :value="costTotal" /> en 12 meses, el <Num kind="pct" :value="(costTotal / d.returns.value) * 100" :sign="false" /> de lo que tienes</h2>
          <p class="body-sm muted">Comisiones de compra y venta más retenciones sobre dividendos</p>
          <div class="stack" role="img" :aria-label="`Comisiones ${eur(d.costs.fees12m)}, retenciones ${eur(d.costs.tax12m)}`">
            <span class="s-fee" :style="{ flex: d.costs.fees12m }" /><span class="s-tax" :style="{ flex: d.costs.tax12m }" />
          </div>
          <p class="body-sm"><span class="key key-a" /> Comisiones <Num :value="d.costs.fees12m" /> &nbsp; <span class="key key-o" /> Retenciones <Num :value="d.costs.tax12m" /></p>
        </div>
        <div class="kpis">
          <div class="pf-card pf-stat"><p class="pf-overline">Comisiones 12 meses</p><p class="pf-stat__value"><Num :value="d.costs.fees12m" /></p><div class="pf-stat__meta"><Num kind="pct" :value="d.costs.feesOnValue" :sign="false" /> del patrimonio · <Num :value="d.costs.feesAll" :decimals="0" /> desde el inicio</div></div>
          <div class="pf-card pf-stat"><p class="pf-overline">Se comen de tus dividendos</p><p class="pf-stat__value"><Num kind="pct" :value="d.costs.feesOnDividends" :sign="false" /></p><div class="pf-stat__meta">comisiones frente a <Num :value="d.costs.dividends12m" :decimals="0" /> netos cobrados</div></div>
          <div class="pf-card pf-stat"><p class="pf-overline">Retenciones 12 meses</p><p class="pf-stat__value"><Num :value="d.costs.tax12m" /></p><div class="pf-stat__meta"><Num :value="d.costs.taxAll" :decimals="0" /> desde el inicio</div></div>
          <div class="pf-card pf-stat"><p class="pf-overline">Operaciones sin comisión</p><p class="pf-stat__value">{{ d.costs.freeTrades }} <span class="of">de {{ d.costs.trades }}</span></p><div class="pf-stat__meta">con planes de inversión; {{ d.costs.paidTrades }} operaciones pagaron 1 €</div></div>
        </div>
        <p class="body-sm muted note"><Info :size="14" :stroke-width="1.75" aria-hidden="true" /> El TER de los ETF no está en tus datos de Portfolio Performance, así que no se incluye.</p>
      </template>
    </template>

    <LogoLoader v-else label="Calculando el análisis" />
  </section>
</template>

<style scoped>
.analysis { display: flex; flex-direction: column; gap: var(--space-4); }
.page-title { margin-bottom: var(--space-2); }
.toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); }
.toolbar .pf-seg { overflow-x: auto; max-width: 100%; }
.toolbar .pf-seg button { white-space: nowrap; flex: none; }
.ranking-link { display: inline-flex; align-items: center; gap: var(--space-1); color: var(--accent); text-decoration: none; font-weight: 500; }
.kpis { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3); }
.kpis .pf-stat { min-width: 0; padding: var(--space-5); }
.kpis .pf-stat .pf-overline { margin: 0; }
.of { font-size: 14px; color: var(--ink-muted); }
.t-gain { color: var(--gain); } .t-loss { color: var(--loss); }
.chart { display: flex; flex-direction: column; gap: var(--space-2); }
.chart .h3, .chart p { margin: 0; }
.chart-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--space-3); }
.pf-seg--sm button { height: 26px; font-size: 12px; white-space: nowrap; }
.chart-head > div { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.key { display: inline-block; width: 14px; height: 0; vertical-align: middle; margin-right: 4px; border-top: 2px solid var(--chart-1); }
.key-g { border-top-color: var(--ink-subtle); }
.key-l { border-top-color: var(--loss); }
.key-o { border-top-color: var(--chart-2); }
.note-card { display: flex; flex-direction: column; gap: var(--space-2); }
.note-card p { margin: 0; }
.note { display: flex; gap: var(--space-2); align-items: flex-start; margin: 0; }
.note svg, .note-card svg { flex: none; margin-top: 3px; }
.bars { list-style: none; margin: var(--space-2) 0 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-3); }
.bars li { display: grid; grid-template-columns: minmax(0, 1fr) 2fr 56px; align-items: center; gap: var(--space-3); font-size: 13px; }
.lbl { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.track { position: relative; height: 10px; border-radius: var(--radius-full); background: var(--surface-sunken); }
.fill { display: block; height: 100%; border-radius: inherit; background: var(--chart-6); }
.fill.lead, .fill.hot { background: var(--chart-1); }
.fill.hot { background: var(--chart-2); }
.fill.dim { opacity: .5; }
.limit { position: absolute; top: -4px; width: 2px; height: 18px; background: var(--ink); }
.val { text-align: right; }
.grid2 { display: grid; grid-template-columns: 1fr; gap: var(--space-4); }
.stack { display: flex; height: 14px; border-radius: var(--radius-full); overflow: hidden; gap: 2px; }
.s-fee { background: var(--chart-1); } .s-tax { background: var(--chart-2); }
.skeleton { background: var(--surface); border-radius: var(--radius-lg); min-height: 96px; animation: pulse 1.4s ease-in-out infinite; }
.big { min-height: 380px; }
@keyframes pulse { 50% { opacity: .55; } }
@media (min-width: 900px) { .kpis { grid-template-columns: repeat(4, 1fr); } .kpis-3 { grid-template-columns: repeat(3, 1fr); } .grid2 { grid-template-columns: 1fr 1fr; } .bars li { grid-template-columns: minmax(0, 1.2fr) 2fr 56px; } }
@media (max-width: 599px) { .kpis .pf-stat { padding: var(--space-4); } .bars li { grid-template-columns: minmax(0, 1fr) 1.3fr 52px; } }
</style>
