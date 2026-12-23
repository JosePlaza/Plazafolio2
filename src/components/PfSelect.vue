<script setup>
// Desplegable propio (en lugar del <select> nativo): opciones con logo, nombre, texto secundario e icono de tendencia,
// búsqueda cuando hay muchas, y teclado (flechas, Inicio/Fin, Intro, Esc, escribir para buscar).
// Opción: { value, label, sub?, logo?, ticker?, trend?: 'up' | 'down', trendTitle? }
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import { ChevronDown, Check, Search, ArrowUpFromLine, ArrowDownFromLine } from 'lucide-vue-next'
import AssetAvatar from './AssetAvatar.vue'

const props = defineProps({
  modelValue: { type: [String, Number], default: null },
  options: { type: Array, default: () => [] },
  ariaLabel: { type: String, default: 'Elegir' },
  placeholder: { type: String, default: 'Elige…' },
  searchable: { type: Boolean, default: undefined },
  avatars: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])

const open = ref(false), q = ref(''), active = ref(0)
const root = ref(null), list = ref(null), search = ref(null), trigger = ref(null)
const id = `pfs-${Math.random().toString(36).slice(2, 8)}`
const canSearch = computed(() => props.searchable ?? props.options.length > 8)
const current = computed(() => props.options.find((o) => o.value === props.modelValue) ?? null)
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const shown = computed(() => { const s = norm(q.value); return s ? props.options.filter((o) => norm(`${o.label} ${o.sub ?? ''}`).includes(s)) : props.options })

const scrollToActive = () => nextTick(() => list.value?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' }))
function show() {
  if (open.value) return
  open.value = true; q.value = ''
  active.value = Math.max(0, props.options.findIndex((o) => o.value === props.modelValue))
  nextTick(() => { (canSearch.value ? search.value : list.value)?.focus(); scrollToActive() })
}
function hide(focusTrigger = true) { open.value = false; if (focusTrigger) nextTick(() => trigger.value?.focus()) }
function pick(o) { if (o) emit('update:modelValue', o.value); hide() }
function key(e) {
  if (!open.value) { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show() } return }
  const n = shown.value.length
  if (e.key === 'ArrowDown') { e.preventDefault(); active.value = Math.min(n - 1, active.value + 1); scrollToActive() }
  else if (e.key === 'ArrowUp') { e.preventDefault(); active.value = Math.max(0, active.value - 1); scrollToActive() }
  else if (e.key === 'Home') { e.preventDefault(); active.value = 0; scrollToActive() }
  else if (e.key === 'End') { e.preventDefault(); active.value = n - 1; scrollToActive() }
  else if (e.key === 'Enter') { e.preventDefault(); pick(shown.value[active.value]) }
  else if (e.key === 'Escape') { e.preventDefault(); hide() }
  else if (e.key === 'Tab') hide(false)
}
watch(q, () => { active.value = 0 })
const outside = (e) => { if (open.value && !root.value?.contains(e.target)) hide(false) }
watch(open, (v) => { if (v) document.addEventListener('pointerdown', outside); else document.removeEventListener('pointerdown', outside) })
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside))
</script>

<template>
  <div ref="root" class="pfs" :class="{ open }" @keydown="key">
    <button ref="trigger" type="button" class="pf-input pfs-trigger" :aria-label="ariaLabel" aria-haspopup="listbox" :aria-expanded="open" :aria-controls="id" @click="open ? hide() : show()">
      <template v-if="current">
        <AssetAvatar v-if="avatars" :logo="current.logo" :ticker="current.ticker ?? current.label" :size="22" />
        <span class="pfs-text"><b>{{ current.label }}</b><span v-if="current.sub" class="pfs-sub"> · {{ current.sub }}</span></span>
        <component :is="current.trend === 'up' ? ArrowUpFromLine : ArrowDownFromLine" v-if="current.trend" :size="16" :stroke-width="2" class="pfs-trend" :class="current.trend" :aria-label="current.trendTitle" />
      </template>
      <span v-else class="pfs-text muted">{{ placeholder }}</span>
      <ChevronDown :size="16" :stroke-width="1.75" class="pfs-chev" aria-hidden="true" />
    </button>
    <div v-if="open" class="pfs-panel">
      <label v-if="canSearch" class="pfs-search"><Search :size="15" :stroke-width="1.75" aria-hidden="true" /><input ref="search" v-model="q" type="text" placeholder="Buscar" :aria-controls="id" aria-label="Buscar" autocomplete="off" /></label>
      <ul :id="id" ref="list" class="pfs-list" role="listbox" :aria-label="ariaLabel" tabindex="-1">
        <li v-for="(o, i) in shown" :key="o.value" role="option" :aria-selected="o.value === modelValue" :data-active="i === active" @mouseenter="active = i" @click="pick(o)">
          <AssetAvatar v-if="avatars" :logo="o.logo" :ticker="o.ticker ?? o.label" :size="24" />
          <span class="pfs-text"><b>{{ o.label }}</b><span v-if="o.sub" class="pfs-sub"> · {{ o.sub }}</span></span>
          <component :is="o.trend === 'up' ? ArrowUpFromLine : ArrowDownFromLine" v-if="o.trend" :size="16" :stroke-width="2" class="pfs-trend" :class="o.trend" :title="o.trendTitle" :aria-label="o.trendTitle" />
          <Check v-if="o.value === modelValue" :size="16" :stroke-width="2" class="pfs-check" aria-hidden="true" />
        </li>
        <li v-if="!shown.length" class="pfs-empty" aria-disabled="true">Sin resultados</li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.pfs { position: relative; min-width: 0; }
.pfs-trigger { display: flex; align-items: center; gap: var(--space-2); width: 100%; text-align: left; cursor: pointer; font: inherit; }
.pfs-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
.pfs-text b { font-weight: 600; }
.pfs-sub { color: var(--ink-muted); }
.pfs-chev { flex: none; color: var(--ink-muted); transition: transform .15s ease; }
.open .pfs-chev { transform: rotate(180deg); }
.pfs-trend { flex: none; }
.pfs-trend.up { color: var(--loss); }
.pfs-trend.down { color: var(--gain); }
.pfs-panel { position: absolute; z-index: 40; top: calc(100% + 6px); left: 0; min-width: 100%; width: max-content; max-width: min(460px, calc(100vw - 32px)); background: var(--surface-raised); border: 1px solid var(--line); border-radius: var(--radius-md); box-shadow: var(--shadow-3); overflow: hidden; }
@media (max-width: 699px) { .pfs-panel { width: 100%; max-width: 100%; } }
.pfs-search { display: flex; align-items: center; gap: var(--space-2); padding: var(--space-2) var(--space-3); border-bottom: 1px solid var(--line); color: var(--ink-muted); }
.pfs-search input { flex: 1; min-width: 0; height: 32px; border: 0; background: transparent; color: var(--ink); font: inherit; font-size: 16px; outline: none; }
@media (min-width: 900px) { .pfs-search input { font-size: 14px; } }
.pfs-list { list-style: none; margin: 0; padding: var(--space-1); max-height: 340px; overflow-y: auto; outline: none; }
.pfs-list li { display: flex; align-items: center; gap: var(--space-2); padding: 7px var(--space-2); border-radius: var(--radius-sm); cursor: pointer; }
.pfs-list li[data-active="true"] { background: var(--surface); }
.pfs-list li[aria-selected="true"] .pfs-text b { color: var(--accent); }
.pfs-check { flex: none; color: var(--accent); }
.pfs-empty { color: var(--ink-subtle); cursor: default; font-size: 14px; }
</style>
