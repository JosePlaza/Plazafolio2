<script setup>
// Cotización con tus compras (verde) y ventas (rojo) marcadas y tu precio medio como escalón
import { computed } from 'vue'
import '../lib/highcharts'
import { Chart } from 'highcharts-vue'
import { css } from '../lib/format'

const props = defineProps({ prices: Array, avg: Array, trades: Array, from: { type: String, default: null }, currency: { type: String, default: '€' } })
const money = (v) => `${v.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`
const options = computed(() => {
  const x = (d) => Date.parse(d)
  const axis = { style: { color: css('ink-subtle'), fontSize: '11px', fontFamily: css('font-mono') } }
  const maxAmt = Math.max(1, ...props.trades.map((t) => t.amount))
  const pts = (type) => props.trades.filter((t) => t.type === type).map((t) => ({ x: x(t.date), y: t.price, amount: t.amount, shares: t.shares,
    marker: { enabled: true, radius: 4 + Math.round((t.amount / maxAmt) * 5) } }))
  return {
    chart: { backgroundColor: 'transparent', height: 300, spacing: [8, 0, 0, 0], style: { fontFamily: css('font-sans') } },
    title: { text: null }, credits: { enabled: false }, legend: { enabled: false }, accessibility: { enabled: false },
    xAxis: { type: 'datetime', min: props.from && props.prices.length ? Math.max(x(props.from), x(props.prices[0][0])) : undefined, lineColor: css('line'), tickColor: 'transparent', labels: { ...axis, format: '{value:%b %y}' } },
    yAxis: { opposite: true, title: { text: null }, gridLineColor: css('line'), labels: { ...axis } },
    tooltip: { backgroundColor: css('surface-raised'), borderColor: css('line'), style: { color: css('ink') }, xDateFormat: '%d %b %Y', shared: false,
      formatter() {
        const d = new Date(this.x).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
        if (this.point.amount != null) return `<b>${this.series.name}</b> · ${d}<br>${this.point.shares.toLocaleString('es-ES')} títulos a ${money(this.y)}<br>Importe ${money(this.point.amount)}`
        return `${d}<br>${this.series.name}: <b>${money(this.y)}</b>`
      } },
    plotOptions: { series: { animation: false, marker: { enabled: false } } },
    series: [
      { type: 'line', name: 'Cotización', data: props.prices.filter((p) => !props.from || p[0] >= props.from).map((p) => [x(p[0]), p[1]]), color: css('chart-1'), lineWidth: 2, zIndex: 1 },
      { type: 'line', name: 'Precio medio', data: props.avg.map((p) => [x(p[0]), p[1]]), step: 'left', color: css('chart-yellow'), dashStyle: 'ShortDash', lineWidth: 2, zIndex: 0 },
      { type: 'scatter', name: 'Compra', zIndex: 2, data: pts('PURCHASE'), color: css('gain'), marker: { enabled: true, symbol: 'circle', lineColor: css('surface'), lineWidth: 1.5 } },
      { type: 'scatter', name: 'Venta', zIndex: 2, data: pts('SALE'), color: css('loss'), marker: { enabled: true, symbol: 'diamond', lineColor: css('surface'), lineWidth: 1.5 } },
    ],
  }
})
</script>

<template>
  <Chart :options="options" />
</template>
