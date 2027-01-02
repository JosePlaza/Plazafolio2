<script setup>
// Evolución diaria del valor de la cartera (sin Bitcoin) con segmentos por periodo: mes, trimestre, semestre o año.
// La rentabilidad de cada segmento es la del índice TTWROR, que descuenta lo que aportas o retiras.
import { ref, computed, watch } from 'vue'
import Highcharts from '../lib/highcharts'
import { Chart } from 'highcharts-vue'
import { css, eur, brandGradient } from '../lib/format'
import Num from './Num.vue'

const props = defineProps({ history: { type: Array, default: () => [] } })
const PERIODS = ['1M', '1Q', '6M', '1A', 'MAX']
const MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
const KEY = {
  '1M': (d) => d.slice(0, 7),
  '1Q': (d) => `${d.slice(0, 4)}-Q${Math.ceil(+d.slice(5, 7) / 3)}`,
  '6M': (d) => `${d.slice(0, 4)}-S${+d.slice(5, 7) <= 6 ? 1 : 2}`,
  '1A': (d) => d.slice(0, 4),
  MAX: (d) => d.slice(0, 4),
}
const LABEL = (k) => (/^\d{4}-\d{2}$/.test(k) ? `${MES[+k.slice(5) - 1]} ${k.slice(0, 4)}` : /-Q/.test(k) ? `${k.slice(5)} ${k.slice(0, 4)}` : /-S/.test(k) ? `${k.slice(5)} ${k.slice(0, 4)}` : k)

const period = ref((() => { try { return localStorage.getItem('pf-evo-period') || '1Q' } catch { return '1Q' } })())
const sel = ref(null)
const setPeriod = (p) => { period.value = p; sel.value = null; try { localStorage.setItem('pf-evo-period', p) } catch {} }

const pts = computed(() => props.history.map(([date, value, index, contributed]) => ({ date, value, index, contributed })))

// Segmentos del periodo elegido, del más reciente al más antiguo
const segments = computed(() => {
  const key = KEY[period.value], groups = []
  for (const p of pts.value) {
    const k = key(p.date)
    if (groups.at(-1)?.key !== k) groups.push({ key: k, points: [] })
    groups.at(-1).points.push(p)
  }
  return groups.map((g, i) => {
    const prev = i ? groups[i - 1].points.at(-1) : null
    const start = prev ?? g.points[0], end = g.points.at(-1)
    const contributed = end.contributed - start.contributed
    return { key: g.key, label: LABEL(g.key), points: prev ? [prev, ...g.points] : g.points, end, start, current: i === groups.length - 1,
      ret: start.index ? (end.index / start.index - 1) * 100 : null, change: end.value - start.value, contributed, gain: end.value - start.value - contributed }
  }).reverse()
})
watch(period, () => { sel.value = null })

