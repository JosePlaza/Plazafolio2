<script setup>
import { ref, computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { Eye, EyeOff, TrendingUp, TrendingDown } from 'lucide-vue-next'
import { api } from '../lib/api'
import { eur, pct, tone, privateMode, togglePrivate } from '../lib/format'
import HeatMap from '../components/HeatMap.vue'
import EvolutionChart from '../components/EvolutionChart.vue'

const d = ref(null)
const error = ref(null)
onMounted(async () => {
  try {
    const r = await api('data/summary')
    if (!r.empty && (r.total == null || !r.goal)) throw new Error('La respuesta del servidor no tiene el formato esperado')
    d.value = r
  } catch (e) { error.value = e }
})

const intPart = (n) => eur(Math.trunc(n), { decimals: 0 }).replace(' €', '')
const cents = (n) => (privateMode.value ? '' : ',' + Math.abs(n).toFixed(2).split('.')[1] + ' €')
const goalPct = computed(() => (d.value ? Math.min(d.value.total / d.value.goal.amount, 1) : 0))
const income12 = computed(() => (d.value ? d.value.dividends12m + d.value.interest12m : 0))
const marketGain = computed(() => (d.value ? d.value.total - d.value.bitcoin - d.value.contributed : 0))
const down = computed(() => d.value?.positions.filter((p) => p.change != null && p.change < 0).length ?? 0)
const quoted = computed(() => d.value?.positions.filter((p) => p.change != null).length ?? 0)
const heatTitle = computed(() => !d.value ? '' : down.value > quoted.value / 2 ? 'La mayoría de la cartera bajó en la última sesión' : down.value < quoted.value / 2 ? 'La mayoría de la cartera subió en la última sesión' : 'Sesión mixta: tantas subidas como bajadas')
const fdate = (s) => s && new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
</script>

<template>
  <section class="page summary">
    <template v-if="error">
      <p class="pf-overline">¿Cuánto tengo y cómo va?</p>
      <h1 class="h1 page-title">Resumen</h1>
      <div class="pf-card empty">
        <h2 class="h2">{{ error.status === 401 ? 'Inicia sesión para ver tu cartera' : 'No se pudieron cargar los datos' }}</h2>
        <p class="body muted">{{ error.status === 401 ? 'Conecta Google Drive en Ajustes.' : error.message }}</p>
        <RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Ir a Ajustes</RouterLink>
      </div>
    </template>

    <template v-else-if="d && d.empty">
      <h1 class="h1 page-title">Resumen</h1>
      <div class="pf-card empty"><h2 class="h2">Aún no hay datos</h2><RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Sincronizar en Ajustes</RouterLink></div>
    </template>

    <template v-else-if="d">
      <!-- Patrimonio -->
      <header class="hero">
        <div class="hero-top">
          <p class="pf-overline">Patrimonio total</p>
          <button class="pf-btn pf-btn--ghost pf-btn--sm icon-only" :aria-label="privateMode ? 'Mostrar importes' : 'Ocultar importes'" @click="togglePrivate">
            <component :is="privateMode ? EyeOff : Eye" :size="18" :stroke-width="1.75" />
          </button>
        </div>
        <p class="hero-value">{{ intPart(d.total) }}<span class="cents">{{ cents(d.total) }}</span></p>
        <div class="pf-stat__meta">
          <span class="pf-delta" :class="`pf-delta--${tone(d.dayChangePct)}`">
            <component :is="d.dayChange >= 0 ? TrendingUp : TrendingDown" :size="14" :stroke-width="1.75" aria-hidden="true" />{{ pct(d.dayChangePct) }}
          </span>
          <span>hoy · {{ eur(d.dayChange, { sign: true }) }} · cierre del {{ fdate(d.lastPriceDate) }}</span>
        </div>
      </header>

      <!-- KPIs -->
      <div class="kpis">
        <div class="pf-card pf-stat"><p class="pf-overline">Ganancia sobre lo aportado</p><p class="pf-stat__value" :class="`t-${tone(marketGain)}`">{{ eur(marketGain, { sign: true }) }}</p><div class="pf-stat__meta">aportado neto {{ eur(d.contributed, { decimals: 0 }) }} · sin Bitcoin</div></div>
        <div class="pf-card pf-stat"><p class="pf-overline">Rentas 12 meses</p><p class="pf-stat__value">{{ eur(income12) }}</p><div class="pf-stat__meta">{{ eur(d.dividends12m, { decimals: 0 }) }} dividendos · {{ eur(d.interest12m, { decimals: 0 }) }} intereses</div></div>
        <div class="pf-card pf-stat"><p class="pf-overline">Efectivo</p><p class="pf-stat__value">{{ eur(d.cash) }}</p><div class="pf-stat__meta">{{ (d.cash / d.total * 100).toFixed(1).replace('.', ',') }} % de la cartera</div></div>
      </div>

      <!-- Meta -->
      <div class="pf-card goal">
        <div class="goal-head">
          <h2 class="h3">{{ privateMode ? 'Progreso hacia tu meta' : `Llevas el ${(goalPct * 100).toFixed(1).replace('.', ',')} % de tu meta` }}</h2>
          <span class="body-sm muted">meta {{ eur(d.goal.amount, { decimals: 0 }) }} · faltan {{ eur(d.goal.amount - d.total, { decimals: 0 }) }}</span>
        </div>
        <div class="goal-bar" role="img" :aria-label="`${(goalPct * 100).toFixed(1)} % de la meta`"><span class="pf-brand-gradient" :style="{ width: `${goalPct * 100}%` }" /></div>
      </div>

      <!-- Mapa de calor -->
      <div class="pf-card chart">
        <h2 class="h3">{{ heatTitle }}</h2>
        <p class="body-sm muted">{{ down }} de {{ quoted }} posiciones en negativo · tamaño = peso, color = variación del día</p>
        <HeatMap :positions="d.positions" />
      </div>

      <!-- Evolución -->
      <div class="pf-card chart">
        <h2 class="h3">{{ marketGain >= 0 ? `El mercado ha sumado ${eur(marketGain, { decimals: 0 })} a lo que has aportado` : `La cartera está ${eur(-marketGain, { decimals: 0 })} por debajo de lo aportado` }}</h2>
        <p class="body-sm muted"><span class="key key-a" /> Patrimonio en Trade Republic &nbsp; <span class="key key-b" /> Aportado neto · mensual, sin Bitcoin</p>
        <EvolutionChart :series="d.series" />
      </div>
    </template>

    <template v-else>
      <div class="skeleton hero-skel" /><div class="kpis"><div class="skeleton" /><div class="skeleton" /><div class="skeleton" /></div><div class="skeleton big" />
    </template>
  </section>
</template>

<style scoped>
.summary { display: flex; flex-direction: column; gap: var(--space-4); }
.hero { padding: var(--space-2) 0 var(--space-2); }
.hero-top { display: flex; align-items: center; justify-content: space-between; }
.hero-top .pf-overline { margin: 0; }
.hero-value { margin: var(--space-1) 0 var(--space-2); font-family: var(--font-mono); font-size: 36px; line-height: 44px; font-weight: 500; letter-spacing: -.03em; font-variant-numeric: tabular-nums; }
.cents { color: var(--ink-muted); }
.kpis { display: grid; grid-template-columns: 1fr; gap: var(--space-3); }
.kpis .pf-stat { min-width: 0; padding: var(--space-5); }
.kpis .pf-stat .pf-overline { margin: 0; }
.t-gain { color: var(--gain); } .t-loss { color: var(--loss); }
.goal, .chart { display: flex; flex-direction: column; gap: var(--space-2); }
.goal .h3, .chart .h3, .chart p { margin: 0; }
.goal-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: var(--space-2); }
.goal-bar { height: 12px; border-radius: var(--radius-full); background: var(--surface-sunken); overflow: hidden; }
.goal-bar span { display: block; height: 100%; border-radius: inherit; }
.key { display: inline-block; width: 14px; height: 0; vertical-align: middle; margin-right: 4px; border-top: 2px solid var(--chart-1); }
.key-b { border-top: 2px dashed var(--ink-subtle); }
.skeleton { background: var(--surface); border-radius: var(--radius-lg); min-height: 96px; animation: pulse 1.4s ease-in-out infinite; }
.hero-skel { min-height: 120px; } .big { min-height: 380px; }
@keyframes pulse { 50% { opacity: .55; } }
@media (min-width: 600px) { .kpis { grid-template-columns: repeat(3, 1fr); } .hero-value { font-size: 48px; line-height: 56px; } }
</style>
