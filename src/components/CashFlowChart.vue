<script setup>
// Aportación neta de cada mes (ingresos − retiradas) frente a lo que prevé el plan
import { computed } from 'vue'
import '../lib/highcharts'
import { Chart } from 'highcharts-vue'
import { css, eur } from '../lib/format'

const props = defineProps({ months: Array })
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const options = computed(() => {
  const axis = { style: { color: css('ink-subtle'), fontSize: '11px', fontFamily: css('font-mono') } }
  return {
    chart: { backgroundColor: 'transparent', height: 260, spacing: [8, 0, 0, 0], style: { fontFamily: css('font-sans') } },
    title: { text: null }, credits: { enabled: false }, legend: { enabled: false }, accessibility: { enabled: false },
    xAxis: { categories: props.months.map((m) => `${MES[+m.month.slice(5) - 1]} ${m.month.slice(2, 4)}`), lineColor: css('line'), tickColor: 'transparent', labels: { ...axis, step: 2 } },
    yAxis: { opposite: true, title: { text: null }, gridLineColor: css('line'), labels: { ...axis, formatter() { return eur(this.value, { decimals: 0 }) } },
      plotLines: [{ value: 0, color: css('line-strong'), width: 1 }] },
    tooltip: { shared: true, backgroundColor: css('surface-raised'), borderColor: css('line'), style: { color: css('ink') },
      formatter() { const m = props.months[this.points[0].point.index]; return `<b>${this.x}</b><br>Ingresos ${eur(m.deposits)} · retiradas ${eur(m.removals)}<br>Neto <b>${eur(m.net, { sign: true })}</b>${m.budget != null ? `<br>Plan ${eur(m.budget)}` : ''}` } },
    plotOptions: { column: { borderWidth: 0, borderRadius: 3, animation: false }, series: { animation: false } },
    series: [
      { type: 'column', name: 'Aportación neta', data: props.months.map((m) => ({ y: m.net, color: m.net >= 0 ? css('chart-1') : css('loss') })) },
      { type: 'line', name: 'Plan', data: props.months.map((m) => m.budget), color: css('ink-subtle'), dashStyle: 'ShortDash', lineWidth: 1.5, step: 'center', marker: { enabled: false } },
    ],
  }
})
</script>

<template>
  <Chart :options="options" />
</template>
