<script setup>
// Minigráfica de cotización (últimos 6 meses): verde si sube, roja si baja
import { computed } from 'vue'
const props = defineProps({ values: { type: Array, default: () => [] }, width: { type: Number, default: 96 }, height: { type: Number, default: 28 } })
const path = computed(() => {
  const v = props.values.filter((x) => x != null)
  if (v.length < 2) return null
  const min = Math.min(...v), max = Math.max(...v), span = max - min || 1
  return v.map((x, i) => `${(i / (v.length - 1)) * props.width},${props.height - 2 - ((x - min) / span) * (props.height - 4)}`).join(' ')
})
const up = computed(() => { const v = props.values.filter((x) => x != null); return v.at(-1) >= v[0] })
</script>

<template>
  <svg v-if="path" :width="width" :height="height" :viewBox="`0 0 ${width} ${height}`" class="spark" aria-hidden="true">
    <polyline :points="path" fill="none" :stroke="up ? 'var(--gain)' : 'var(--loss)'" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" />
  </svg>
  <span v-else class="muted">—</span>
</template>
