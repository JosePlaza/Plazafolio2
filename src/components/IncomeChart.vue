<script setup>
// Cobros por mes: 12 meses cobrados (dividendos + intereses) y 12 previstos, en el mismo eje para comparar
import { computed } from 'vue'
import '../lib/highcharts'
import { Chart } from 'highcharts-vue'
import { css, eur } from '../lib/format'

const props = defineProps({ months: Array })
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const label = (m) => { const [y, mm] = m.split('-'); return `${MES[+mm - 1]} ${y.slice(2)}` }
const options = computed(() => {
  const now = props.months.findIndex((m) => m.expected && !m.forecast)
  const axis = { style: { color: css('ink-subtle'), fontSize: '11px', fontFamily: css('font-mono') } }
  return {
    chart: { type: 'column', backgroundColor: 'transparent', height: 260, spacing: [8, 0, 0, 0], style: { fontFamily: css('font-sans') } },
    title: { text: null }, credits: { enabled: false }, legend: { enabled: false }, accessibility: { enabled: false },
    xAxis: { categories: props.months.map((m) => label(m.month)), lineColor: css('line'), tickColor: 'transparent', labels: { ...axis, step: 2 },
      plotBands: now >= 0 ? [{ from: now + 0.5, to: props.months.length, color: css('surface-sunken'), label: { text: 'Previsión', align: 'left', x: 8, y: 14, style: { color: css('ink-subtle'), fontSize: '11px' } } }] : [] },
    yAxis: { opposite: true, title: { text: null }, gridLineColor: css('line'), labels: { ...axis, formatter() { return eur(this.value, { decimals: 0 }) } }, reversedStacks: false },
    tooltip: { shared: true, backgroundColor: css('surface-raised'), borderColor: css('line'), style: { color: css('ink') },
      formatter() { return `<b>${this.x}</b><br>` + this.points.filter((p) => p.y).map((p) => `<span style="color:${p.color}">●</span> ${p.series.name}: <b>${eur(p.y)}</b>`).join('<br>') } },
    plotOptions: { column: { stacking: 'normal', borderWidth: 0, borderRadius: 3, groupPadding: 0.12, pointPadding: 0.04, animation: false } },
    series: [
      { name: 'Dividendos', data: props.months.map((m) => m.dividends), color: css('chart-1') },
      { name: 'Intereses', data: props.months.map((m) => m.interest), color: css('chart-4') },
      { name: 'Previsto', data: props.months.map((m) => m.expected), color: css('accent-soft'), borderWidth: 1, borderColor: css('chart-1'), dashStyle: 'Dash' },
    ],
  }
})
</script>

<template>
  <Chart :options="options" />
</template>
