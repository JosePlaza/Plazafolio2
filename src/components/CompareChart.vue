<script setup>
// Dos líneas en el mismo eje: tu cartera (acento) frente al MSCI World (gris). Modo «returns» en base 100, modo «drawdown» en % bajo máximos
import { computed } from 'vue'
import '../lib/highcharts'
import { Chart } from 'highcharts-vue'
import { css, brandGradient } from '../lib/format'

const props = defineProps({ points: Array, mode: { type: String, default: 'returns' }, benchName: { type: String, default: 'MSCI World' } })
const n1 = (v) => v.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const options = computed(() => {
  const dd = props.mode === 'drawdown'
  const axis = { style: { color: css('ink-subtle'), fontSize: '11px', fontFamily: css('font-mono') } }
  const x = (d) => Date.parse(d)
  return {
    chart: { backgroundColor: 'transparent', height: 260, spacing: [8, 0, 0, 0], style: { fontFamily: css('font-sans') } },
    title: { text: null }, credits: { enabled: false }, legend: { enabled: false }, accessibility: { enabled: false },
    xAxis: { type: 'datetime', lineColor: css('line'), tickColor: 'transparent', labels: { ...axis, format: '{value:%b %y}' } },
    yAxis: { opposite: true, title: { text: null }, gridLineColor: css('line'), max: dd ? 0 : undefined,
      labels: { ...axis, formatter() { return dd ? `${n1(this.value)} %` : n1(this.value) } },
      plotLines: dd ? [] : [{ value: 100, color: css('line-strong'), width: 1, zIndex: 1 }] },
    tooltip: { shared: true, backgroundColor: css('surface-raised'), borderColor: css('line'), style: { color: css('ink') }, xDateFormat: '%d %b %Y',
      pointFormatter() { return `<span style="color:${typeof this.color === 'string' ? this.color : css('brand-magenta')}">●</span> ${this.series.name}: <b>${dd ? n1(this.y) + ' %' : n1(this.y) + ' (' + (this.y >= 100 ? '+' : '') + n1(this.y - 100) + ' %)'}</b><br>` } },
    plotOptions: { series: { marker: { enabled: false }, animation: false, lineWidth: 2 } },
    series: [
      { type: 'line', name: props.benchName, data: props.points.map((p) => [x(p.date), p.bench]), color: css('ink-subtle'), lineWidth: 1.5 },
      dd
        ? { type: 'area', name: 'Tu cartera', data: props.points.map((p) => [x(p.date), p.mine]), color: css('loss'), fillColor: css('loss-soft'), threshold: 0 }
        : { type: 'line', name: 'Tu cartera', data: props.points.map((p) => [x(p.date), p.mine]), color: brandGradient(), lineWidth: 2.5, zIndex: 2 },
    ],
  }
})
</script>

<template>
  <Chart :options="options" />
</template>
