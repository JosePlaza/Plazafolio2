<script setup>
// Simulaciones: Ponderar (cómo baja tu precio medio), FIFO (precio de adquisición en una venta), Interés compuesto y Objetivo de renta
import Num from '../components/Num.vue'
import { ref, computed, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { Info, TriangleAlert, Star } from 'lucide-vue-next'
import '../lib/highcharts'
import { Chart } from 'highcharts-vue'
import { useView } from '../lib/useView'
import { eur, pct, css, brandGradient } from '../lib/format'
import { ponderarTable, newAvg, fifoSale, irpfVenta, compound, capitalFor, monthsTo, monthlyFor } from '../lib/simulate'
import AssetAvatar from '../components/AssetAvatar.vue'
import PfSelect from '../components/PfSelect.vue'
import PriceTag from '../components/PriceTag.vue'
import DateTile from '../components/DateTile.vue'
import LogoLoader from '../components/LogoLoader.vue'

const { d, error } = useView('data/simulations', (r) => Array.isArray(r.positions), { live: true })
const route = useRoute(), router = useRouter()
const TABS = [['ponderar', 'Ponderar'], ['fifo', 'FIFO'], ['interes', 'Interés compuesto'], ['objetivo', 'Objetivo de renta']]
const tab = computed(() => (TABS.some((t) => t[0] === route.query.ver) ? route.query.ver : 'ponderar'))
const setTab = (v) => router.replace({ query: { ...route.query, ver: v } })

const n = (x, dec = 2) => (x == null || !isFinite(x) ? '—' : x.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec }))
const sh = (x) => (x == null ? '—' : x.toLocaleString('es-ES', { maximumFractionDigits: 4 }))
const money = (x, dec = 2) => (x == null || !isFinite(x) ? '—' : `${n(x, dec)} €`) // precios: nunca se ocultan
const pctOf = (a, b) => (a != null && b ? (a / b - 1) * 100 : null)
const years = (m) => (m == null ? null : m < 12 ? `${m} ${m === 1 ? 'mes' : 'meses'}` : `${Math.floor(m / 12)} ${Math.floor(m / 12) === 1 ? 'año' : 'años'}${m % 12 ? ` y ${m % 12} ${m % 12 === 1 ? 'mes' : 'meses'}` : ''}`)
const inYear = (m) => { const t = new Date(); t.setMonth(t.getMonth() + m); return t.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }) }
const axis = () => ({ style: { color: css('ink-subtle'), fontSize: '11px', fontFamily: css('font-mono') } })
const tip = () => ({ backgroundColor: css('surface-raised'), borderColor: css('line'), style: { color: css('ink') } })
const store = (key, init) => {
  let v = init
  try { v = { ...init, ...JSON.parse(localStorage.getItem(key) ?? '{}') } } catch {}
  const r = ref(v)
  watch(r, (x) => { try { localStorage.setItem(key, JSON.stringify(x)) } catch {} }, { deep: true })
  return r
}

// ── Activo elegido (compartido entre Ponderar y FIFO) ──
const positions = computed(() => (d.value?.positions ?? []).filter((p) => p.shares > 0 && p.avgCost > 0))
const withLots = computed(() => positions.value.filter((p) => p.lots.length))
const pick = (list, prefer) => list.find((p) => p.key === route.query.activo) ?? prefer(list) ?? list[0] ?? null
const setAsset = (key) => router.replace({ query: { ...route.query, activo: key } })
// Opciones del selector; en Ponderar, flecha según si comprar ese activo sube o baja tu precio medio
const opt = (p) => ({ value: p.key, label: p.ticker, sub: p.name, logo: p.logo, ticker: p.ticker })
const pOptions = computed(() => positions.value.map((p) => {
  const diff = p.avgCost ? (p.price / p.avgCost - 1) * 100 : 0
  const up = p.price > p.avgCost
  return { ...opt(p), trend: up ? 'up' : 'down', trendTitle: `${up ? 'Comprar sube' : 'Comprar baja'} tu precio medio: cotiza un ${Math.abs(diff).toFixed(1).replace('.', ',')} % ${up ? 'por encima' : 'por debajo'}` }
}))
const fOptions = computed(() => withLots.value.map(opt))

// ── Ponderar ──
const pPos = computed(() => pick(positions.value, (l) => [...l].sort((a, b) => a.price / a.avgCost - b.price / b.avgCost)[0]))
const pf = ref({ amount: 200, fee: 1, price: null, step: 50, max: 1000 })
watch(pPos, (p) => { if (p) pf.value.price = p.price }, { immediate: true })
const pIn = computed(() => (pPos.value ? { shares: pPos.value.shares, avg: pPos.value.avgCost, price: Number(pf.value.price) || pPos.value.price, fee: Number(pf.value.fee) || 0 } : null))
const pRows = computed(() => (pIn.value ? ponderarTable(pIn.value, { step: Math.max(5, Number(pf.value.step) || 50), max: Math.max(Number(pf.value.step) * 3, Number(pf.value.max) || 1000) }) : []))
const pBest = computed(() => pRows.value.find((r) => r.best) ?? null)
const pNew = computed(() => (pIn.value ? newAvg(pIn.value, Number(pf.value.amount) || 0) : null))
const pUp = computed(() => pIn.value && pIn.value.price > pIn.value.avg)
// Con comisión fija, hasta esta aportación el precio efectivo por título queda por encima de tu medio y lo sube
const pMinAmount = computed(() => (pIn.value && !pUp.value && pIn.value.fee > 0 && pIn.value.avg > pIn.value.price ? (pIn.value.fee * pIn.value.avg) / (pIn.value.avg - pIn.value.price) : null))
const pTitle = computed(() => {
  if (!pIn.value) return ''
  const a = Number(pf.value.amount) || 0
  if (!a) return 'Elige cuánto aportarías'
  return `Con ${eur(a, { decimals: 0, hide: false })} tu precio medio ${pUp.value ? 'sube' : 'baja'} de ${money(pIn.value.avg)} a ${money(pNew.value)}`
})
const pChart = computed(() => {
  if (!pIn.value) return null
  const max = pRows.value.at(-1)?.amount ?? 1000
  const pts = []
  for (let a = 0; a <= max; a += Math.max(1, max / 100)) pts.push([Math.round(a), newAvg(pIn.value, a)])
  const a = Number(pf.value.amount) || 0
  return {
    chart: { backgroundColor: 'transparent', height: 260, spacing: [8, 0, 0, 0], style: { fontFamily: css('font-sans') } },
    title: { text: null }, credits: { enabled: false }, legend: { enabled: false }, accessibility: { enabled: false },
    xAxis: { lineColor: css('line'), tickColor: 'transparent', labels: { ...axis(), formatter() { return `${this.value} €` } } },
    yAxis: { opposite: true, title: { text: null }, gridLineColor: css('line'), labels: axis(),
      plotLines: [
        { value: pIn.value.avg, color: css('chart-yellow'), width: 1.5, dashStyle: 'ShortDash', zIndex: 3, label: { text: `Tu precio medio ${money(pIn.value.avg)}`, align: 'left', x: 4, y: -6, style: { color: css('chart-yellow'), fontSize: '11px' } } },
      ] },
    tooltip: { ...tip(), formatter() { return `Aportando <b>${this.x} €</b><br>Precio medio ${money(this.y)}` } },
    plotOptions: { series: { animation: false, marker: { enabled: false } } },
    series: [
      { type: 'line', name: 'Nuevo precio medio', data: pts, color: brandGradient(), lineWidth: 3 },
      { type: 'scatter', name: 'Tu aportación', data: a ? [[a, pNew.value]] : [], color: css('ink'), marker: { enabled: true, radius: 6, symbol: 'circle', lineColor: css('surface'), lineWidth: 2 } },
      { type: 'scatter', name: 'Punto óptimo', data: pBest.value ? [[pBest.value.amount, pBest.value.avg]] : [], color: css('gain'), marker: { enabled: true, radius: 6, symbol: 'diamond', lineColor: css('surface'), lineWidth: 2 } },
    ],
  }
})

