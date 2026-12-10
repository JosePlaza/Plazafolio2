<script setup>
// Precio entre la banda barata (yield alto) y la banda cara (yield bajo) de Geraldine Weiss, últimos 5 años
import { computed } from 'vue'
import '../lib/highcharts'
import { Chart } from 'highcharts-vue'
import { css } from '../lib/format'

const props = defineProps({ bands: Array, currency: String })
const money = (v) => `${v.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${props.currency === 'EUR' || !props.currency ? '€' : props.currency}`
const options = computed(() => {
  const x = (d) => Date.parse(d)
  const axis = { style: { color: css('ink-subtle'), fontSize: '11px', fontFamily: css('font-mono') } }
  return {
    chart: { backgroundColor: 'transparent', height: 240, spacing: [8, 0, 0, 0], style: { fontFamily: css('font-sans') } },
    title: { text: null }, credits: { enabled: false }, legend: { enabled: false }, accessibility: { enabled: false },
    xAxis: { type: 'datetime', lineColor: css('line'), tickColor: 'transparent', labels: { ...axis, format: '{value:%Y}' } },
    yAxis: { opposite: true, title: { text: null }, gridLineColor: css('line'), labels: { ...axis } },
    tooltip: { shared: true, backgroundColor: css('surface-raised'), borderColor: css('line'), style: { color: css('ink') }, xDateFormat: '%d %b %Y',
      pointFormatter() { return `<span style="color:${this.color}">●</span> ${this.series.name}: <b>${money(this.y)}</b><br>` } },
    plotOptions: { series: { marker: { enabled: false }, animation: false } },
    series: [
      { type: 'line', name: 'Banda cara', data: props.bands.map((b) => [x(b[0]), b[3]]), color: css('loss'), dashStyle: 'ShortDash', lineWidth: 1.5, step: 'left' },
      { type: 'line', name: 'Banda barata', data: props.bands.map((b) => [x(b[0]), b[2]]), color: css('gain'), dashStyle: 'ShortDash', lineWidth: 1.5, step: 'left' },
      { type: 'line', name: 'Precio', data: props.bands.map((b) => [x(b[0]), b[1]]), color: css('chart-1'), lineWidth: 2 },
    ],
  }
})
</script>

<template>
  <Chart :options="options" />
</template>
