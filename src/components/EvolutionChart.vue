<script setup>
// Patrimonio frente a dinero aportado: el hueco entre las dos líneas es lo que ha puesto el mercado
import { computed } from 'vue'
import '../lib/highcharts'
import { Chart } from 'highcharts-vue'
import { css, eur } from '../lib/format'

const props = defineProps({ series: Array })
const options = computed(() => {
  const x = (d) => Date.parse(d)
  return {
    chart: { backgroundColor: 'transparent', height: 260, spacing: [8, 0, 0, 0], style: { fontFamily: css('font-sans') } },
    title: { text: null }, credits: { enabled: false }, legend: { enabled: false }, accessibility: { enabled: false },
    xAxis: { type: 'datetime', lineColor: css('line'), tickColor: 'transparent', labels: { style: { color: css('ink-subtle'), fontSize: '11px', fontFamily: css('font-mono') }, format: '{value:%b %y}' } },
    yAxis: { opposite: true, title: { text: null }, gridLineColor: css('line'), labels: { style: { color: css('ink-subtle'), fontSize: '11px', fontFamily: css('font-mono') }, formatter() { return eur(this.value, { decimals: 0 }) } } },
    tooltip: { shared: true, backgroundColor: css('surface-raised'), borderColor: css('line'), style: { color: css('ink') }, xDateFormat: '%d %b %Y',
      pointFormatter() { return `<span style="color:${this.color}">●</span> ${this.series.name}: <b>${eur(this.y)}</b><br>` } },
    plotOptions: { series: { marker: { enabled: false }, animation: false } },
    series: [
      { type: 'areaspline', name: 'Patrimonio', data: props.series.map((p) => [x(p.date), p.value]), color: css('chart-1'), lineWidth: 2,
        fillColor: { linearGradient: { x1: 0, y1: 0, x2: 0, y2: 1 }, stops: [[0, css('accent-soft')], [1, 'rgba(0,0,0,0)']] } },
      { type: 'line', name: 'Aportado', data: props.series.map((p) => [x(p.date), p.contributed]), color: css('ink-subtle'), dashStyle: 'ShortDash', lineWidth: 1.5 },
    ],
  }
})
</script>

<template>
  <Chart :options="options" />
</template>
