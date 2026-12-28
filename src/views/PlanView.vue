<script setup>
import Num from '../components/Num.vue'
import { ref, computed } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { CircleCheck, TriangleAlert, Info, ChartColumn } from 'lucide-vue-next'
import { api } from '../lib/api'
import { useView } from '../lib/useView'
import { eur, pct } from '../lib/format'
import { sig } from '../lib/signals'
import ProjectionChart from '../components/ProjectionChart.vue'
import AssetAvatar from '../components/AssetAvatar.vue'
import LogoLoader from '../components/LogoLoader.vue'

const { d, error, load } = useView('data/plan', (r) => Array.isArray(r.rows))

const route = useRoute(), router = useRouter()
const TABS = [['dca', 'DCA'], ['objetivo', 'Objetivo']]
const tab = computed(() => (TABS.some((t) => t[0] === route.query.ver) ? route.query.ver : 'dca'))
const setTab = (v) => router.replace({ query: { ...route.query, ver: v } })
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const monthName = (m) => (m ? MES[+m.slice(5, 7) - 1] : '')
const monthYear = (m) => (m ? `${MES[+m.slice(5, 7) - 1].slice(0, 3)} ${m.slice(0, 4)}` : 'después de los 67')
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const w = (x) => `${(x * 100).toFixed(1).replace('.', ',')} %`
const list = (arr) => (arr.length === 1 ? arr[0] : `${arr.slice(0, -1).join(', ')} y ${arr.at(-1)}`)

// Mes del reparto: el que propone el servidor (el siguiente si ya tiene aportaciones) o el que elijas
const pick = ref(null)
const months = computed(() => d.value?.months ?? [])
const v = computed(() => months.value.find((m) => m.month === pick.value) ?? months.value.find((m) => m.month === d.value?.shownMonth) ?? d.value)
const thisMonth = computed(() => months.value[0]?.month ?? d.value?.month)
const monthLabel = (m) => `${cap(monthName(m))}${m === thisMonth.value ? '' : ' · próximo'}`
const maxAmount = computed(() => Math.max(1, ...(v.value?.rows.map((r) => r.amount) ?? [])))
const warned = computed(() => v.value?.rows.filter((r) => r.warn) ?? [])
const monthTitle = computed(() => {
  const x = v.value; if (!x) return ''
  if (!x.rows.length) return `${cap(monthName(x.month))}: tu Excel no tiene aportaciones asignadas`
  const base = `${cap(monthName(x.month))}: ${eur(x.budget.assigned, { decimals: 0, hide: false })} en ${x.rows.length} ${x.rows.length === 1 ? 'activo' : 'activos'}`
  return warned.value.length ? `${base}; ojo con ${list(warned.value.map((r) => r.ticker ?? r.name))}` : `${base}, sin avisos`
})
const reviews = computed(() => v.value?.rules.filter((r) => !r.ok).length ?? 0)
const by = computed(() => Object.fromEntries((d.value?.projection ?? []).map((s) => [s.name, s])))
const projTitle = computed(() => {
  const b = by.value; if (!b.base) return ''
  if (!b.base.goalDate) return `Con ${eur(d.value.budget.contribution, { decimals: 0, hide: false })} al mes no llegas a la meta antes de ${d.value.retireYear}`
  return `Con ${eur(d.value.budget.contribution, { decimals: 0, hide: false })} al mes llegarías a ${eur(d.value.goal, { decimals: 0, hide: false })} en ${monthYear(b.base.goalDate)}`
})
</script>

