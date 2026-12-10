<script setup>
// Abanico prudente–optimista con el escenario base, la meta y el objetivo de EL PLAN dibujados
import { computed } from 'vue'
import Highcharts from '../lib/highcharts'
import 'highcharts/highcharts-more'
import { Chart } from 'highcharts-vue'
import { css, eur, brandGradient } from '../lib/format'

const props = defineProps({ projection: Array, goal: Number, planTarget: Number })
const options = computed(() => {
  const by = Object.fromEntries(props.projection.map((s) => [s.name, s]))
  const x = (m) => Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1, 1)
  const axis = { style: { color: css('ink-subtle'), fontSize: '11px', fontFamily: css('font-mono') } }
  const k = (v) => (v >= 1e6 ? `${(v / 1e6).toLocaleString('es-ES', { maximumFractionDigits: 1 })} M€` : `${Math.round(v / 1000)} k€`)
  const hit = by.base.goalDate
  return {
    chart: { backgroundColor: 'transparent', height: 280, spacing: [8, 0, 0, 0], style: { fontFamily: css('font-sans') } },
    title: { text: null }, credits: { enabled: false }, legend: { enabled: false }, accessibility: { enabled: false },
    xAxis: { type: 'datetime', lineColor: css('line'), tickColor: 'transparent', labels: { ...axis, format: '{value:%Y}' } },
    yAxis: { opposite: true, softMax: props.planTarget * 1.05, title: { text: null }, gridLineColor: css('line'), labels: { ...axis, formatter() { return k(this.value) } },
      plotLines: [
        { value: props.goal, color: css('accent'), width: 1.5, dashStyle: 'Dash', zIndex: 3, label: { text: `Meta ${eur(props.goal, { decimals: 0, hide: false })}`, align: 'left', x: 4, y: -6, style: { color: css('accent'), fontSize: '11px' } } },
        { value: props.planTarget, color: css('ink-subtle'), width: 1, dashStyle: 'ShortDot', zIndex: 3, label: { text: `EL PLAN · ${eur(props.planTarget, { decimals: 0, hide: false })} a los 67`, align: 'left', x: 4, y: -6, style: { color: css('ink-subtle'), fontSize: '11px' } } },
      ] },
    tooltip: { shared: true, backgroundColor: css('surface-raised'), borderColor: css('line'), style: { color: css('ink') }, xDateFormat: '%b %Y',
      pointFormatter() { return this.low != null ? `<span style="color:${css('chart-1')}">●</span> Entre ${eur(this.low, { decimals: 0 })} y ${eur(this.high, { decimals: 0 })}<br>` : `<span style="color:${typeof this.color === 'string' ? this.color : css('brand-magenta')}">●</span> ${this.series.name}: <b>${eur(this.y, { decimals: 0 })}</b><br>` } },
    plotOptions: { series: { marker: { enabled: false }, animation: false } },
    series: [
      { type: 'arearange', name: 'Prudente – optimista', data: by.prudente.points.map((p, i) => [x(p[0]), p[1], by.optimista.points[i][1]]), color: css('chart-1'), fillOpacity: 0.14, lineWidth: 0 },
      { type: 'line', name: 'Base (6 %)', color: brandGradient(), lineWidth: 3, zIndex: 2,
        data: by.base.points.map((p) => ({ x: x(p[0]), y: p[1], marker: hit && p[0] >= hit && !by.base.points.some((q) => q[0] < p[0] && q[0] >= hit) ? { enabled: true, radius: 5, fillColor: css('accent'), lineColor: css('surface'), lineWidth: 2 } : undefined })) },
    ],
  }
})
Highcharts // asegura el registro de los módulos
</script>

<template>
  <Chart :options="options" />
</template>