// ── FIFO ──
const fPos = computed(() => pick(withLots.value, (l) => [...l].sort((a, b) => b.value * (b.price / b.avgCost - 1) - a.value * (a.price / a.avgCost - 1))[0]))
const ff = ref({ qty: null, price: null, fee: 1 })
watch(fPos, (p) => { if (p) { ff.value.qty = Math.round(p.shares * 1e4) / 1e4; ff.value.price = p.price } }, { immediate: true })
const fRes = computed(() => (fPos.value ? fifoSale(fPos.value.lots, { qty: (Number(ff.value.qty) || 0) >= fPos.value.shares - 1e-4 ? fPos.value.shares : Math.max(0, Number(ff.value.qty) || 0), price: Number(ff.value.price) || 0, fee: Number(ff.value.fee) || 0 }) : null))
const fTax = computed(() => (fRes.value ? irpfVenta(fRes.value.gain, d.value?.yearGains ?? 0) : 0))
const fAvgGain = computed(() => (fRes.value ? fRes.value.proceeds - fRes.value.sold * fPos.value.avgCost : null))
const fRecent = computed(() => fPos.value?.lastBuy && (Date.now() - Date.parse(fPos.value.lastBuy)) / 864e5 <= 61)
const fTitle = computed(() => {
  const r = fRes.value
  if (!r || !r.sold) return 'Elige cuántos títulos venderías'
  return `Vendiendo ${sh(r.sold)} títulos ${r.gain >= 0 ? 'ganarías' : 'perderías'} ${eur(Math.abs(r.gain), { hide: false })}`
})
const fdate = (s) => new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
// Cuándo es el precio y cuándo se calcularon los datos (para saber si están al día)
const fChart = computed(() => {
  const r = fRes.value
  if (!r) return null
  const sale = Number(ff.value.price) || 0
  return {
    chart: { type: 'column', backgroundColor: 'transparent', height: 220, spacing: [8, 0, 0, 0], style: { fontFamily: css('font-sans') } },
    title: { text: null }, credits: { enabled: false }, legend: { enabled: false }, accessibility: { enabled: false },
    xAxis: { categories: r.lots.map((l) => fdate(l.date)), lineColor: css('line'), tickColor: 'transparent', labels: axis() },
    yAxis: { opposite: true, title: { text: null }, gridLineColor: css('line'), labels: axis(), softMax: sale * 1.05,
      plotLines: [{ value: sale, color: css('gain'), width: 1.5, dashStyle: 'ShortDash', zIndex: 4, label: { text: `Venta ${money(sale)}`, align: 'left', x: 4, y: -6, style: { color: css('gain'), fontSize: '11px' } } }] },
    tooltip: { ...tip(), formatter() { const l = r.lots[this.point.index]; return `<b>${fdate(l.date)}</b><br>${sh(l.shares)} títulos a ${money(l.unit)}<br>${l.take > 0 ? `Vendes ${sh(l.take)}` : 'No se vende'}` } },
    plotOptions: { series: { animation: false, borderWidth: 0, borderRadius: 4 } },
    series: [{ name: 'Precio del lote', data: r.lots.map((l) => ({ y: l.unit, color: l.take <= 0 ? css('chart-6') : l.rest > 1e-4 ? css('chart-5') : css('chart-1') })) }],
  }
})

// ── Interés compuesto ──
const ic = store('pf-sim-ic2', { capital: null, monthly: null, years: 20, yieldPct: null, taxPct: null, growthPct: 3, raisePct: 0, inflationPct: 2, reinvest: true })
const ob = store('pf-sim-objetivo2', { target: 1000, yieldPct: null, taxPct: null, growthPct: 3, capital: null, monthly: null, years: 20 })
watch(d, (x) => {
  if (!x?.defaults) return
  if (ic.value.capital == null) ic.value.capital = x.defaults.capital
  if (ic.value.monthly == null) ic.value.monthly = x.defaults.monthly
  if (ob.value.capital == null) ob.value.capital = x.defaults.capital
  if (ob.value.monthly == null) ob.value.monthly = x.defaults.monthly
  // Yield bruto previsto de toda la cartera (el mismo que en Cartera y Dividendos) y la retención real de tus cobros
  for (const f of [ic.value, ob.value]) {
    if (f.yieldPct == null) f.yieldPct = x.yields?.all?.yield ?? 4
    if (f.taxPct == null) f.taxPct = Math.round(x.defaults.tax ?? 19)
  }
}, { immediate: true })
// Revalorización del último año (informativa): precio de lo que tienes hoy, ponderado por peso, sin dividendos
const appr = computed(() => {
  const a = d.value?.appreciation; if (a?.y1 == null) return null
  const pc = (x) => `${x.toFixed(2).replace('.', ',')} %`
  const items = [['Toda la cartera', a.y1], ...(a.y1NoBtc != null && a.y1NoBtc !== a.y1 ? [['Sin Bitcoin', a.y1NoBtc]] : [])]
  return { y1: a.y1, items, title: [`Variación del precio en los últimos 12 meses de las posiciones que tienes hoy, ponderada por su peso; no incluye dividendos ni tus aportaciones`, a.coverage < 99.5 ? `Cubre el ${a.coverage.toFixed(0)} % de la cartera (el resto no tiene un año de cotizaciones)` : ''].filter(Boolean).join('. ') }
})
const YSRC = computed(() => (d.value?.yields ? [['all', 'Toda la cartera', d.value.yields.all.yield], ['payers', 'La parte que reparte', d.value.yields.payers.yield]] : []))
const num = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'boolean' ? v : Number(v) || 0]))
const icRows = computed(() => compound({ ...num(ic.value), years: Math.min(60, Math.max(1, Number(ic.value.years) || 1)) }))
const icEnd = computed(() => icRows.value.at(-1))
const icDouble = computed(() => { const r = (Number(ic.value.yieldPct) || 0) * (1 - (Number(ic.value.taxPct) || 0) / 100) + (Number(ic.value.growthPct) || 0); return r > 0 ? 72 / r : null })
const icChart = computed(() => {
  const rows = icRows.value, x = rows.map((r) => r.year)
  return {
    chart: { type: 'area', backgroundColor: 'transparent', height: 300, spacing: [8, 0, 0, 0], style: { fontFamily: css('font-sans') } },
    title: { text: null }, credits: { enabled: false }, accessibility: { enabled: false },
    legend: { enabled: true, align: 'left', itemStyle: { color: css('ink-muted'), fontWeight: '400', fontSize: '12px' } },
    xAxis: { categories: x.map((y) => `${y}`), lineColor: css('line'), tickColor: 'transparent', labels: axis(), tickInterval: Math.ceil(x.length / 8) },
    yAxis: { opposite: true, title: { text: null }, gridLineColor: css('line'), labels: { ...axis(), formatter() { return this.value >= 1e6 ? `${n(this.value / 1e6, 1)} M€` : `${n(this.value / 1000, 0)} k€` } } },
    tooltip: { ...tip(), shared: true, formatter() { return `<b>${this.x === '0' ? 'Hoy' : `Año ${this.x}`}</b><br>` + this.points.map((p) => `<span style="color:${p.color}">●</span> ${p.series.name}: <b>${eur(p.y, { decimals: 0, hide: false })}</b>`).join('<br>') + `<br>Total: <b>${eur(this.points.reduce((a, p) => a + p.y, 0), { decimals: 0, hide: false })}</b>` } },
    plotOptions: { area: { stacking: 'normal', lineWidth: 1.5, marker: { enabled: false }, fillOpacity: 0.35 }, series: { animation: false } },
    series: [
      { name: 'Dividendos reinvertidos', data: rows.map((r) => Math.round(r.divReinvested)), color: css('chart-green') },
      { name: 'Revalorización', data: rows.map((r) => Math.round(r.growth)), color: css('chart-1') },
      { name: 'De tu bolsillo', data: rows.map((r) => Math.round(r.contributed)), color: css('chart-6') },
    ],
  }
})

