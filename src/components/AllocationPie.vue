<script setup>
// Donut de distribución: cada tramo es un grupo; al pulsarlo se selecciona (y al volver a pulsarlo, se deselecciona)
import { computed } from 'vue'
import '../lib/highcharts'
import { Chart } from 'highcharts-vue'
import { css, eur } from '../lib/format'

const props = defineProps({ items: Array, selected: String, center: String, sub: String })
const emit = defineEmits(['select'])
const options = computed(() => ({
  chart: { type: 'pie', backgroundColor: 'transparent', height: 260, spacing: [0, 0, 0, 0], style: { fontFamily: css('font-sans') } },
  title: { text: props.center, verticalAlign: 'middle', y: 2, style: { color: css('ink'), fontFamily: css('font-mono'), fontSize: '18px', fontWeight: '500' } },
  subtitle: { text: props.sub, verticalAlign: 'middle', y: 24, style: { color: css('ink-subtle'), fontSize: '12px' } },
  credits: { enabled: false }, legend: { enabled: false }, accessibility: { enabled: false },
  tooltip: { backgroundColor: css('surface-raised'), borderColor: css('line'), style: { color: css('ink') },
    pointFormatter() { return `<b>${eur(this.y, { decimals: 0 })}</b> · ${this.percentage.toFixed(1).replace('.', ',')} %` } },
  plotOptions: { pie: { innerSize: '68%', borderWidth: 2, borderColor: css('surface'), dataLabels: { enabled: false }, cursor: 'pointer', animation: false,
    states: { hover: { halo: { size: 6 } }, inactive: { opacity: 0.35 } },
    point: { events: { click() { emit('select', this.name === props.selected ? null : this.name) } } } } },
  series: [{ name: 'Peso', data: props.items.map((i) => ({ name: i.name, y: i.value, color: i.color, sliced: i.name === props.selected,
    opacity: props.selected && i.name !== props.selected ? 0.35 : 1 })) }],
}))
</script>

<template>
  <Chart :options="options" />
</template>
