<script setup>
// Avatar de un activo: logo de la empresa o de la gestora (si no carga, sus iniciales) y un punto animado si tiene plan DCA este mes
import { ref, watch } from 'vue'
const props = defineProps({ logo: String, ticker: { type: String, default: '' }, dca: Boolean, size: { type: Number, default: 36 } })
const failed = ref(false)
watch(() => props.logo, () => { failed.value = false })
</script>

<template>
  <span class="av" :style="{ width: `${size}px`, height: `${size}px` }">
    <img v-if="logo && !failed" :src="logo" :alt="ticker" loading="lazy" referrerpolicy="no-referrer" @error="failed = true" />
    <span v-else class="ini" :style="{ fontSize: `${Math.round(size * 0.33)}px` }">{{ ticker.slice(0, 2) }}</span>
    <i v-if="dca" class="dot" title="Con plan de inversión este mes" aria-label="Con plan de inversión este mes" />
  </span>
</template>

<style scoped>
.av { position: relative; flex: none; display: inline-flex; align-items: center; justify-content: center; border-radius: 10px; background: #fff; box-shadow: inset 0 0 0 1px var(--line); }
.av img { width: 78%; height: 78%; object-fit: contain; border-radius: 4px; }
.ini { font-family: var(--font-mono); font-weight: 600; color: var(--ink-muted); text-transform: uppercase; }
.av:has(.ini) { background: var(--surface-sunken); }
.dot { position: absolute; right: -3px; bottom: -3px; width: 11px; height: 11px; border-radius: 50%; background: var(--gain); border: 2px solid var(--surface); }
.dot::after { content: ''; position: absolute; inset: -2px; border-radius: 50%; border: 2px solid var(--gain); animation: ping 1.8s cubic-bezier(0, 0, .2, 1) infinite; }
@keyframes ping { 0% { transform: scale(.8); opacity: .9; } 80%, 100% { transform: scale(2.2); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .dot::after { animation: none; } }
</style>