<template>
  <section class="page plan">
    <p class="pf-overline">¿Qué hago este mes?</p>
    <h1 class="h1 page-title">Plan</h1>

    <div v-if="error" class="pf-card empty">
      <h2 class="h2">{{ error.status === 401 ? 'Inicia sesión para ver tu plan' : 'No se pudo cargar el plan' }}</h2>
      <p class="body muted">{{ error.status === 401 ? 'Conecta Google Drive en Ajustes.' : error.message }}</p>
      <RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Ir a Ajustes</RouterLink>
    </div>

    <div v-else-if="d && d.empty" class="pf-card empty"><h2 class="h2">Aún no hay datos</h2><RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Sincronizar en Ajustes</RouterLink></div>

    <template v-else-if="d">
      <div class="toolbar">
        <div class="pf-seg" role="tablist" aria-label="Apartado">
          <button v-for="t in TABS" :key="t[0]" role="tab" :aria-pressed="tab === t[0]" :aria-selected="tab === t[0]" @click="setTab(t[0])">{{ t[1] }}</button>
        </div>
      </div>

      <!-- DCA -->
      <template v-if="tab === 'dca'">
      <div v-if="months.length > 1" class="month-pick">
        <div class="pf-seg" role="group" aria-label="Mes del reparto">
          <button v-for="m in months" :key="m.month" :aria-pressed="v.month === m.month" @click="pick = m.month">{{ monthLabel(m.month) }}</button>
        </div>
        <span class="body-sm muted">{{ v.month === thisMonth ? 'El de este mes, que se ejecuta hacia el día 2' : `Ya tienes el reparto de ${monthName(v.month)} en tu Excel` }}</span>
      </div>
      <div class="kpis kpis-2">
        <div class="pf-card pf-stat"><p class="pf-overline">{{ v.month === thisMonth ? 'Este mes' : cap(monthName(v.month)) }}</p><p class="pf-stat__value"><Num :value="v.budget.assigned" :decimals="0" /></p><div class="pf-stat__meta">asignados de <Num :value="v.budget.thisMonth" :decimals="0" /> disponibles · lo normal son <Num :value="d.budget.monthly" :decimals="0" /></div></div>
        <div class="pf-card pf-stat"><p class="pf-overline">Lo que ya pone la cartera</p><p class="pf-stat__value"><Num :value="d.income.monthly" /></p><div class="pf-stat__meta">al mes en dividendos e intereses, el <Num kind="pct" :value="d.income.share" :sign="false" /> de los <Num :value="d.budget.monthly" :decimals="0" :hide="false" /> que sueles aportar</div></div>
      </div>

      <!-- Este mes -->
      <div class="pf-card block">
        <h2 class="h3">Planes de inversión · {{ monthTitle }}</h2>
        <p class="body-sm muted">Reparto de la hoja DCA de tu Excel, con la señal de cada activo en el <RouterLink to="/ranking">Ranking</RouterLink></p>
        <ul v-if="v.rows.length" class="rows">
          <li v-for="r in v.rows" :key="r.isin ?? r.name">
            <AssetAvatar :logo="r.logo" :ticker="r.ticker ?? ''" :dca="true" :size="32" />
            <span class="who"><span class="name">{{ r.name }}</span><span class="pf-asset__ticker tk">{{ r.ticker ?? '—' }} · pesa {{ w(r.weight) }}<span v-if="r.warn" class="warn-d"> · <span class="t-warn">{{ r.warn }}</span></span></span></span>
            <span class="track"><span :style="{ width: `${(r.amount / maxAmount) * 100}%` }" /></span>
            <span class="amt pf-num">{{ eur(r.amount, { decimals: 0 }) }}</span>
            <span class="pill" :style="sig(r.signal)" :class="{ none: !r.signal }">{{ r.signal ?? 'Sin señal' }}</span>
            <span v-if="r.warn" class="warn-m body-sm t-warn">{{ r.warn }}</span>
          </li>
        </ul>
        <p class="body-sm muted note"><Info :size="14" :stroke-width="1.75" aria-hidden="true" /> La compra se hace en el bróker; Plazafolio la verá en la siguiente sincronización.</p>
      </div>

      <div>
        <!-- Oportunidades -->
        <div class="pf-card block">
          <h2 class="h3">{{ v.opportunities.length ? `${list(v.opportunities.slice(0, 3).map((o) => o.ticker))} ${v.opportunities.length === 1 ? 'está' : 'están'} en zona de compra y ${v.month === thisMonth ? 'este mes' : `en ${monthName(v.month)}`} no ${v.opportunities.length === 1 ? 'recibe' : 'reciben'} nada` : 'Nada fuera del plan está en zona de compra' }}</h2>
          <p class="body-sm muted">Activos del Ranking con 60 puntos o más que no están en el reparto de {{ monthName(v.month) }}</p>
          <ul v-if="v.opportunities.length" class="opps">
            <li v-for="o in v.opportunities" :key="o.ticker">
              <span class="who"><span class="name">{{ o.name }}</span><span class="pf-asset__ticker">{{ o.ticker }} · {{ o.held ? `pesa ${w(o.weight)}` : 'candidato' }}</span></span>
              <span class="pf-num">{{ o.score.toLocaleString('es-ES') }}</span>
              <span class="pill" :style="sig(o.signal)">{{ o.signal }}</span>
            </li>
          </ul>
          <RouterLink v-else-if="!d.hasRanking" to="/ranking" class="body-sm link"><ChartColumn :size="16" :stroke-width="1.75" /> Abre el Ranking para descargar las puntuaciones</RouterLink>
        </div>

      </div>
      <p class="body-sm muted note"><Info :size="14" :stroke-width="1.75" aria-hidden="true" /> En los últimos 12 meses, ingresos menos retiradas de la cuenta de Trade Republic: <Num :value="d.contributed.last12" :decimals="0" /> (<Num :value="d.contributed.monthlyAvg" :decimals="0" /> al mes). La cuenta mezcla inversión y gasto, así que es una aproximación.</p>
      </template>

      <!-- OBJETIVO -->
      <template v-else>
      <div class="kpis kpis-2">
        <div class="pf-card pf-stat"><p class="pf-overline">Meta <Num :value="d.goal" :decimals="0" :hide="false" /></p><p class="pf-stat__value">{{ by.base?.goalDate ? monthYear(by.base.goalDate) : '—' }}</p><div class="pf-stat__meta">escenario base · entre {{ monthYear(by.optimista?.goalDate) }} y {{ monthYear(by.prudente?.goalDate) }}</div></div>
        <div class="pf-card pf-stat"><p class="pf-overline">A los 67 ({{ d.retireYear }})</p><p class="pf-stat__value"><Num :value="by.base?.atRetirement" :decimals="0" /></p><div class="pf-stat__meta">unos <Num :value="by.base?.monthlyIncome" :decimals="0" /> al mes retirando un {{ d.withdrawal }} % al año</div></div>
      </div>

      <!-- Proyección -->
      <div class="pf-card block">
        <h2 class="h3">{{ projTitle }}</h2>
        <p class="body-sm muted"><span class="key-grad" /> Base, {{ by.base?.rate }} % al año &nbsp; <span class="key key-band" /> Entre prudente ({{ by.prudente?.rate }} %) y optimista ({{ by.optimista?.rate }} %) · aportando <Num :value="d.budget.contribution" :decimals="0" :hide="false" /> al mes (lo disponible este mes) desde los <Num :value="d.total" :decimals="0" /> de hoy</p>
        <ProjectionChart :projection="d.projection" :goal="d.goal" :plan-target="d.planTarget" />
        <div class="scen">
          <div v-for="s in d.projection" :key="s.name" class="sc" :class="{ 'sc-base': s.name === 'base' }">
            <div class="sc-head"><span class="pf-overline">{{ s.name }}</span><span class="sc-rate pf-num">{{ s.rate }} % anual</span></div>
            <p class="pf-num v">{{ eur(s.atRetirement, { decimals: 0 }) }}</p>
            <p class="body-sm muted sc-when">a los 67, en {{ d.retireYear }}</p>
            <dl class="sc-goals">
              <div><dt>Meta {{ eur(d.goal, { decimals: 0, hide: false }) }}</dt><dd :class="s.goalDate ? 't-gain' : 'muted'">{{ s.goalDate ? monthYear(s.goalDate) : 'Después de los 67' }}</dd></div>
              <div><dt>EL PLAN {{ eur(d.planTarget, { decimals: 0, hide: false }) }}</dt><dd :class="s.planTargetDate ? 't-gain' : 'muted'">{{ s.planTargetDate ? monthYear(s.planTargetDate) : 'Después de los 67' }}</dd></div>
            </dl>
          </div>
        </div>
        <p class="body-sm muted note"><Info :size="14" :stroke-width="1.75" aria-hidden="true" /> Solo aportando, sin rentabilidad, llegarías a <Num :value="d.contributedOnly" :decimals="0" />. Incluye Bitcoin. Escenarios sin inflación ni impuestos.</p>
      </div>

      <div class="pf-card block rules-card">
          <h2 class="h3">{{ reviews ? `${reviews} de ${v.rules.length} reglas de EL PLAN piden revisión` : 'Cumples todas las reglas de EL PLAN' }}</h2>
          <ul class="rules">
            <li v-for="r in v.rules" :key="r.name" :class="r.ok ? 'ok' : 'rev'">
              <component :is="r.ok ? CircleCheck : TriangleAlert" :size="18" :stroke-width="1.75" aria-hidden="true" />
              <span class="who"><span>{{ r.name }}</span><span class="body-sm muted">{{ r.detail }}</span></span>
              <span class="pf-num val">{{ r.value }}</span>
            </li>
          </ul>
      </div>

      <p class="body-sm muted note"><Info :size="14" :stroke-width="1.75" aria-hidden="true" /> Las reglas, la meta y los escenarios se cambian en <RouterLink to="/ajustes">Ajustes</RouterLink>.</p>
      </template>
    </template>

    <LogoLoader v-else label="Calculando tu plan" />
  </section>
