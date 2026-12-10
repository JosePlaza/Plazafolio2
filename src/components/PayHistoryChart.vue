<script setup>
// Historial: columnas con lo cobrado cada día y una línea con el total acumulado
import { computed } from 'vue'
import '../lib/highcharts'
import { Chart } from 'highcharts-vue'
import { css, eur } from '../lib/format'

const props = defineProps({ history: Array })
const options = computed(() => {
  const axis = { style: { color: css('ink-subtle'), fontSize: '11px', fontFamily: css('font-mono') } }
  const byDay = new Map()
  for (const p of props.history) byDay.set(p.date, (byDay.get(p.date) ?? 0) + p.net)
  const days = [...byDay].sort((a, b) => a[0].localeCompare(b[0]))
  let acc = 0
  const cum = days.map(([d, v]) => { acc += v; return [Date.parse(d), Math.round(acc * 100) / 100] })
  return {
    chart: { backgroundColor: 'transparent', height: 300, spacing: [8, 0, 0, 0], style: { fontFamily: css('font-sans') } },
    title: { text: null }, credits: { enabled: false }, legend: { enabled: false }, accessibility: { enabled: false },
    xAxis: { type: 'datetime', lineColor: css('line'), tickColor: 'transparent', labels: { ...axis, format: '{value:%b %y}' } },
    yAxis: [
      { title: { text: null }, gridLineColor: css('line'), labels: { ...axis, formatter() { return eur(this.value, { decimals: 0 }) } } },
      { opposite: true, title: { text: null }, gridLineWidth: 0, labels: { ...axis, formatter() { return eur(this.value, { decimals: 0 }) } } },
    ],
    tooltip: { shared: true, backgroundColor: css('surface-raised'), borderColor: css('line'), style: { color: css('ink') }, xDateFormat: '%d %b %Y',
      pointFormatter() { return `<span style="color:${typeof this.color === 'string' ? this.color : css('brand-magenta')}">●</span> ${this.series.name}: <b>${eur(this.y)}</b><br>` } },
    plotOptions: { series: { animation: false, marker: { enabled: false } }, column: { borderWidth: 0, borderRadius: 2, pointWidth: 4 } },
    series: [
      { type: 'column', name: 'Cobrado ese día', data: days.map(([d, v]) => [Date.parse(d), Math.round(v * 100) / 100]), color: css('chart-green'), zIndex: 1 },
      { type: 'line', name: 'Acumulado', yAxis: 1, data: cum, color: { linearGradient: { x1: 0, y1: 0, x2: 1, y2: 0 }, stops: [[0, css('brand-orange')], [0.25, css('brand-coral')], [0.5, css('brand-magenta')], [0.75, css('brand-violet')], [1, css('brand-blue')]] }, lineWidth: 2.5, step: 'left', zIndex: 3 },
    ],
  }
})
</script>

<template>
  <Chart :options="options" />
</template>
