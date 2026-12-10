<script setup>
// Patrón decorativo de bloques con los colores de la marca (sistema de diseño: .pf-pat), entra bloque a bloque
const COLS = 12, ROWS = 14
const tones = ['o', 'c', 'm', 'v', 'b']
let seed = 11
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const cells = []
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const diag = (c + (ROWS - r)) / (COLS + ROWS) // más color hacia la esquina superior derecha
  const p = rnd()
  if (p > 0.18 + diag * 0.5) continue
  const cls = p < diag * 0.38 ? tones[Math.min(4, Math.floor((c / COLS) * 5))] : ['t1', 't2', 't3'][Math.floor(rnd() * 3)]
  cells.push({ x: c * 40, y: r * 40, cls, d: Math.round(diag * 20 + rnd() * 10) })
}
</script>

<template>
  <svg class="pf-pat pf-pat--enter" viewBox="0 0 480 560" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect v-for="(b, i) in cells" :key="i" :x="b.x + 2" :y="b.y + 2" width="36" height="36" rx="6" :class="b.cls" :style="{ '--d': b.d }" />
  </svg>
</template>