</template>

<style scoped>
.plan { display: flex; flex-direction: column; gap: var(--space-4); }
.page-title { margin-bottom: var(--space-2); }
.kpis { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3); }
.toolbar .pf-seg button { white-space: nowrap; flex: none; }
.kpis .pf-stat { min-width: 0; padding: var(--space-5); }
.kpis .pf-stat .pf-overline { margin: 0; }
.block { display: flex; flex-direction: column; gap: var(--space-2); }
.block .h3, .block p { margin: 0; }
.block a { color: var(--accent); }
.cols { display: grid; grid-template-columns: 1fr; gap: var(--space-4); }
.rows, .opps, .rules { list-style: none; margin: var(--space-2) 0 0; padding: 0; }
.rows li { display: grid; grid-template-columns: 32px minmax(0, 1.6fr) minmax(80px, 1fr) 56px 112px; align-items: center; gap: var(--space-3); padding: var(--space-3) 0; border-top: 1px solid var(--line); }
.who { display: flex; flex-direction: column; min-width: 0; }
.name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 15px; }
.t-warn { color: var(--chart-2); }
.track { height: 8px; border-radius: var(--radius-full); background: var(--surface-sunken); }
.track span { display: block; height: 100%; border-radius: inherit; background: var(--chart-1); }
.amt { text-align: right; }
.warn-m { display: none; }
.pill { justify-self: end; display: inline-flex; font-size: 12px; line-height: 22px; padding: 0 var(--space-2); border-radius: var(--radius-full); background: color-mix(in srgb, var(--c) 16%, transparent); color: var(--c); white-space: nowrap; }
.pill.none { background: var(--surface-sunken); color: var(--ink-subtle); }
.opps li { display: grid; grid-template-columns: minmax(0, 1fr) 44px 112px; align-items: center; gap: var(--space-3); padding: var(--space-3) 0; border-top: 1px solid var(--line); }
.rules li { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; align-items: start; gap: var(--space-3); padding: var(--space-3) 0; border-top: 1px solid var(--line); font-size: 14px; }
.rules li.ok svg { color: var(--gain); } .rules li.rev svg { color: var(--chart-2); }
.rules .val { font-size: 13px; color: var(--ink-muted); white-space: nowrap; }
.link { display: inline-flex; gap: var(--space-1); align-items: center; text-decoration: none; }
.key { display: inline-block; width: 14px; height: 0; vertical-align: middle; margin-right: 4px; border-top: 2px solid var(--chart-1); }
.key-band { height: 10px; border: 0; background: var(--accent-soft); vertical-align: -1px; }
.scen { display: grid; grid-template-columns: 1fr; gap: var(--space-3); margin-top: var(--space-5); }
.sc { position: relative; overflow: hidden; padding: var(--space-5); border-radius: var(--radius-lg); background: var(--surface-sunken); border: 1px solid var(--line); }
.sc-base { border-color: color-mix(in srgb, var(--brand-violet) 45%, var(--line)); }
.sc-base::before { content: ''; position: absolute; inset: 0 0 auto 0; height: 3px; background: linear-gradient(90deg, var(--brand-orange), var(--brand-coral), var(--brand-magenta), var(--brand-violet), var(--brand-blue)); }
.sc p { margin: 0; }
.sc-head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-3); }
.sc-rate { font-size: 13px; color: var(--ink-muted); }
.sc .v { font-size: 32px; line-height: 40px; font-weight: 600; letter-spacing: -.02em; margin-top: var(--space-3); color: var(--ink); }
.sc-when { margin-top: 2px !important; }
.sc-goals { margin: var(--space-4) 0 0; display: flex; flex-direction: column; }
.sc-goals div { display: flex; justify-content: space-between; align-items: baseline; gap: var(--space-2); padding: var(--space-2) 0; border-top: 1px solid var(--line); font-size: 13px; }
.sc-goals dt, .sc-goals dd { white-space: nowrap; }
.sc-goals dt { color: var(--ink-muted); }
.sc-goals dd { margin: 0; font-weight: 500; text-align: right; }
.sc-goals .t-gain { color: var(--gain); }
.note { display: flex; gap: var(--space-2); align-items: flex-start; margin: 0; }
.note svg { flex: none; margin-top: 3px; }
.skeleton { background: var(--surface); border-radius: var(--radius-lg); min-height: 96px; animation: pulse 1.4s ease-in-out infinite; }
.big { min-height: 380px; }
@keyframes pulse { 50% { opacity: .55; } }
@media (min-width: 600px) { .scen { grid-template-columns: repeat(3, 1fr); } }
@media (min-width: 900px) { .kpis { grid-template-columns: repeat(4, 1fr); } .kpis-2 { grid-template-columns: repeat(2, 1fr); } .cols { grid-template-columns: 1fr 1fr; align-items: start; } }
@media (max-width: 599px) {
  .kpis .pf-stat { padding: var(--space-4); }
  .rows li { grid-template-columns: 32px minmax(0, 1fr) 96px; column-gap: var(--space-3); row-gap: 6px; padding: var(--space-4) 0; }
  .rows li > :first-child { grid-column: 1; grid-row: 1 / 3; align-self: start; }
  .rows .who { display: contents; }
  .rows .name { grid-column: 2 / -1; grid-row: 1; white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; line-height: 20px; }
  .rows .tk { grid-column: 2; grid-row: 2; align-self: center; }
  .rows .pill { grid-column: 3; grid-row: 2; }
  .rows .track { grid-column: 2; grid-row: 3; align-self: center; }
  .rows .amt { grid-column: 3; grid-row: 3; }
  .rows .warn-d { display: none; }
  .rows .warn-m { display: block; grid-column: 2 / -1; grid-row: 4; }
}
.month-pick { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; margin-bottom: var(--space-4); }
</style>
