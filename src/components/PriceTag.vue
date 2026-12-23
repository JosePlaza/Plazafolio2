<script setup>
// Etiqueta de la cotización: «En directo · 12:40», «Cierre del 22 dic» o «Cotización del 21 dic» (en naranja si tiene más de 4 días).
// Con `id` habla de un valor; sin él, de toda la cartera (`live` son las cotizaciones en directo de la vista).
import { computed } from 'vue'
import { Loader } from 'lucide-vue-next'
import { liveBusy } from '../lib/live'

const props = defineProps({ date: { type: String, default: null }, live: { type: Object, default: null }, id: { type: String, default: null }, at: { type: String, default: null }, plain: Boolean })
const dshort = (s) => new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'Europe/Madrid' })
const hm = (s) => new Date(s).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' })
const quote = computed(() => {
  const qs = props.live?.quotes ?? {}
  if (props.id) { const q = qs[props.id]; return q && q.day === props.date ? q : null }
  // Toda la cartera: la más reciente de las que están en sesión
  return Object.values(qs).filter((q) => q.state === 'REGULAR' && q.day === props.date).sort((a, b) => b.time.localeCompare(a.time))[0] ?? null
})
const open = computed(() => quote.value?.state === 'REGULAR')
const old = computed(() => !open.value && props.date ? (Date.now() - Date.parse(props.date)) / 864e5 > 4 : false)
const text = computed(() => open.value ? `En directo · ${hm(quote.value.time)}` : props.date ? `${quote.value ? 'Cierre' : 'Cotización'} del ${dshort(props.date)}` : '')
const title = computed(() => [
  open.value ? 'Precio del momento según Yahoo Finance (en algunas bolsas, con unos minutos de retraso); se actualiza como mucho cada 15 minutos' : '',
  old.value ? 'La cotización tiene más de 4 días: sincroniza en Ajustes' : '',
  props.at ? `Datos calculados el ${dshort(props.at)}, ${hm(props.at)}` : '',
].filter(Boolean).join('. '))
</script>

<template>
  <span class="ptag" :class="{ plain, live: open, old }" :title="title">
    <Loader v-if="liveBusy" :size="12" :stroke-width="2" class="spin" aria-label="Actualizando cotización" />
    <span v-else-if="open" class="dot" aria-hidden="true" />
    {{ text }}
  </span>
</template>

<style scoped>
.ptag { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; line-height: 20px; padding: 0 var(--space-2); border-radius: var(--radius-full); background: var(--surface-sunken); border: 1px solid var(--line); color: var(--ink-muted); white-space: nowrap; }
.ptag.plain { padding: 0; border: 0; background: none; font-size: inherit; line-height: inherit; color: inherit; }
.ptag.old { color: var(--chart-2); border-color: color-mix(in srgb, var(--chart-2) 45%, var(--line)); }
.ptag.live { color: var(--gain); }
.ptag.plain.live { color: inherit; }
.dot { width: 6px; height: 6px; border-radius: 50%; background: var(--gain); box-shadow: 0 0 0 0 color-mix(in srgb, var(--gain) 60%, transparent); animation: pulse 2s infinite; }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes pulse { 70% { box-shadow: 0 0 0 5px transparent; } 100% { box-shadow: 0 0 0 0 transparent; } }
@media (prefers-reduced-motion: reduce) { .dot, .spin { animation: none; } }
</style>
