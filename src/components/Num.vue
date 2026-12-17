<script setup>
// Cifra animada con NumberFlow, en formato es-ES. kind: eur (importe), pct (valor ya en %), num (número)
// Respeta el modo privado en los importes y la preferencia de «reducir movimiento» del sistema.
import { computed } from 'vue'
import NumberFlow from '@number-flow/vue'
import { privateMode } from '../lib/format'

const props = defineProps({
  value: { type: Number, default: null },
  kind: { type: String, default: 'eur' },
  decimals: { type: Number, default: 2 },
  maxDecimals: { type: Number, default: null }, // para títulos: hasta 4 decimales sin ceros de relleno
  sign: { type: Boolean, default: undefined },
  hide: { type: Boolean, default: true },
  suffix: { type: String, default: '' },
})
const ok = computed(() => props.value != null && isFinite(props.value))
const hidden = computed(() => props.kind === 'eur' && props.hide && privateMode.value)
const signed = computed(() => props.sign ?? props.kind === 'pct')
const format = computed(() => {
  const f = { useGrouping: 'always', signDisplay: signed.value ? 'exceptZero' : 'auto' }
  if (props.maxDecimals != null) Object.assign(f, { minimumFractionDigits: 0, maximumFractionDigits: props.maxDecimals })
  else Object.assign(f, { minimumFractionDigits: props.decimals, maximumFractionDigits: props.decimals })
  if (props.kind === 'eur') Object.assign(f, { style: 'currency', currency: 'EUR' })
  return f
})
const sfx = computed(() => (props.kind === 'pct' ? ' %' : '') + props.suffix)
</script>

<template>
  <span v-if="!ok" class="num">—</span>
  <span v-else-if="hidden" class="num">••••• €</span>
  <NumberFlow v-else class="num" :value="value" locales="es-ES" :format="format" :suffix="sfx" />
</template>

<style scoped>
.num { font-variant-numeric: tabular-nums; }
</style>
