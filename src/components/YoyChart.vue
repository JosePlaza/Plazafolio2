<script setup>
// Año contra año: cobros de cada mes, un color por año (el actual en azul) y lo que falta por cobrar estimado
// con el color de su año en transparencia, sin borde
import { computed } from 'vue'
import Highcharts from '../lib/highcharts'
import { Chart } from 'highcharts-vue'
import { css, eur } from '../lib/format'

const props = defineProps({ yoy: Array, interest: Boolean, year: String })
// Colores de los años que no son el actual: fijos por año (2025 siempre el mismo), sin el azul, que es del actual
const PALETTE = ['chart-4', 'chart-2', 'chart-3', 'chart-5', 'chart-yellow', 'chart-green']
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const options = computed(() => {
  const axis = { style: { color: css('ink-subtle'), fontSize: '11px', fontFamily: css('font-mono') } }
  const series = []
  for (const y of props.yoy) {
    const real = y.div.map((v, i) => v + (props.interest ? y.int[i] : 0))
    const est = y.est.map((v, i) => v + (props.interest ? y.estInt[i] : 0))
    const isCur = y.year === props.year
    const color = isCur ? css('chart-1') : css(PALETTE[Number(y.year) % PALETTE.length])
    if (real.some((v) => v)) series.push({ name: y.year, data: real.map((v) => v || null), color, baseColor: color, stack: y.year })
    if (est.some((v) => v)) series.push({ name: `${y.year} (estimado)`, data: est.map((v) => v || null), color: Highcharts.color(color).setOpacity(0.35).get(), baseColor: color, stack: y.year,
      linkedTo: real.some((v) => v) ? ':previous' : undefined })
  }
  return {
    chart: { type: 'column', backgroundColor: 'transparent', height: 280, spacing: [8, 0, 0, 0], style: { fontFamily: css('font-sans') } },
    title: { text: null }, credits: { enabled: false }, accessibility: { enabled: false },
    legend: { enabled: true, align: 'left', itemStyle: { color: css('ink-muted'), fontWeight: '400', fontSize: '12px' }, itemHoverStyle: { color: css('ink') } },
    xAxis: { categories: MES, lineColor: css('line'), tickColor: 'transparent', labels: axis },
    yAxis: { opposite: true, title: { text: null }, gridLineColor: css('line'), labels: { ...axis, formatter() { return eur(this.value, { decimals: 0 }) } } },
    tooltip: { shared: true, backgroundColor: css('surface-raised'), borderColor: css('line'), style: { color: css('ink') },
      formatter() { const m = typeof this.x === 'number' ? MES[this.x] : (this.points?.[0]?.key ?? this.x); return `<b>${m}</b><br>` + this.points.filter((p) => p.y).map((p) => `<span style="color:${p.series.options.baseColor ?? p.color}">●</span> ${p.series.name}: <b>${eur(p.y)}</b>`).join('<br>') } },
    plotOptions: { column: { stacking: 'normal', borderWidth: 0, borderRadius: 3, groupPadding: 0.1, pointPadding: 0.04, animation: false } },
    series,
  }
})
</script>

<template>
  <Chart :options="options" />
</template>