// ── Objetivo de renta ──
const obIn = computed(() => num(ob.value))
const obNeed = computed(() => capitalFor(obIn.value.target, obIn.value.yieldPct, obIn.value.taxPct))
const obNow = computed(() => obIn.value.capital * obIn.value.yieldPct / 100 * (1 - obIn.value.taxPct / 100) / 12)
const obMonths = computed(() => (isFinite(obNeed.value) ? monthsTo(obNeed.value, obIn.value) : null))
const obMonthly = computed(() => (isFinite(obNeed.value) ? monthlyFor(obNeed.value, obIn.value, Math.max(1, obIn.value.years)) : null))
const obTitle = computed(() => {
  if (!isFinite(obNeed.value)) return 'Pon una rentabilidad por dividendo para calcularlo'
  if (obMonths.value === 0) return `Ya lo tienes: tu cartera daría ${eur(obNow.value, { decimals: 0, hide: false })} al mes`
  if (obMonths.value == null) return `Con ${eur(obIn.value.monthly, { decimals: 0, hide: false })} al mes no llegas en 60 años`
  return `Con ${eur(obIn.value.monthly, { decimals: 0, hide: false })} al mes cobrarías ${eur(obIn.value.target, { decimals: 0, hide: false })} netos al mes en ${years(obMonths.value)}`
})
const obChart = computed(() => {
  if (!isFinite(obNeed.value)) return null
  const horizon = Math.min(60, Math.max(10, Math.ceil(((obMonths.value ?? 360) / 12) * 1.25)))
  const rows = compound({ capital: obIn.value.capital, monthly: obIn.value.monthly, years: horizon, yieldPct: obIn.value.yieldPct, taxPct: obIn.value.taxPct, growthPct: obIn.value.growthPct, inflationPct: 0 })
  return {
    chart: { type: 'area', backgroundColor: 'transparent', height: 260, spacing: [8, 0, 0, 0], style: { fontFamily: css('font-sans') } },
    title: { text: null }, credits: { enabled: false }, legend: { enabled: false }, accessibility: { enabled: false },
    xAxis: { categories: rows.map((r) => `${r.year}`), lineColor: css('line'), tickColor: 'transparent', labels: axis(), tickInterval: Math.ceil(rows.length / 8) },
    yAxis: { opposite: true, title: { text: null }, gridLineColor: css('line'), labels: { ...axis(), formatter() { return `${n(this.value, 0)} €` } }, softMax: obIn.value.target * 1.15,
      plotLines: [{ value: obIn.value.target, color: css('accent'), width: 1.5, dashStyle: 'Dash', zIndex: 3, label: { text: `Objetivo ${eur(obIn.value.target, { decimals: 0, hide: false })}/mes`, align: 'left', x: 4, y: -6, style: { color: css('accent'), fontSize: '11px' } } }] },
    tooltip: { ...tip(), formatter() { return `<b>${this.x === '0' ? 'Hoy' : `Año ${this.x}`}</b><br>Renta neta: <b>${eur(this.y, { decimals: 0, hide: false })}</b> al mes` } },
    plotOptions: { area: { lineWidth: 3, marker: { enabled: false }, fillOpacity: 0.12 }, series: { animation: false } },
    series: [{ name: 'Renta neta al mes', data: rows.map((r) => Math.round(r.monthlyIncome)), color: brandGradient(), fillColor: { linearGradient: { x1: 0, y1: 0, x2: 0, y2: 1 }, stops: [[0, 'rgba(155,85,198,.28)'], [1, 'rgba(155,85,198,0)']] } }],
  }
})
</script>

