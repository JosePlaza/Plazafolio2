<script setup>
import Num from '../components/Num.vue'
import LogoLoader from '../components/LogoLoader.vue'
import { ref, computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { X, RefreshCw, ChevronDown, ChevronRight, Info } from 'lucide-vue-next'
import { api } from '../lib/api'
import { pct } from '../lib/format'
import BandsChart from '../components/BandsChart.vue'
import { sig } from '../lib/signals'
import AssetAvatar from '../components/AssetAvatar.vue'

const d = ref(null)
const error = ref(null)
const filter = ref('todos')
const selected = ref(null)
const showNoData = ref(false)
const progress = ref(null) // { done, total } mientras se descarga de Yahoo
const refreshError = ref(null)

onMounted(async () => { await load(); if (d.value?.pending) refresh(false) })
async function load() {
  try {
    const r = await api('ranking')
    if (!Array.isArray(r.items)) throw new Error('La respuesta del servidor no tiene el formato esperado')
    d.value = r
  } catch (e) { error.value = e }
}
async function refresh(force) {
  if (progress.value) return
  refreshError.value = null
  const total = d.value.items.filter((i) => i.fetch).length
  progress.value = { done: force ? 0 : total - d.value.pending, total }
  try {
    let first = true
    for (let i = 0; i < 20; i++) {
      const r = await api(`ranking${force && first ? '?force=1' : ''}`, { method: 'POST' })
      first = false
      progress.value = { done: r.total - r.remaining, total: r.total }
      if (!r.remaining || !r.processed) break
    }
    await load()
  } catch (e) { refreshError.value = e.message } finally { progress.value = null }
}

const BANDS = [[0, 15, 'Vender'], [15, 30, 'Caro'], [30, 45, 'Mantener'], [45, 60, 'Vigilar'], [60, 75, 'Compra'], [75, 100, 'Compra fuerte']]

const groupName = (id) => d.value?.groups.find((g) => g.id === id)?.name
const scored = computed(() => (d.value?.items ?? []).filter((i) => i.result?.score != null && (filter.value === 'todos' || (filter.value === 'cartera') === i.held)).sort((a, b) => b.result.score - a.result.score))
const noData = computed(() => (d.value?.items ?? []).filter((i) => i.result?.score == null && (filter.value === 'todos' || (filter.value === 'cartera') === i.held)))
const buys = computed(() => scored.value.filter((i) => i.result.score >= 60))
const list = (arr) => (arr.length === 1 ? arr[0] : `${arr.slice(0, -1).join(', ')} y ${arr.at(-1)}`)
const title = computed(() => {
  if (!scored.value.length) return 'Aún no hay puntuaciones'
  if (buys.value.length) return `${buys.value.length === 1 ? 'Un activo está' : `${buys.value.length} activos están`} en zona de compra: ${list(buys.value.slice(0, 4).map((i) => i.ticker))}${buys.value.length > 4 ? '…' : ''}`
  const top = scored.value[0]
  return `Nada está en zona de compra; lo más cerca es ${top.ticker} (${top.result.score.toLocaleString('es-ES')} puntos)`
})
const fdate = (s) => s && new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })
const n1 = (v) => (v == null ? '—' : v.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
const money = (v, c) => (v == null ? '—' : `${v.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${c === 'EUR' || !c ? '€' : c}`)
const FACTORS = [['yield', 'Y · Posición del yield', 45], ['cagr', 'C · Crecimiento del dividendo', 12], ['streak', 'K · Racha de subidas', 12], ['consistency', 'S · Constancia', 8], ['margin', 'Margen de seguridad', 5], ['payout', 'Payout', 5], ['fundamentals', 'Deuda y dilución', 5]]
const divGrowth = (arr, i) => (i > 0 && arr[i - 1][1] ? ((arr[i][1] / arr[i - 1][1] - 1) * 100) : null)
const maxDiv = computed(() => Math.max(...(selected.value?.result?.dividendsByYear?.map((x) => x[1]) ?? [1])))
const currentYear = new Date().getFullYear().toString()
</script>

<template>
  <section class="page ranking">
    <p class="pf-overline">¿Qué está más barato para comprar?</p>
    <h1 class="h1 page-title">Ranking</h1>

    <div v-if="error" class="pf-card empty">
      <h2 class="h2">{{ error.status === 401 ? 'Inicia sesión para ver el ranking' : 'No se pudo cargar el ranking' }}</h2>
      <p class="body muted">{{ error.status === 401 ? 'Conecta Google Drive en Ajustes.' : error.message }}</p>
      <RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Ir a Ajustes</RouterLink>
    </div>

    <template v-else-if="d">
      <div class="toolbar">
        <div class="pf-seg" role="group" aria-label="Mostrar">
          <button v-for="f in [['todos', 'Todos'], ['cartera', 'En cartera'], ['candidatos', 'Candidatos']]" :key="f[0]" :aria-pressed="filter === f[0]" @click="filter = f[0]">{{ f[1] }}</button>
        </div>
        <div class="status body-sm muted">
          <span v-if="progress">Descargando de Yahoo Finance… {{ progress.done }} de {{ progress.total }}</span>
          <span v-else-if="d.date">Yahoo Finance · {{ fdate(d.date) }}</span>
          <button class="pf-btn pf-btn--ghost pf-btn--sm" :disabled="!!progress" @click="refresh(true)"><RefreshCw :size="16" :stroke-width="1.75" :class="{ spin: progress }" /> Actualizar</button>
        </div>
      </div>
      <p v-if="refreshError" class="body-sm t-loss">No se pudo actualizar: {{ refreshError }}</p>
      <div v-if="d.noTickers" class="pf-card warn">
        <h2 class="h3">Faltan los candidatos de tu Excel</h2>
        <p class="body-sm">Para que entren AbbVie, Chevron y el resto de filas del Excel que aún no tienes, el servidor necesita sus tickers:</p>
        <ol class="body-sm">
          <li>En Supabase → SQL Editor, ejecuta <code>alter table excel_assets add column if not exists ticker text;</code></li>
          <li>En <RouterLink to="/ajustes">Ajustes</RouterLink>, pulsa «Sincronizar ahora».</li>
          <li>Vuelve aquí: se descargarán solos.</li>
        </ol>
      </div>
      <p v-if="d.simulated" class="body-sm sim">Datos simulados para probar la vista</p>

      <div class="pf-card head-card">
        <h2 class="h3">{{ title }}</h2>
        <p class="body-sm muted">Puntuación de 0 a 100 con el método de Geraldine Weiss: compara el yield de hoy con su rango de los últimos 12 años y suma crecimiento, racha y constancia del dividendo.</p>
        <div class="legend" aria-hidden="true"><span v-for="b in BANDS" :key="b[2]" class="lg" :style="{ flex: b[1] - b[0], ...sig(b[2]) }">{{ b[2] }}</span></div>
      </div>

      <div v-if="scored.length" class="pf-card list-card">
        <ol class="rank">
          <li v-for="(i, n) in scored" :key="i.key" tabindex="0" @click="selected = i" @keydown.enter="selected = i">
            <span class="pos pf-num">{{ n + 1 }}</span>
            <AssetAvatar :logo="i.logo" :ticker="i.ticker" :size="32" />
            <span class="who">
              <span class="name">{{ i.name }}</span>
              <span class="pf-asset__ticker">{{ i.ticker }}<span class="st-d"> · <span :class="i.held ? 'held' : ''">{{ i.held ? (groupName(i.groupId) ?? 'En cartera') : 'Candidato' }}</span></span><span class="st-m"> · <b class="pf-num">{{ n1(i.result.score) }}</b> puntos</span></span>
            </span>
            <span class="meter" :aria-label="`${i.result.score} puntos`">
              <span class="track"><i v-for="b in BANDS.slice(1)" :key="b[0]" class="tick" :style="{ left: `${b[0]}%` }" /><span class="dot" :style="{ left: `${i.result.score}%`, ...sig(i.result.signal) }" /></span>
            </span>
            <span class="score pf-num">{{ n1(i.result.score) }}</span>
            <span class="st-m status body-sm" :class="i.held ? 'held' : 'muted'">{{ i.held ? (groupName(i.groupId) ?? 'En cartera') : 'Candidato' }}</span>
            <span class="pill" :style="sig(i.result.signal)">{{ i.result.signal }}</span>
            <span class="yield body-sm"><span class="pf-num">{{ pct(i.result.yield, { sign: false }) }}</span> <span class="muted">yield · rango {{ n1(i.result.low) }}–{{ n1(i.result.high) }} %</span></span>
          </li>
        </ol>
      </div>
      <div v-else-if="!progress" class="pf-card empty"><p class="body muted">No hay puntuaciones todavía. Pulsa «Actualizar» para descargarlas de Yahoo Finance.</p></div>

      <div v-if="noData.length" class="pf-card list-card">
        <button class="closed-toggle" :aria-expanded="showNoData" @click="showNoData = !showNoData">
          <component :is="showNoData ? ChevronDown : ChevronRight" :size="18" :stroke-width="1.75" />
          <span class="h3">Sin puntuación</span><span class="body-sm muted">{{ noData.length }} activos</span>
        </button>
        <ul v-if="showNoData" class="nodata">
          <li v-for="i in noData" :key="i.key"><span><b>{{ i.ticker }}</b> <span class="muted">{{ i.name }}</span></span><span class="body-sm muted">{{ i.reason ?? i.result?.reason ?? 'Pendiente de descargar' }}</span></li>
        </ul>
      </div>
      <p class="body-sm muted note"><Info :size="14" :stroke-width="1.75" aria-hidden="true" /> Es una señal para estudiar, no una recomendación. Los ETF de acumulación, el oro y Bitcoin no reparten dividendo y no se puntúan.</p>
    </template>

    <LogoLoader v-else label="Cargando el ranking" />

    <!-- Ficha -->
    <div v-if="selected" class="drawer-backdrop" @click.self="selected = null">
      <aside class="drawer" role="dialog" :aria-label="selected.name">
        <header class="drawer-head">
          <AssetAvatar :logo="selected.logo" :ticker="selected.ticker" :size="44" />
          <div class="dh-text"><div class="h3">{{ selected.name }}</div><div class="pf-asset__ticker">{{ selected.symbol }}{{ selected.isin ? ' · ' + selected.isin : '' }}</div></div>
          <button class="pf-btn pf-btn--ghost pf-btn--sm icon-only" aria-label="Cerrar" @click="selected = null"><X :size="20" :stroke-width="1.75" /></button>
        </header>
        <div class="big-score"><span class="pf-num"><Num kind="num" :value="selected.result.score" :decimals="1" /></span><span class="pill" :style="sig(selected.result.signal)">{{ selected.result.signal }}</span></div>
        <p class="body-sm muted">
          Cotiza a {{ money(selected.result.price, selected.result.currency) }}.
          <template v-if="selected.result.toUndervalued != null">{{ selected.result.toUndervalued <= 0 ? `Está ${n1(-selected.result.toUndervalued)} % por debajo de la banda barata.` : `Tendría que bajar un ${n1(selected.result.toUndervalued / (1 + selected.result.toUndervalued / 100))} % para tocar la banda barata (${money(selected.result.undervalued, selected.result.currency)}).` }}</template>
        </p>
        <h3 class="h3 sec">¿Está barato hoy?</h3>
        <p class="body-sm muted"><span class="key k-p" /> Precio &nbsp; <span class="key k-g" /> Banda barata (yield {{ n1(selected.result.high) }} %) &nbsp; <span class="key k-l" /> Banda cara (yield {{ n1(selected.result.low) }} %)</p>
        <BandsChart v-if="selected.result.bands?.length" :bands="selected.result.bands" :currency="selected.result.currency" />

        <h3 class="h3 sec">De dónde salen los puntos</h3>
        <ul class="factors">
          <li v-for="f in FACTORS" :key="f[0]">
            <span>{{ f[1] }}</span>
            <span class="ftrack"><span :class="{ neg: selected.result.breakdown[f[0]] < 0 }" :style="{ width: `${Math.min(Math.abs(selected.result.breakdown[f[0]] ?? 0) / f[2], 1) * 100}%` }" /></span>
            <span class="pf-num fval"><Num kind="num" :value="selected.result.breakdown[f[0]]" :decimals="1" /><span class="muted"> / {{ f[2] }}</span></span>
          </li>
        </ul>
        <dl class="facts">
          <div><dt>Yield hoy</dt><dd class="pf-num"><Num kind="pct" :value="selected.result.yield" :sign="false" /></dd></div>
          <div><dt>Yield medio</dt><dd class="pf-num"><Num kind="pct" :value="selected.result.avg" :sign="false" /></dd></div>
          <div><dt>Crecimiento del dividendo</dt><dd class="pf-num"><Num kind="pct" :value="selected.result.cagr" /> al año</dd></div>
          <div><dt>Años seguidos subiendo</dt><dd class="pf-num">{{ selected.result.details?.dividendStreak ?? '—' }}</dd></div>
          <div><dt>Payout</dt><dd class="pf-num">{{ selected.result.details?.payoutRatio != null ? selected.result.details.payoutRatio + ' %' : '—' }}</dd></div>
          <div><dt>Deuda / EBITDA</dt><dd class="pf-num">{{ n1(selected.result.details?.debtToEbitda) }}</dd></div>
          <div><dt>Historial usado</dt><dd class="pf-num">{{ selected.result.historyYears ?? '—' }} años</dd></div>
          <div><dt>Datos del</dt><dd>{{ fdate(selected.date) }}</dd></div>
        </dl>

        <template v-if="selected.result.dividendsByYear?.length > 1">
          <h3 class="h3 sec">¿Sube el dividendo?</h3>
          <ul class="divbars">
            <li v-for="(y, k) in selected.result.dividendsByYear" :key="y[0]" :class="{ partial: y[0] === currentYear }">
              <span class="dg pf-num" :class="divGrowth(selected.result.dividendsByYear, k) == null ? '' : divGrowth(selected.result.dividendsByYear, k) >= 0 ? 't-gain' : 't-loss'">{{ y[0] === currentYear || divGrowth(selected.result.dividendsByYear, k) == null ? '' : `${divGrowth(selected.result.dividendsByYear, k) >= 0 ? '+' : '−'}${Math.abs(Math.round(divGrowth(selected.result.dividendsByYear, k)))} %` }}</span>
              <span class="db" :style="{ height: `${(y[1] / maxDiv) * 100}%` }" />
              <span class="dy pf-num">{{ y[0].slice(2) }}</span>
            </li>
          </ul>
          <p class="body-sm muted">Dividendo por acción y año{{ selected.result.dividendsByYear.at(-1)[0] === currentYear ? '; el último año aún no está completo' : '' }}.</p>
        </template>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.ranking { display: flex; flex-direction: column; gap: var(--space-4); }
.page-title { margin-bottom: var(--space-2); }
.toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); }
.status { display: flex; align-items: center; gap: var(--space-3); }
.spin { animation: spin 1s linear infinite; } @keyframes spin { to { transform: rotate(360deg); } }
.sim { margin: 0; color: var(--chart-2); }
.warn { display: flex; flex-direction: column; gap: var(--space-2); border-color: color-mix(in srgb, var(--chart-2) 45%, transparent); }
.warn .h3, .warn p, .warn ol { margin: 0; }
.warn ol { padding-left: 1.2em; display: flex; flex-direction: column; gap: 4px; }
.warn code { font-family: var(--font-mono); font-size: 12px; background: var(--surface-sunken); padding: 1px 4px; border-radius: 4px; }
.t-gain { color: var(--gain); } .t-loss { color: var(--loss); }
.head-card { display: flex; flex-direction: column; gap: var(--space-2); }
.head-card .h3, .head-card p { margin: 0; }
.legend { display: flex; gap: 2px; margin-top: var(--space-2); font-size: 11px; line-height: 20px; text-align: center; color: var(--ink-muted); }
.lg { border-top: 3px solid var(--c); white-space: nowrap; overflow: hidden; }
.list-card { padding: var(--space-2) 0; overflow: hidden; }
.rank { list-style: none; margin: 0; padding: 0; }
.rank li { display: grid; grid-template-columns: 28px 32px minmax(0, 1.4fr) minmax(120px, 1.2fr) 44px 112px minmax(0, 1fr); align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-4); border-bottom: 1px solid var(--line); cursor: pointer; }
.rank li:last-child { border-bottom: 0; }
.rank li:hover { background: var(--surface-raised); }
.rank li:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
.pos { color: var(--ink-subtle); font-size: 13px; }
.who { display: flex; flex-direction: column; min-width: 0; }
.name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 15px; }
.held { color: var(--accent); }
.st-m { display: none; }
.st-m b { font-weight: 600; color: var(--ink); }
.track { position: relative; display: block; height: 6px; border-radius: var(--radius-full); background: var(--surface-sunken); }
.tick { position: absolute; top: 0; width: 1px; height: 6px; background: var(--line-strong); }
.dot { position: absolute; top: 50%; width: 12px; height: 12px; margin: -6px 0 0 -6px; border-radius: 50%; border: 2px solid var(--surface); background: var(--c); }
.score { text-align: right; font-size: 15px; }
.pill { display: inline-flex; justify-content: center; font-size: 12px; line-height: 22px; padding: 0 var(--space-2); border-radius: var(--radius-full); background: color-mix(in srgb, var(--c) 16%, transparent); color: var(--c); white-space: nowrap; }
.yield { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.closed-toggle { display: flex; align-items: center; gap: var(--space-2); width: 100%; padding: var(--space-3) var(--space-4); background: none; border: 0; color: var(--ink); cursor: pointer; font: inherit; text-align: left; }
.closed-toggle .h3 { margin: 0; }
.nodata { list-style: none; margin: 0; padding: 0 var(--space-4) var(--space-2); }
.nodata li { display: flex; justify-content: space-between; gap: var(--space-3); padding: var(--space-2) 0; border-top: 1px solid var(--line); font-size: 14px; }
.note { display: flex; gap: var(--space-2); align-items: flex-start; margin: 0; }
.note svg { flex: none; margin-top: 3px; }
.drawer-backdrop { position: fixed; inset: 0; z-index: 40; background: var(--overlay); display: flex; justify-content: flex-end; }
.drawer { width: min(560px, 100%); height: 100%; overflow-y: auto; background: var(--surface-raised); box-shadow: var(--shadow-3); padding: var(--space-6); display: flex; flex-direction: column; gap: var(--space-2); }
.drawer > * { flex-shrink: 0; }
.drawer p, .drawer .h3 { margin: 0; }
.drawer-head { display: flex; align-items: flex-start; gap: var(--space-3); }
.dh-text { flex: 1; min-width: 0; }
.big-score { display: flex; align-items: center; gap: var(--space-3); margin-top: var(--space-2); }
.big-score .pf-num { font-size: 40px; line-height: 48px; font-weight: 500; }
.sec { margin-top: var(--space-4) !important; }
.key { display: inline-block; width: 14px; height: 0; vertical-align: middle; margin-right: 4px; border-top: 2px solid var(--chart-1); }
.k-g { border-top: 2px dashed var(--gain); } .k-l { border-top: 2px dashed var(--loss); }
.factors { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-2); font-size: 13px; }
.factors li { display: grid; grid-template-columns: minmax(0, 1.3fr) 1fr 84px; gap: var(--space-3); align-items: center; }
.ftrack { height: 6px; border-radius: var(--radius-full); background: var(--surface-sunken); }
.ftrack span { display: block; height: 100%; border-radius: inherit; background: var(--chart-1); }
.ftrack span.neg { background: var(--loss); }
.fval { text-align: right; }
.facts { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3) var(--space-4); margin: var(--space-3) 0 0; padding: var(--space-4) 0; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
.facts dt { font-size: 12px; line-height: 16px; color: var(--ink-subtle); }
.facts dd { margin: 0; font-size: 14px; }
.divbars { list-style: none; margin: var(--space-2) 0 0; padding: 0; display: flex; align-items: flex-end; gap: var(--space-2); height: 140px; }
.divbars li { flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 4px; min-width: 0; }
.db { width: 100%; max-width: 28px; border-radius: 3px 3px 0 0; background: var(--chart-6); }
.divbars li:nth-last-child(2) .db { background: var(--chart-1); }
.partial .db { background: transparent; border: 1px dashed var(--chart-6); }
.dg { font-size: 10px; white-space: nowrap; }
.dy { font-size: 11px; color: var(--ink-subtle); }
.skeleton { background: var(--surface); border-radius: var(--radius-lg); min-height: 480px; animation: pulse 1.4s ease-in-out infinite; }
@keyframes pulse { 50% { opacity: .55; } }
@media (max-width: 1199px) { .rank li { grid-template-columns: 28px 32px minmax(0, 1.4fr) minmax(100px, 1fr) 44px 112px; } .yield { display: none; } }
@media (max-width: 699px) {
  .rank li { grid-template-columns: 22px 36px minmax(0, 1fr) auto; column-gap: var(--space-3); row-gap: var(--space-2); align-items: center; padding: var(--space-4) var(--space-4) var(--space-4) var(--space-3); }
  .rank li > .pos { grid-column: 1; grid-row: 1; align-self: start; padding-top: 2px; }
  .rank li > :nth-child(2) { grid-column: 2; grid-row: 1; align-self: start; }
  .who { grid-column: 3 / -1; grid-row: 1; gap: 2px; }
  .meter { grid-column: 3 / -1; grid-row: 2; padding: var(--space-2) 0 var(--space-1); }
  .status { grid-column: 3; grid-row: 3; }
  .rank li > .pill { grid-column: 4; grid-row: 3; justify-self: end; min-width: 96px; }
  .rank li > .score, .st-d { display: none; }
  .st-m { display: inline; }
  .name { font-size: 15px; line-height: 20px; white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .drawer-backdrop { align-items: flex-end; }
  .drawer { height: auto; max-height: 90dvh; border-radius: var(--radius-xl) var(--radius-xl) 0 0; padding-bottom: calc(env(safe-area-inset-bottom) + var(--space-6)); }
}
</style>
