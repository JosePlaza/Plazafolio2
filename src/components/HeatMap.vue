<script setup>
// Mapa de calor tipo Finviz: tamaño = peso, color = variación del precio en el periodo elegido (1D, 1M, 3M, 6M, 1A)
import { computed } from 'vue'
import Highcharts from '../lib/highcharts'
import { Chart } from 'highcharts-vue'
import { css, pct, eur } from '../lib/format'

const props = defineProps({ positions: Array, period: { type: String, default: '1D' } })
// Variación que satura el color en cada periodo: en un día un 3 % es mucho; en un año, un 30 %
const FULL = { '1D': 3, '1M': 8, '3M': 15, '6M': 20, '1A': 30 }
const LABEL = { '1D': 'Hoy', '1M': '1 mes', '3M': '3 meses', '6M': '6 meses', '1A': '1 año' }
const chg = (p, period) => (period === '1D' ? p.change ?? p.changes?.['1D'] : p.changes?.[period]) ?? null
const options = computed(() => {
  const groups = [...new Set(props.positions.map((p) => p.group))]
  const total = props.positions.reduce((s, p) => s + p.value, 0)
  const mix = (c) => {
    // Sin dato o sin cambio: neutro; cualquier variación, por pequeña que sea, lleva al menos un tono suave
    if (c == null || Math.abs(c) < 0.005) return css('surface-raised')
    const k = Math.min(Math.abs(c) / FULL[props.period], 1)
    return Highcharts.color(css('surface-raised')).tweenTo(Highcharts.color(css(c > 0 ? 'gain' : 'loss')), 0.25 + 0.65 * k)
  }
  return {
    chart: { backgroundColor: 'transparent', height: 360, spacing: [0, 0, 0, 0], style: { fontFamily: css('font-sans') } },
    title: { text: null }, credits: { enabled: false }, accessibility: { enabled: false },
    tooltip: {
      backgroundColor: css('surface-raised'), borderColor: css('line'), style: { color: css('ink') }, useHTML: true, outside: true,
      formatter() { const p = this.point; return p.raw ? `<b>${p.raw.name}</b><br>${eur(p.raw.value)} · ${(p.raw.value / total * 100).toFixed(1).replace('.', ',')} %<br>${LABEL[props.period]}: ${pct(chg(p.raw, props.period))}` : `<b>${p.name}</b>` },
    },
    series: [{
      type: 'treemap', layoutAlgorithm: 'squarified', allowTraversingTree: false, animation: false,
      borderColor: css('bg'), borderWidth: 2, borderRadius: 4,
      levels: [
        { level: 1, borderWidth: 4, borderColor: css('bg'), dataLabels: { enabled: true, formatter() { return (this.point.shapeArgs?.width ?? 0) > 120 ? this.point.name : '' }, align: 'left', verticalAlign: 'top', padding: 6, style: { fontSize: '11px', fontWeight: '600', color: css('ink-muted'), textOutline: 'none', textTransform: 'uppercase', letterSpacing: '.06em' } } },
        { level: 2, dataLabels: { enabled: true, useHTML: true, style: { textOutline: 'none', color: css('ink') },
          formatter() { const r = this.point.raw
            const w = this.point.shapeArgs?.width ?? 0, h = this.point.shapeArgs?.height ?? 0
            if (w < 38 || h < 20) return ''
            const big = h > 44 && w > 52
            return `<div style="text-align:center;line-height:1.25"><div style="font-weight:600;font-size:12px">${r.ticker}</div>${big ? `<div style="font-family:${css('font-mono')};font-size:11px">${pct(chg(r, props.period))}</div>` : ''}</div>` } } },
      ],
      data: [
        ...groups.map((g) => ({ id: g, name: `${g} · ${Math.round(props.positions.filter((p) => p.group === g).reduce((s, p) => s + p.value, 0) / total * 100)} %`, color: 'transparent' })),
        ...props.positions.map((p) => ({ name: p.ticker, parent: p.group, value: p.value, color: mix(chg(p, props.period)), raw: p })),
      ],
    }],
  }
})
</script>

<template>
  <Chart :options="options" />
</template>