<template>
  <section class="page sims">
    <p class="pf-overline">¿Y si…?</p>
    <h1 class="h1 page-title">Simulaciones</h1>

    <div v-if="error" class="pf-card empty">
      <p class="body muted">{{ error.status === 401 ? 'Conecta Google Drive en Ajustes.' : error.message }}</p>
      <RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Ir a Ajustes</RouterLink>
    </div>
    <div v-else-if="d && d.empty" class="pf-card empty"><h2 class="h2">Aún no hay datos</h2><RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Sincronizar en Ajustes</RouterLink></div>

    <template v-else-if="d">
      <div class="toolbar">
        <div class="pf-seg" role="tablist" aria-label="Simulación">
          <button v-for="t in TABS" :key="t[0]" role="tab" :aria-pressed="tab === t[0]" :aria-selected="tab === t[0]" @click="setTab(t[0])">{{ t[1] }}</button>
        </div>
      </div>

      <!-- ═══ PONDERAR ═══ -->
      <template v-if="tab === 'ponderar' && pPos">
        <div class="pf-card form">
          <PriceTag class="upd-tag" :id="pPos.id" :date="pPos.priceDate" :live="d.live" :at="d.cachedAt" />
          <div class="row1">
            <div class="asset-pick">
              <label class="grow"><span class="lbl">Activo</span>
                <PfSelect :model-value="pPos.key" :options="pOptions" avatars aria-label="Activo" @update:model-value="setAsset" />
              </label>
            </div>
            <dl class="facts">
              <div><dt>Títulos</dt><dd class="pf-num"><Num kind="num" :value="pPos.shares" :max-decimals="4" /></dd></div>
              <div><dt>Tu precio medio</dt><dd class="pf-num t-yellow"><Num :value="pPos.avgCost" :hide="false" /></dd></div>
              <div><dt>Precio actual</dt><dd class="pf-num"><Num :value="pPos.price" :hide="false" /></dd></div>
              <div><dt>Diferencia</dt><dd class="pf-num" :class="pPos.price >= pPos.avgCost ? 't-gain' : 't-loss'"><Num kind="pct" :value="pctOf(pPos.price, pPos.avgCost)" /></dd></div>
            </dl>
          </div>
          <div class="row2">
            <label class="slide"><span class="lbl">Aportación <b class="pf-num amt"><Num :value="pf.amount || 0" :decimals="0" :hide="false" /></b></span>
              <input v-model.number="pf.amount" type="range" min="0" :max="pf.max" step="5" aria-label="Aportación" />
            </label>
            <label class="small"><span class="lbl">Precio de compra</span><span class="unit-in"><input v-model.number="pf.price" class="pf-input" type="number" min="0" step="0.01" inputmode="decimal" /> €</span></label>
            <label class="small xs"><span class="lbl">Comisión</span><span class="unit-in"><input v-model.number="pf.fee" class="pf-input" type="number" min="0" step="0.5" inputmode="decimal" /> €</span></label>
          </div>
        </div>

        <div class="pf-card block">
          <h2 class="h3"><template v-if="pf.amount">Con <Num :value="pf.amount" :decimals="0" :hide="false" /> tu precio medio {{ pNew > pIn.avg + 1e-9 ? 'sube' : pNew < pIn.avg - 1e-9 ? 'baja' : 'no cambia' }} de <Num :value="pIn.avg" :hide="false" /> a <Num :value="pNew" :hide="false" /></template><template v-else>Elige cuánto aportarías</template></h2>
          <div class="kpis">
            <div class="kpi"><p class="pf-overline">Nuevo precio medio</p><p class="pf-num v"><Num :value="pNew" :hide="false" /></p><p class="body-sm" :class="pNew <= pIn.avg ? 't-gain' : 't-loss'"><Num kind="pct" :value="pctOf(pNew, pIn.avg)" /> · <Num :value="pNew - pIn.avg" :hide="false" /></p></div>
            <div class="kpi"><p class="pf-overline">Títulos que compras</p><p class="pf-num v"><Num kind="num" :value="Math.max(0, (pf.amount - pf.fee) / pIn.price)" :max-decimals="4" /></p><p class="body-sm muted">tendrías <Num kind="num" :value="pIn.shares + Math.max(0, (pf.amount - pf.fee) / pIn.price)" :max-decimals="4" /></p></div>
            <div class="kpi"><p class="pf-overline">Cotización frente a tu medio</p><p class="pf-num v"><Num kind="pct" :value="pctOf(pIn.price, pNew)" /></p><p class="body-sm muted">ahora <Num kind="pct" :value="pctOf(pIn.price, pIn.avg)" /></p></div>
          </div>
          <p v-if="pMinAmount && pMinAmount > (pf.max || 1000) * 0.02" class="body-sm" :class="pf.amount < pMinAmount ? 'warn' : 'muted note'"><TriangleAlert :size="14" :stroke-width="2" /> Con <Num :value="pIn.fee" :hide="false" /> de comisión, por debajo de <b><Num :value="pMinAmount" :decimals="0" :hide="false" /></b> tu precio medio sube en vez de bajar: la comisión encarece cada título por encima de tu medio. Cotiza solo un <Num kind="pct" :value="-pctOf(pIn.price, pIn.avg)" :sign="false" /> por debajo, y el margen es pequeño.</p>
          <p v-if="pUp" class="body-sm warn"><TriangleAlert :size="14" :stroke-width="2" /> Cotiza por encima de tu precio medio: comprar ahora lo sube en vez de bajarlo.</p>
          <Chart v-if="pChart" :options="pChart" />
          <p v-if="pBest && !pUp" class="body-sm muted note"><Star :size="14" :stroke-width="1.75" class="t-gain" /> Punto óptimo en <b class="pf-num"><Num :value="pBest.amount" :decimals="0" :hide="false" /></b>: hasta ahí cada euro rebaja el precio medio más de lo que cuesta; a partir de ahí, cada euro rebaja menos. Es la columna MÁXIMO de tu Excel.</p>
        </div>

        <div class="pf-card list-card">
          <div class="pad tbl-head"><h2 class="h3">Tabla de aportaciones</h2>
            <span class="step-in body-sm muted">cada <input v-model.number="pf.step" class="pf-input mini" type="number" min="5" step="5" inputmode="numeric" aria-label="Paso" /> € hasta <input v-model.number="pf.max" class="pf-input mini" type="number" min="50" step="50" inputmode="numeric" aria-label="Máximo" /> €</span>
          </div>
          <table class="pf-table ptab">
            <thead><tr><th class="is-num">Aportación</th><th class="is-num col-x">Títulos</th><th class="is-num">Precio medio</th><th class="is-num">Rebaja</th><th class="is-num col-x">Por cada 100 €</th></tr></thead>
            <tbody>
              <tr v-for="r in pRows" :key="r.amount" :class="{ best: r.best, sel: r.amount === pf.amount }" @click="pf.amount = r.amount">
                <td class="is-num"><Star v-if="r.best" :size="13" :stroke-width="2" class="t-gain star" aria-label="óptimo" /><Num :value="r.amount" :decimals="0" :hide="false" /></td>
                <td class="is-num col-x"><Num kind="num" :value="r.shares" :max-decimals="4" /></td>
                <td class="is-num"><Num :value="r.avg" :hide="false" /></td>
                <td class="is-num" :class="r.cut >= 0 ? 't-gain' : 't-loss'"><Num :value="-r.cut" :hide="false" /></td>
                <td class="is-num col-x muted"><Num :value="-r.cut / r.amount * 100" :decimals="3" :hide="false" /></td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <!-- ═══ FIFO ═══ -->
      <template v-else-if="tab === 'fifo' && fPos">
        <div class="pf-card form">
          <PriceTag class="upd-tag" :id="fPos.id" :date="fPos.priceDate" :live="d.live" :at="d.cachedAt" />
          <div class="row1">
            <div class="asset-pick">
              <label class="grow"><span class="lbl">Activo</span>
                <PfSelect :model-value="fPos.key" :options="fOptions" avatars aria-label="Activo" @update:model-value="setAsset" />
              </label>
            </div>
            <dl class="facts">
              <div><dt>Títulos</dt><dd class="pf-num"><Num kind="num" :value="fPos.shares" :max-decimals="4" /></dd></div>
              <div><dt>Lotes</dt><dd class="pf-num">{{ fPos.lots.length }}</dd></div>
              <div><dt>Precio medio (FIFO)</dt><dd class="pf-num t-yellow"><Num :value="fRes.avgBefore" :hide="false" /></dd></div>
              <div><dt>Precio actual</dt><dd class="pf-num"><Num :value="fPos.price" :hide="false" /></dd></div>
            </dl>
          </div>
          <div class="row2">
            <label class="slide"><span class="lbl">Títulos a vender <b class="pf-num amt"><Num kind="num" :value="fRes.sold" :max-decimals="4" /></b><button type="button" class="link-btn" @click.prevent="ff.qty = fPos.shares">Todo</button></span>
              <input v-model.number="ff.qty" type="range" min="0" :max="fPos.shares" step="0.0001" aria-label="Títulos a vender" />
            </label>
            <label class="small"><span class="lbl">Precio de venta</span><span class="unit-in"><input v-model.number="ff.price" class="pf-input" type="number" min="0" step="0.01" inputmode="decimal" /> €</span></label>
            <label class="small xs"><span class="lbl">Comisión</span><span class="unit-in"><input v-model.number="ff.fee" class="pf-input" type="number" min="0" step="0.5" inputmode="decimal" /> €</span></label>
          </div>
        </div>

        <div class="pf-card block">
          <h2 class="h3"><template v-if="fRes.sold">Vendiendo <Num kind="num" :value="fRes.sold" :max-decimals="4" /> títulos {{ fRes.gain >= 0 ? 'ganarías' : 'perderías' }} <Num :value="Math.abs(fRes.gain)" :hide="false" /></template><template v-else>Elige cuántos títulos venderías</template></h2>
          <div class="kpis kpis-4">
            <div class="kpi"><p class="pf-overline">Valor de adquisición</p><p class="pf-num v"><Num :value="fRes.cost" :hide="false" /></p><p class="body-sm muted"><Num :value="fRes.unitCost" :hide="false" /> por título (FIFO)</p></div>
            <div class="kpi"><p class="pf-overline">Valor de transmisión</p><p class="pf-num v"><Num :value="fRes.proceeds" :hide="false" /></p><p class="body-sm muted">menos la comisión de venta</p></div>
            <div class="kpi"><p class="pf-overline">{{ fRes.gain >= 0 ? 'Ganancia' : 'Pérdida' }}</p><p class="pf-num v" :class="fRes.gain >= 0 ? 't-gain' : 't-loss'"><Num :value="fRes.gain" sign :hide="false" /></p><p class="body-sm muted">{{ fTax >= 0 ? 'IRPF estimado' : 'Ahorro en IRPF' }} <Num :value="Math.abs(fTax)" :hide="false" /></p></div>
            <div class="kpi hl"><p class="pf-overline">Precio medio de lo que te queda</p><p class="pf-num v t-yellow"><Num :value="fRes.restShares > 1e-4 ? fRes.avgAfter : null" :hide="false" /></p><p class="body-sm muted"><template v-if="fRes.restShares > 1e-4"><Num kind="num" :value="fRes.restShares" :max-decimals="4" /> títulos · antes <Num :value="fRes.avgBefore" :hide="false" /></template><template v-else>Lo vendes todo</template></p></div>
          </div>
          <p class="body-sm muted note"><Info :size="14" :stroke-width="1.75" /> Con tu precio medio de la cartera (<Num :value="fPos.avgCost" :hide="false" />) saldría <Num :value="fAvgGain" sign :hide="false" />, pero Hacienda usa FIFO: se venden primero los títulos más antiguos. El IRPF tiene en cuenta los <Num :value="d.yearGains" sign :hide="false" /> de ventas que ya llevas en {{ d.year }}.</p>
          <p v-if="fRes.gain < 0 && fRecent" class="body-sm warn"><TriangleAlert :size="14" :stroke-width="2" /> Compraste el {{ fdate(fPos.lastBuy) }}: con menos de dos meses entre la compra y la venta, esa pérdida no se podría compensar este año (regla de los dos meses). Tampoco si vuelves a comprar en los dos meses siguientes.</p>
          <Chart v-if="fChart" :options="fChart" />
          <p class="body-sm muted legend-line"><i class="sq" style="background: var(--chart-1)" /> Se vende entero &nbsp; <i class="sq" style="background: var(--chart-5)" /> Se vende en parte &nbsp; <i class="sq" style="background: var(--chart-6)" /> Se queda</p>
        </div>

        <div class="pf-card list-card">
          <div class="pad"><h2 class="h3">Lotes, del más antiguo al más nuevo</h2></div>
          <ul class="lots">
            <li v-for="(l, i) in fRes.lots" :key="i" :class="{ out: l.take <= 0 }">
              <DateTile :date="l.date" />
              <span class="lot-who">
                <span class="lot-main"><b class="pf-num">{{ sh(l.shares) }}</b> títulos a <b class="pf-num">{{ money(l.unit) }}</b></span>
                <span class="body-sm muted">{{ fdate(l.date) }}<template v-if="l.take > 0"> · vendes <b><Num kind="num" :value="l.take" :max-decimals="4" /></b><template v-if="l.rest > 1e-4">, te quedan <Num kind="num" :value="l.rest" :max-decimals="4" /></template></template><template v-else> · se queda</template></span>
                <span class="lot-bar"><span :style="{ width: `${(l.take / l.shares) * 100}%` }" /></span>
              </span>
              <span class="pf-num lot-g" :class="l.take <= 0 ? 'muted' : l.gain >= 0 ? 't-gain' : 't-loss'"><Num :value="l.take > 0 ? l.gain : null" sign :hide="false" /></span>
            </li>
          </ul>
          <p class="body-sm muted note pad"><Info :size="14" :stroke-width="1.75" /> El precio de cada lote incluye su comisión de compra. Es una estimación para decidir; el dato oficial es el informe fiscal del bróker.</p>
        </div>
      </template>

      <!-- ═══ INTERÉS COMPUESTO ═══ -->
      <template v-else-if="tab === 'interes'">
        <div class="pf-card form">
          <div class="ysrc">
            <span class="body-sm muted">Rentabilidad por dividendo de</span>
            <div class="pf-seg" role="group" aria-label="Rentabilidad por dividendo de">
              <button v-for="y in YSRC" :key="y[0]" type="button" :aria-pressed="Math.abs(ic.yieldPct - y[2]) < 0.005" @click="ic.yieldPct = y[2]">{{ y[1] }} · <Num kind="pct" :value="y[2]" :sign="false" /></button>
            </div>
            <span class="body-sm muted">bruta y prevista, como en Cartera y Dividendos; la retención se aplica aquí abajo</span>
            <div v-if="appr" class="appr" :title="appr.title">
              <span class="body-sm muted">Revalorización en el último año de</span>
              <div class="pf-seg info" aria-label="Revalorización en el último año">
                <span v-for="a in appr.items" :key="a[0]" class="chip">{{ a[0] }} · <Num kind="pct" :value="a[1]" :class="a[1] >= 0 ? 't-gain' : 't-loss'" /></span>
              </div>
              <span class="body-sm muted">solo precio, sin dividendos; a título informativo</span>
            </div>
          </div>
          <div class="fields f3">
            <label><span class="lbl">Capital inicial (€)</span><span class="unit-in"><input v-model.number="ic.capital" class="pf-input" type="number" min="0" step="100" inputmode="decimal" /></span></label>
            <label><span class="lbl">Aportación mensual (€)</span><span class="unit-in"><input v-model.number="ic.monthly" class="pf-input" type="number" min="0" step="10" inputmode="decimal" /></span></label>
            <label><span class="lbl">Años</span><span class="unit-in"><input v-model.number="ic.years" class="pf-input" type="number" min="1" max="60" step="1" inputmode="numeric" /></span></label>
            <label><span class="lbl">Rentabilidad por dividendo (%)</span><span class="unit-in"><input v-model.number="ic.yieldPct" class="pf-input" type="number" min="0" step="0.1" inputmode="decimal" /></span></label>
            <label><span class="lbl">Revalorización anual (%)</span><span class="unit-in"><input v-model.number="ic.growthPct" class="pf-input" type="number" step="0.1" inputmode="decimal" /></span></label>
            <label><span class="lbl">Retención de dividendos (%)</span><span class="unit-in"><input v-model.number="ic.taxPct" class="pf-input" type="number" min="0" max="100" step="1" inputmode="decimal" /></span></label>
            <label><span class="lbl">Subida anual de la aportación (%)</span><span class="unit-in"><input v-model.number="ic.raisePct" class="pf-input" type="number" step="0.5" inputmode="decimal" /></span></label>
            <label><span class="lbl">Inflación (%)</span><span class="unit-in"><input v-model.number="ic.inflationPct" class="pf-input" type="number" step="0.1" inputmode="decimal" /></span></label>
            <label class="check"><input v-model="ic.reinvest" type="checkbox" /> <span>Reinvertir los dividendos</span></label>
          </div>
        </div>

        <div class="pf-card block">
          <h2 class="h3">En <Num kind="num" :value="Number(ic.years) || 0" :decimals="0" /> {{ ic.years == 1 ? 'año' : 'años' }} tendrías <Num :value="icEnd.value" :decimals="0" :hide="false" /></h2>
          <div class="kpis kpis-4">
            <div class="kpi"><p class="pf-overline">De tu bolsillo</p><p class="pf-num v"><Num :value="icEnd.contributed" :decimals="0" :hide="false" /></p><p class="body-sm muted"><Num kind="pct" :value="icEnd.contributed / icEnd.value * 100" :decimals="0" :sign="false" /> del total</p></div>
            <div class="kpi"><p class="pf-overline">Lo que ha puesto el mercado</p><p class="pf-num v t-gain"><Num :value="icEnd.value - icEnd.contributed" :decimals="0" sign :hide="false" /></p><p class="body-sm muted"><Num :value="icEnd.growth" :decimals="0" :hide="false" /> revalorización · <Num :value="icEnd.divReinvested" :decimals="0" :hide="false" /> dividendos</p></div>
            <div class="kpi"><p class="pf-overline">Renta neta al final</p><p class="pf-num v"><Num :value="icEnd.monthlyIncome" :decimals="0" :hide="false" /><span class="per">/mes</span></p><p class="body-sm muted"><Num :value="icEnd.divYear" :decimals="0" :hide="false" /> netos el último año</p></div>
            <div class="kpi"><p class="pf-overline">En euros de hoy</p><p class="pf-num v"><Num :value="icEnd.real" :decimals="0" :hide="false" /></p><p class="body-sm muted">con una inflación del <Num kind="pct" :value="Number(ic.inflationPct) || 0" :decimals="1" :sign="false" /></p></div>
          </div>
          <p v-if="!ic.reinvest" class="body-sm muted note"><Info :size="14" :stroke-width="1.75" /> Sin reinvertir, cobrarías <Num :value="icEnd.divPaid" :decimals="0" :hide="false" /> en dividendos netos por el camino, que no están en el total.</p>
          <Chart :options="icChart" />
          <p v-if="icDouble" class="body-sm muted note"><Info :size="14" :stroke-width="1.75" /> A un <Num kind="pct" :value="(ic.yieldPct * (1 - ic.taxPct / 100)) + ic.growthPct" :decimals="1" :sign="false" /> al año (dividendo neto + revalorización), el dinero se duplica cada <Num kind="num" :value="icDouble" :decimals="0" /> años sin aportar nada (regla del 72). Mismo cálculo que tu hoja IC Calc: cada mes se aporta, se cobra el dividendo y el capital crece.</p>
        </div>

        <div class="pf-card list-card">
          <div class="pad"><h2 class="h3">Año a año</h2></div>
          <table class="pf-table ytab">
            <thead><tr><th>Año</th><th class="is-num">Capital</th><th class="is-num col-x">De tu bolsillo</th><th class="is-num">Dividendo neto</th><th class="is-num col-x">Renta al mes</th></tr></thead>
            <tbody><tr v-for="r in icRows.slice(1)" :key="r.year"><td class="pf-num">{{ r.year }}</td><td class="is-num"><Num :value="r.value" :decimals="0" :hide="false" /></td><td class="is-num col-x muted"><Num :value="r.contributed" :decimals="0" :hide="false" /></td><td class="is-num t-gain"><Num :value="r.divYear" :decimals="0" :hide="false" /></td><td class="is-num col-x"><Num :value="r.monthlyIncome" :decimals="0" :hide="false" /></td></tr></tbody>
          </table>
        </div>
      </template>

      <!-- ═══ OBJETIVO DE RENTA ═══ -->
      <template v-else-if="tab === 'objetivo'">
        <div class="pf-card form">
          <div class="ysrc">
            <span class="body-sm muted">Rentabilidad por dividendo de</span>
            <div class="pf-seg" role="group" aria-label="Rentabilidad por dividendo de">
              <button v-for="y in YSRC" :key="y[0]" type="button" :aria-pressed="Math.abs(ob.yieldPct - y[2]) < 0.005" @click="ob.yieldPct = y[2]">{{ y[1] }} · <Num kind="pct" :value="y[2]" :sign="false" /></button>
            </div>
            <span class="body-sm muted">bruta y prevista, como en Cartera y Dividendos; la retención se aplica aquí abajo</span>
            <div v-if="appr" class="appr" :title="appr.title">
              <span class="body-sm muted">Revalorización en el último año de</span>
              <div class="pf-seg info" aria-label="Revalorización en el último año">
                <span v-for="a in appr.items" :key="a[0]" class="chip">{{ a[0] }} · <Num kind="pct" :value="a[1]" :class="a[1] >= 0 ? 't-gain' : 't-loss'" /></span>
              </div>
              <span class="body-sm muted">solo precio, sin dividendos; a título informativo</span>
            </div>
          </div>
          <div class="fields f3">
            <label class="f-wide"><span class="lbl">Quiero cobrar al mes, neto (€)</span><span class="unit-in big-in"><input v-model.number="ob.target" class="pf-input" type="number" min="0" step="50" inputmode="decimal" /></span></label>
            <label><span class="lbl">Rentabilidad por dividendo (%)</span><span class="unit-in"><input v-model.number="ob.yieldPct" class="pf-input" type="number" min="0" step="0.1" inputmode="decimal" /></span></label>
            <label><span class="lbl">Retención de dividendos (%)</span><span class="unit-in"><input v-model.number="ob.taxPct" class="pf-input" type="number" min="0" max="100" step="1" inputmode="decimal" /></span></label>
            <label><span class="lbl">Revalorización anual (%)</span><span class="unit-in"><input v-model.number="ob.growthPct" class="pf-input" type="number" step="0.1" inputmode="decimal" /></span></label>
            <label><span class="lbl">Capital de hoy (€)</span><span class="unit-in"><input v-model.number="ob.capital" class="pf-input" type="number" min="0" step="100" inputmode="decimal" /></span></label>
            <label><span class="lbl">Aportación mensual (€)</span><span class="unit-in"><input v-model.number="ob.monthly" class="pf-input" type="number" min="0" step="10" inputmode="decimal" /></span></label>
            <label><span class="lbl">Años para llegar</span><span class="unit-in"><input v-model.number="ob.years" class="pf-input" type="number" min="1" max="60" step="1" inputmode="numeric" /></span></label>
          </div>
        </div>

        <div class="pf-card block">
          <h2 class="h3">
            <template v-if="!isFinite(obNeed)">Pon una rentabilidad por dividendo para calcularlo</template>
            <template v-else-if="obMonths === 0">Ya lo tienes: tu cartera daría <Num :value="obNow" :decimals="0" :hide="false" /> al mes</template>
            <template v-else-if="obMonths == null">Con <Num :value="obIn.monthly" :decimals="0" :hide="false" /> al mes no llegas en 60 años</template>
            <template v-else>Con <Num :value="obIn.monthly" :decimals="0" :hide="false" /> al mes cobrarías <Num :value="obIn.target" :decimals="0" :hide="false" /> netos al mes en <Num kind="num" :value="Math.floor(obMonths / 12)" :decimals="0" /> años<template v-if="obMonths % 12"> y <Num kind="num" :value="obMonths % 12" :decimals="0" /> {{ obMonths % 12 === 1 ? 'mes' : 'meses' }}</template></template>
          </h2>
          <div class="kpis kpis-4">
            <div class="kpi hl"><p class="pf-overline">Capital necesario</p><p class="pf-num v"><Num :value="isFinite(obNeed) ? obNeed : null" :decimals="0" :hide="false" /></p><p class="body-sm muted">al <Num kind="pct" :value="Number(ob.yieldPct) || 0" :decimals="1" :sign="false" /> con un <Num kind="pct" :value="Number(ob.taxPct) || 0" :decimals="0" :sign="false" /> de retención</p></div>
            <div class="kpi"><p class="pf-overline">Hoy cobrarías</p><p class="pf-num v"><Num :value="obNow" :decimals="0" :hide="false" /><span class="per">/mes</span></p><p class="body-sm muted">el <Num kind="pct" :value="ob.target ? Math.min(100, obNow / ob.target * 100) : 0" :decimals="0" :sign="false" /> del objetivo</p></div>
            <div class="kpi"><p class="pf-overline">Con tu aportación</p><p class="pf-num v"><template v-if="obMonths === 0">Ya</template><template v-else-if="obMonths == null">+60 años</template><template v-else><Num kind="num" :value="Math.floor(obMonths / 12)" :decimals="0" /><span class="per">a</span> <Num kind="num" :value="obMonths % 12" :decimals="0" /><span class="per">m</span></template></p><p class="body-sm muted">{{ obMonths ? inYear(obMonths) : '' }}</p></div>
            <div class="kpi"><p class="pf-overline">Para llegar en <Num kind="num" :value="Number(ob.years) || 0" :decimals="0" /> años</p><p class="pf-num v"><Num :value="obMonthly" :decimals="0" :hide="false" /><span class="per">/mes</span></p><p class="body-sm muted"><template v-if="obMonthly != null && obMonthly > ob.monthly"><Num :value="obMonthly - ob.monthly" :decimals="0" :hide="false" /> más que ahora</template><template v-else>te sobra con lo que aportas</template></p></div>
          </div>
          <Chart v-if="obChart" :options="obChart" />
          <p class="body-sm muted note"><Info :size="14" :stroke-width="1.75" /> Renta neta que daría la cartera cada año si reinviertes los dividendos hasta llegar. Sin inflación: <Num :value="ob.target" :decimals="0" :hide="false" /> dentro de 20 años comprarán menos que hoy.</p>
        </div>
      </template>
    </template>
    <LogoLoader v-else />
  </section>