const isMax = computed(() => period.value === 'MAX')
const active = computed(() => {
  if (isMax.value) {
    const all = pts.value, start = all[0], end = all.at(-1)
    if (!end) return null
    const contributed = end.contributed - start.contributed
    return { label: 'Todo el histórico', points: all, end, current: true, ret: (end.index / start.index - 1) * 100, change: end.value - start.value, contributed, gain: end.value - start.value - contributed }
  }
  return segments.value.find((s) => s.key === sel.value) ?? rolling.value ?? segments.value[0] ?? null
})
// Vista por defecto de 1M/1Q/6M/1A: los últimos N meses hasta hoy (el segmento natural en curso puede llevar solo unos días)
const SPAN = { '1M': 1, '1Q': 3, '6M': 6, '1A': 12 }
const RLABEL = { '1M': 'Último mes', '1Q': 'Últimos 3 meses', '6M': 'Últimos 6 meses', '1A': 'Último año' }
const rolling = computed(() => {
  if (isMax.value) return null
  const all = pts.value, end = all.at(-1)
  if (!end) return null
  const d = new Date(`${end.date}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - SPAN[period.value])
  const target = d.toISOString().slice(0, 10)
  let i = all.findIndex((p) => p.date > target); if (i < 0) i = all.length - 1
  const points = all.slice(Math.max(0, i - 1)), start = points[0]
  const contributed = end.contributed - start.contributed
  return { key: 'rolling', label: RLABEL[period.value], points, start, end, rolling: true,
    ret: start.index ? (end.index / start.index - 1) * 100 : null, change: end.value - start.value, contributed, gain: end.value - start.value - contributed }
})
const items = computed(() => (rolling.value ? [rolling.value, ...segments.value] : segments.value))
// En MAX, pulsar un año lo abre en 1A
const pick = (s) => { if (isMax.value) { setPeriod('1A'); sel.value = s.key } else sel.value = s.key }

const options = computed(() => {
  const a = active.value, x = (d) => Date.parse(d)
  const days = a ? a.points.length : 0
  // Eje centrado en el valor: la línea de aportado no lo aplasta (solo se ve si cae dentro del rango)
  const vals = a ? a.points.map((p) => p.value) : [0]
  const lo = Math.min(...vals), hi = Math.max(...vals), pad = Math.max((hi - lo) * 0.12, hi * 0.01)
  return {
    chart: { backgroundColor: 'transparent', height: 300, spacing: [8, 0, 0, 0], style: { fontFamily: css('font-sans') } },
    title: { text: null }, credits: { enabled: false }, legend: { enabled: false }, accessibility: { enabled: false },
    xAxis: { type: 'datetime', lineColor: css('line'), tickColor: 'transparent', crosshair: { color: css('line') },
      labels: { style: { color: css('ink-subtle'), fontSize: '11px', fontFamily: css('font-mono') }, format: days > 200 ? '{value:%b %y}' : '{value:%e %b}' } },
    yAxis: { opposite: true, title: { text: null }, min: lo - pad, max: hi + pad, startOnTick: false, endOnTick: false, gridLineColor: css('line'), labels: { style: { color: css('ink-subtle'), fontSize: '11px', fontFamily: css('font-mono') }, formatter() { return eur(this.value, { decimals: 0 }) } } },
    tooltip: { shared: true, backgroundColor: css('surface-raised'), borderColor: css('line'), style: { color: css('ink') }, xDateFormat: '%A %e %b %Y',
      pointFormatter() { return `<span style="color:${this.series.name === 'Aportado' ? css('ink-subtle') : css('brand-magenta')}">●</span> ${this.series.name}: <b>${eur(this.y)}</b><br>` } },
    plotOptions: { series: { marker: { enabled: false }, animation: { duration: 400 }, states: { hover: { lineWidthPlus: 0 } } } },
    series: a ? [
      { type: 'area', name: 'Valor', data: a.points.map((p) => [x(p.date), p.value]), color: brandGradient(), lineWidth: 2.5, threshold: null,
        fillColor: { linearGradient: { x1: 0, y1: 0, x2: 0, y2: 1 }, stops: [[0, Highcharts.color(css('brand-magenta')).setOpacity(0.18).get()], [1, 'rgba(0,0,0,0)']] } },
      { type: 'line', name: 'Aportado', data: a.points.map((p) => [x(p.date), p.contributed]), color: css('ink-subtle'), dashStyle: 'ShortDash', lineWidth: 1.25 },
    ] : [],
  }
})
const tone = (v) => (v == null ? '' : v >= 0 ? 't-gain' : 't-loss')
</script>

<template>
  <div class="pf-card evo">
    <div class="head">
      <div class="title">
        <p class="pf-overline">Evolución · {{ active?.label }}<template v-if="active?.current && !isMax && !active?.rolling"> · en curso</template></p>
        <p class="value pf-num"><Num :value="active?.end.value" /></p>
        <p class="meta body-sm">
          <span class="pf-num" :class="tone(active?.ret)"><Num kind="pct" :value="active?.ret" /></span>
          <span class="muted"> rentabilidad · </span>
          <span class="pf-num" :class="tone(active?.gain)"><Num :value="active?.gain" sign :decimals="0" /></span>
          <span class="muted"> del mercado · <Num :value="Math.abs(active?.contributed ?? 0)" :decimals="0" /> {{ (active?.contributed ?? 0) < 0 ? 'retirados' : 'aportados' }}</span>
        </p>
      </div>
      <div class="pf-seg" role="group" aria-label="Periodo">
        <button v-for="p in PERIODS" :key="p" type="button" :aria-pressed="period === p" @click="setPeriod(p)">{{ p }}</button>
      </div>
    </div>

    <div class="body">
      <div class="chart"><Chart :options="options" /></div>
      <ul class="segs" :aria-label="isMax ? 'Años' : 'Periodos anteriores'">
        <li v-for="s in items" :key="s.key" :class="{ first: s.rolling }">
          <button type="button" :class="{ on: !isMax && active?.key === s.key }" :aria-pressed="!isMax && active?.key === s.key" @click="pick(s)">
            <span class="row1"><span class="lbl">{{ s.label }}<small v-if="s.current" class="muted"> · en curso</small></span><span class="pf-num ret" :class="tone(s.ret)"><Num kind="pct" :value="s.ret" /></span></span>
            <span class="row2"><span class="pf-num">{{ s.rolling || s.current ? 'vale' : 'valía' }} <Num :value="s.end.value" :decimals="0" /></span><span class="pf-num" :class="tone(s.gain)"><Num :value="s.gain" sign :decimals="0" /> mercado</span></span>
            <span class="row3 muted">{{ s.contributed < 0 ? 'retirado' : 'aportado' }} <Num :value="Math.abs(s.contributed)" :decimals="0" /></span>
          </button>
        </li>
      </ul>
    </div>
    <p class="note body-sm muted">Valor diario de lo que tienes en el bróker (acciones, fondos y efectivo), sin Bitcoin. La rentabilidad descuenta lo que aportas o retiras; «mercado» es lo que ha cambiado el valor sin contar tus aportaciones.</p>
  </div>
</template>

<style scoped>
.evo { display: flex; flex-direction: column; gap: var(--space-3); }
.head { display: flex; justify-content: space-between; align-items: flex-start; gap: var(--space-3); flex-wrap: wrap; }
.title p { margin: 0; }
.value { font-size: 28px; line-height: 34px; font-weight: 500; letter-spacing: -.02em; }
.meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 4px; }
.body { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: var(--space-4); align-items: stretch; }
.chart { min-width: 0; }
.segs { list-style: none; margin: 0; padding: 0 var(--space-1) 0 0; max-height: 300px; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; scrollbar-width: thin; }
.segs button { width: 100%; display: flex; flex-direction: column; gap: 2px; padding: var(--space-2) var(--space-3); border: 1px solid transparent; border-radius: var(--radius-md); background: transparent; color: var(--ink); font: inherit; text-align: left; cursor: pointer; }
.segs button:hover { background: var(--surface-sunken); }
.segs button.on { background: var(--surface-sunken); border-color: color-mix(in srgb, var(--brand-violet) 50%, var(--line)); }
.row1, .row2 { display: flex; justify-content: space-between; align-items: baseline; gap: var(--space-2); }
.lbl { font-weight: 600; font-size: 14px; }
.ret { font-size: 14px; font-weight: 500; }
.row2 { font-size: 12px; color: var(--ink-muted); }
.row2 > span { white-space: nowrap; }
.row3 { font-size: 11px; }
.segs li.first { padding-bottom: 4px; margin-bottom: 2px; border-bottom: 1px solid var(--line); }
.t-gain { color: var(--gain); } .t-loss { color: var(--loss); }
.note { margin: 0; }
@media (max-width: 899px) {
  .body { grid-template-columns: 1fr; }
  .segs { max-height: 264px; }
}
</style>
