<script setup>
// Carga con el logo de Plazafolio: el logo respira dentro de un anillo con el degradado de la marca que gira
import logo from '../assets/logo.svg'
defineProps({ label: { type: String, default: 'Cargando…' }, size: { type: Number, default: 64 }, block: { type: Boolean, default: true } })
</script>

<template>
  <div class="loader" :class="{ block }" role="status" aria-live="polite">
    <span class="ring" :style="{ width: `${size + 28}px`, height: `${size + 28}px` }">
      <img :src="logo" alt="" :style="{ width: `${size}px`, height: `${size}px` }" />
    </span>
    <span v-if="label" class="body-sm muted">{{ label }}</span>
  </div>
</template>

<style scoped>
.loader { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-3); }
.loader.block { min-height: 320px; }
.ring { position: relative; display: grid; place-items: center; border-radius: 50%; }
.ring::before { content: ''; position: absolute; inset: 0; border-radius: 50%; padding: 3px;
  background: conic-gradient(from 0deg, transparent 0 25%, #e28f48, #eb6a7c, #f648ac, #9b55c6, #3b63d6 100%);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude;
  animation: spin 1.1s linear infinite; }
.ring img { animation: breathe 1.6s ease-in-out infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes breathe { 0%, 100% { transform: scale(.92); opacity: .85; } 50% { transform: scale(1); opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .ring::before, .ring img { animation-duration: 3s; } }
</style>
