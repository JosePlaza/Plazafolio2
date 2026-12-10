<script setup>
// Acumulado del año, mes a mes: lo cobrado en línea continua y lo estimado en discontinua; una línea por año
import { computed } from 'vue'
import '../lib/highcharts'
import { Chart } from 'highcharts-vue'
import { css, eur } from '../lib/format'

const props = defineProps({ yoy: Array, year: String, month: Number })
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const options = computed(() => {
  const axis = { style: { color: css('ink-subtle'), fontSize: '11px', fontFamily: css('font-mono') } }
  const series = props.yoy.map((y) => {
    let acc = 0
    const data = y.div.map((v, i) => { acc += v + y.int[i] + y.est[i] + y.estInt[i]; return Math.round(acc * 100) / 100 })
    const isCur = y.year === props.year, isNext = y.year > props.year
    // en el año actual, la parte estimada empieza en el mes en curso
    const zones = isCur ? [{ value: props.month - 0.99 }, { dashStyle: 'ShortDash' }] : isNext ? [{ dashStyle: 'ShortDash' }] : undefined
    const first = y.div.findIndex((v, i) => v || y.int[i] || y.est[i] || y.estInt[i])
    return { name: y.year, data: data.map((v, i) => (i < first ? null : v)), color: isCur ? css('chart-1') : isNext ? css('chart-5') : css('chart-6'), zoneAxis: 'x', zones, lineWidth: isCur ? 2.5 : 1.75 }
  })
  return {
    chart: { type: 'line', backgroundColor: 'transparent', height: 280, spacing: [8, 0, 0, 0], style: { fontFamily: css('font-sans') } },
    title: { text: null }, credits: { enabled: false }, accessibility: { enabled: false },
    legend: { enabled: true, align: 'left', itemStyle: { color: css('ink-muted'), fontWeight: '400', fontSize: '12px' } },
    xAxis: { categories: MES, lineColor: css('line'), tickColor: 'transparent', labels: axis, plotLines: [{ value: props.month - 1, color: css('line-strong'), width: 1, dashStyle: 'Dot', label: { text: 'hoy', style: { color: css('ink-subtle'), fontSize: '11px' }, rotation: 0, y: 12 } }] },
    yAxis: { opposite: true, title: { text: null }, gridLineColor: css('line'), labels: { ...axis, formatter() { return eur(this.value, { decimals: 0 }) } } },
    tooltip: { shared: true, backgroundColor: css('surface-raised'), borderColor: css('line'), style: { color: css('ink') },
      formatter() { return `<b>Acumulado a ${this.x}</b><br>` + this.points.map((p) => `<span style="color:${p.color}">●</span> ${p.series.name}: <b>${eur(p.y)}</b>`).join('<br>') } },
    plotOptions: { series: { marker: { enabled: false }, animation: false } },
    series,
  }
})
</script>

<template>
  <Chart :options="options" />
</template>
