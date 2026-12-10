<script setup>
// Rentabilidad frente a riesgo (último año). Las líneas cruzan en el índice elegido; arriba a la izquierda,
// la zona buena: más rentable y menos volátil que el índice. Tamaño de cada burbuja = peso en tu cartera.
import { computed } from 'vue'
import '../lib/highcharts'
import 'highcharts/highcharts-more'
import { Chart } from 'highcharts-vue'
import { css } from '../lib/format'

const props = defineProps({ data: Object, bench: { type: String, default: 'msci' } })
const n1 = (v) => v.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const options = computed(() => {
  const ref = props.bench === 'sp' ? props.data.sp500 : props.data.msci
  const refName = props.bench === 'sp' ? 'S&P 500' : 'MSCI World'
  const axis = { style: { color: css('ink-subtle'), fontSize: '11px', fontFamily: css('font-mono') } }
  const good = (p) => ref && p.ret > ref.ret && p.vol < ref.vol
  let quad
  return {
    chart: { type: 'bubble', backgroundColor: 'transparent', height: 420, spacing: [12, 8, 4, 0], style: { fontFamily: css('font-sans') }, plotBorderWidth: 0,
      events: { render() {
        if (!ref) return
        const x = this.xAxis[0], y = this.yAxis[0]
        const x0 = this.plotLeft, x1 = x.toPixels(ref.vol), y0 = this.plotTop, y1 = y.toPixels(ref.ret)
        quad?.destroy()
        quad = this.renderer.g().add().toFront()
        this.renderer.rect(x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0)).attr({ fill: css('gain'), opacity: 0.07, zIndex: 0 }).add(quad)
        const label = (t, px, py, align, color) => this.renderer.text(t, px, py).css({ color, fontSize: '11px', fontWeight: '500' }).attr({ align, zIndex: 1 }).add(quad)
        label('Más rentable y con menos riesgo', x0 + 8, y0 + 16, 'left', css('gain'))
        label('Más riesgo y menos rentabilidad', this.plotLeft + this.plotWidth - 8, this.plotTop + this.plotHeight - 8, 'right', css('loss'))
      } } },
    title: { text: null }, credits: { enabled: false }, legend: { enabled: false }, accessibility: { enabled: false },
    xAxis: { title: { text: 'Volatilidad del último año (riesgo) →', style: { color: css('ink-subtle'), fontSize: '12px' } }, gridLineWidth: 1, gridLineColor: css('line'), lineColor: css('line'), tickColor: 'transparent',
      labels: { ...axis, format: '{value} %' }, min: 0,
      plotLines: ref ? [{ value: ref.vol, color: css('ink-subtle'), width: 1, dashStyle: 'Dash', zIndex: 3 }] : [] },
    yAxis: { title: { text: 'Rentabilidad del precio en el último año', style: { color: css('ink-subtle'), fontSize: '12px' } }, gridLineColor: css('line'), labels: { ...axis, format: '{value} %' },
      plotLines: [{ value: 0, color: css('line-strong'), width: 1, zIndex: 2 }, ...(ref ? [{ value: ref.ret, color: css('ink-subtle'), width: 1, dashStyle: 'Dash', zIndex: 3}] : [])] },
    tooltip: { useHTML: true, backgroundColor: css('surface-raised'), borderColor: css('line'), style: { color: css('ink') },
      formatter() { const p = this.point; return `<b>${p.label}</b>${p.full ? `<br><span style="color:${css('ink-subtle')}">${p.full}</span>` : ''}<br>Rentabilidad ${n1(p.y)} % · volatilidad ${n1(p.x)} %${p.w != null ? `<br>Pesa el ${n1(p.w * 100)} % de tu cartera` : ''}` } },
    plotOptions: { bubble: { minSize: 8, maxSize: 38, animation: false, marker: { fillOpacity: 0.45, lineWidth: 1, lineColor: css('surface') },
      dataLabels: { enabled: true, inside: false, verticalAlign: 'bottom', y: -4, format: '{point.label}', allowOverlap: false, style: { color: css('ink-muted'), fontSize: '10px', fontWeight: '500', textOutline: `2px ${css('surface')}` } } } },
    series: [
      { name: 'Posiciones', zMin: 0, data: props.data.points.map((p) => ({ x: p.vol, y: p.ret, z: p.weight, label: p.ticker, full: p.name, w: p.weight, color: good(p) ? css('gain') : css('chart-6') })) },
      { name: 'Referencias', type: 'scatter', data: [
        props.data.portfolio && { x: props.data.portfolio.vol, y: props.data.portfolio.ret, label: 'Tu cartera', marker: { symbol: 'circle', radius: 8, fillColor: css('chart-1'), lineColor: css('surface'), lineWidth: 2 } },
        props.data.msci && { x: props.data.msci.vol, y: props.data.msci.ret, label: 'MSCI World', marker: { symbol: 'diamond', radius: 7, fillColor: css('ink'), lineColor: css('surface'), lineWidth: 1 } },
        props.data.sp500 && { x: props.data.sp500.vol, y: props.data.sp500.ret, label: 'S&P 500', marker: { symbol: 'diamond', radius: 7, fillColor: css('ink-muted'), lineColor: css('surface'), lineWidth: 1 } },
      ].filter(Boolean), dataLabels: { enabled: true, format: '{point.label}', style: { color: css('ink'), fontSize: '11px', fontWeight: '600', textOutline: `2px ${css('surface')}` }, y: -12 } },
    ],
  }
})
</script>

<template>
  <Chart :options="options" />
</template>