</template>

<style scoped>
.sims { display: flex; flex-direction: column; gap: var(--space-4); }
.page-title { margin-bottom: var(--space-2); }
.toolbar { max-width: 100%; overflow-x: auto; }
.toolbar .pf-seg button { white-space: nowrap; flex: none; }
.form { display: flex; flex-direction: column; gap: var(--space-4); position: relative; }
.upd-tag { position: absolute; top: var(--space-3); right: var(--space-4); }
@media (max-width: 1099px) { .upd-tag { position: static; align-self: flex-end; margin-bottom: calc(var(--space-2) * -1); } }
@media (max-width: 699px) { .upd-tag { align-self: flex-start; white-space: normal; } }
.asset-pick { display: flex; align-items: flex-end; gap: var(--space-3); }
.grow { flex: 1; min-width: 0; }
.grow .pfs { width: 100%; }
label { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.lbl { font-size: 13px; line-height: 16px; font-weight: 500; color: var(--ink); }
.ysrc { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3); padding-bottom: var(--space-4); margin-bottom: var(--space-1); border-bottom: 1px solid var(--line); }
.ysrc .pf-seg { max-width: 100%; overflow-x: auto; }
.appr { flex-basis: 100%; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3); }
/* Etiquetas informativas: mismo aspecto que los botones de al lado, pero sin acción */
.pf-seg.info .chip { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; line-height: 16px; font-weight: 500; height: 30px; padding: 0 var(--space-3); border-radius: 9px; color: var(--ink-muted); white-space: nowrap; cursor: default; }
.ysrc .pf-seg button { white-space: nowrap; flex: none; }
@media (max-width: 699px) { .ysrc .pf-seg { width: 100%; } .pf-seg.info .chip { flex: 1 1 0; justify-content: center; text-align: center; white-space: normal; flex-wrap: wrap; height: auto; min-height: 30px; padding-top: 6px; padding-bottom: 6px; line-height: 1.3; } .ysrc .pf-seg button { flex: 1 1 0; white-space: normal; height: auto; min-height: 30px; padding-top: 6px; padding-bottom: 6px; line-height: 1.3; } }
.hint { font-size: 12px; color: var(--ink-subtle); white-space: nowrap; }
.facts { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--space-3) var(--space-5); margin: 0; }
.row1 { display: grid; grid-template-columns: 1fr; gap: var(--space-4); padding-bottom: var(--space-4); border-bottom: 1px solid var(--line); }
.row2 { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-4); align-items: end; }
.slide { grid-column: 1 / -1; }
.slide input[type=range] { width: 100%; height: 40px; margin: 0; accent-color: var(--accent); }
.slide .lbl { display: flex; align-items: baseline; gap: var(--space-2); }
.amt { font-size: 15px; color: var(--accent); font-weight: 600; }
.link-btn { margin-left: auto; background: none; border: 0; padding: 0; color: var(--accent); font: inherit; font-size: 13px; cursor: pointer; }
.facts dt { font-size: 12px; color: var(--ink-subtle); }
.facts dd { margin: 2px 0 0; font-size: 16px; }
.fields { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-4); }
.f-wide { grid-column: 1 / -1; }
.unit-in { display: flex; align-items: center; gap: 6px; color: var(--ink-muted); font-size: 14px; }
.unit-in .pf-input { width: 100%; min-width: 0; font-family: var(--font-mono); }
.big-in .pf-input { height: 48px; font-size: 20px; }
.range-row { display: flex; align-items: center; gap: var(--space-3); }
.range-row input[type=range] { flex: 1; min-width: 0; accent-color: var(--accent); }
.range-row .unit-in { flex: 0 0 140px; }
.yrs { min-width: 28px; text-align: right; font-size: 16px; }
.check { flex-direction: row; align-items: center; gap: var(--space-2); font-size: 14px; align-self: end; height: 40px; }
.check input { accent-color: var(--accent); width: 18px; height: 18px; }
.block { display: flex; flex-direction: column; gap: var(--space-3); }
.block .h3, .block p { margin: 0; }
.kpis { display: grid; grid-template-columns: 1fr; gap: var(--space-3); }
.kpi { padding: var(--space-4); border-radius: var(--radius-lg); background: var(--surface-sunken); border: 1px solid var(--line); display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.kpi.hl { border-color: color-mix(in srgb, var(--brand-violet) 45%, var(--line)); }
.kpi .v { font-size: 24px; line-height: 32px; font-weight: 600; color: var(--ink); }
.per { font-size: 14px; font-weight: 400; color: var(--ink-muted); margin-left: 2px; }
.note, .warn { display: block; }
.note svg, .warn svg { display: inline-block; vertical-align: -2px; margin-right: 6px; }
.warn { color: var(--chart-2); }
.t-gain { color: var(--gain); } .t-loss { color: var(--loss); } .t-yellow { color: var(--chart-yellow); }
.legend-line { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.sq { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 4px; }
.list-card { padding: var(--space-2) 0; overflow: hidden; }
.pad { padding: var(--space-3) var(--space-4); }
.pad .h3 { margin: 0; }
.tbl-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-2); }
.step-in { display: inline-flex; align-items: center; gap: 6px; }
.pf-input.mini { width: 72px; height: 32px; font-family: var(--font-mono); }
.ptab tbody tr { cursor: pointer; }
.ptab tr.best td { background: color-mix(in srgb, var(--gain) 9%, transparent); }
.ptab tr.sel td { box-shadow: inset 0 1px 0 var(--accent), inset 0 -1px 0 var(--accent); }
.star { vertical-align: -2px; margin-right: 6px; }
.lots { list-style: none; margin: 0; padding: 0; }
.lots li { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; gap: var(--space-3); align-items: center; padding: var(--space-3) var(--space-4); border-top: 1px solid var(--line); }
.lots li.out { opacity: .6; }
.lot-who { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.lot-main { font-size: 15px; }
.lot-bar { display: block; height: 4px; border-radius: 4px; background: var(--surface-sunken); overflow: hidden; margin-top: 2px; }
.lot-bar span { display: block; height: 100%; background: var(--chart-1); transition: width .3s ease; }
.lot-g { white-space: nowrap; }
.empty { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-3); }
@media (min-width: 700px) {
  .facts { grid-template-columns: repeat(4, minmax(0, auto)); justify-content: start; column-gap: var(--space-8); }
  .row2 { grid-template-columns: minmax(0, 1fr) 150px 110px; }
  .slide { grid-column: auto; }
  .fields { grid-template-columns: 2fr 1fr 1fr; }
  /* Interés compuesto y Objetivo: campos ajustados a su contenido, seguidos en fila */
  .fields.f3 { display: flex; flex-wrap: wrap; align-items: flex-start; gap: var(--space-4) var(--space-6); }
  .fields.f3 > label { flex: 0 0 auto; width: 112px; }
  .fields.f3 > label.yrs-field { width: auto; }
  .fields.f3 > label.check { width: auto; }
  .fields.f3 > label:has(.big-in) { width: 160px; }
  /* Etiquetas en hasta dos líneas, pegadas al campo, para que todos los campos queden alineados */
  .fields.f3 .lbl { min-height: 32px; display: flex; align-items: flex-end; line-height: 16px; }
  .fields.f3 .unit-in .pf-input { width: 112px; }
  .fields.f3 .big-in .pf-input { width: 160px; }
  .fields.f3 .yrs-field .range-row { height: 40px; }
  .fields.f3 .yrs-field input[type=range] { flex: none; width: 170px; }
  .fields.f3 .check { align-self: flex-end; height: 40px; }
  .kpis { grid-template-columns: repeat(3, 1fr); }
  .kpis-4 { grid-template-columns: repeat(2, 1fr); }
}
@media (min-width: 1100px) { .kpis-4 { grid-template-columns: repeat(4, 1fr); } .row1 { grid-template-columns: minmax(260px, 380px) 1fr; align-items: end; gap: var(--space-8); } .facts { padding-bottom: 6px; } }
@media (max-width: 699px) {
  .col-x { display: none; }
  .fields .f-wide .range-row { flex-wrap: wrap; }
  .f-wide .range-row input[type=range] { flex: 1 1 100%; }
  .range-row .unit-in { flex: 1 1 120px; }
  .kpis { grid-template-columns: 1fr 1fr; gap: var(--space-2); }
  .kpi { padding: var(--space-3); }
  .kpi .v { font-size: 19px; line-height: 26px; }
}
</style>
