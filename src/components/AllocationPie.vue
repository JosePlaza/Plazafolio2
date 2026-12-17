<script setup>
// Donut de distribución: cada tramo es un grupo; al pulsarlo se selecciona (y al volver a pulsarlo, se deselecciona)
import { computed } from 'vue'
import '../lib/highcharts'
import { Chart } from 'highcharts-vue'
import { css, eur } from '../lib/format'
import Num from './Num.vue'

const props = defineProps({ items: Array, selected: String, centerValue: Number, centerKind: { type: String, default: 'eur' }, centerDecimals: { type: Number, default: 0 }, sub: String })
const emit = defineEmits(['select'])
const options = computed(() => ({
  chart: { type: 'pie', backgroundColor: 'transparent', height: 260, spacing: [0, 0, 0, 0], style: { fontFamily: css('font-sans') } },
  title: { text: null },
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
  <div class="pie-wrap">
    <Chart :options="options" />
    <!-- El centro va en HTML encima del gráfico para poder animar la cifra -->
    <div class="pie-center" aria-live="polite">
      <span class="pc-v pf-num"><Num :value="centerValue" :kind="centerKind" :decimals="centerDecimals" :sign="false" /></span>
      <span class="pc-s">{{ sub }}</span>
    </div>
  </div>
</template>

<style scoped>
.pie-wrap { position: relative; }
.pie-center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; pointer-events: none; text-align: center; }
.pc-v { font-size: 18px; font-weight: 500; color: var(--ink); }
.pc-s { font-size: 12px; color: var(--ink-subtle); max-width: 50%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
