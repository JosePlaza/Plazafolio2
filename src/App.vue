<script setup>
import { ref, onMounted } from 'vue'
import { RouterView, RouterLink } from 'vue-router'
import { LayoutDashboard, BriefcaseBusiness, HandCoins, ChartColumn, Target, ArrowLeftRight, ChartLine, Settings, Ellipsis, X } from 'lucide-vue-next'
import { sections } from './router'
import InstallHint from './components/InstallHint.vue'
import logo from './assets/logo.svg'

const tabs = sections.filter((s) => s.tab)
const sideItems = sections.filter((s) => s.sidebar !== false)
const menuItems = sections.filter((s) => !s.tab)
const menuOpen = ref(false)
// Al abrir la app: si hay sesión, comprobar si Drive tiene cambios (en segundo plano)
// Al abrir: sincroniza y, si han cambiado los datos, avisa a la vista abierta para que se recargue
onMounted(() => {
  fetch('/api/sync?trigger=open', { method: 'POST', credentials: 'same-origin' })
    .then((r) => (r.ok ? r.json() : null)).then((r) => { if (r?.views) window.dispatchEvent(new Event('pf-synced')) }).catch(() => {})
})
const ICONS = { LayoutDashboard, BriefcaseBusiness, HandCoins, ChartColumn, Target, ArrowLeftRight, ChartLine, Settings }
const icon = (name) => ICONS[name]
</script>

<template>
  <div class="shell">
    <!-- Escritorio y tablet horizontal: barra lateral (rail entre 900 y 1199) -->
    <nav class="pf-nav side" aria-label="Principal">
      <div class="pf-nav__brand"><img :src="logo" alt="" /><span>Plazafolio</span></div>
      <RouterLink v-for="s in sideItems" :key="s.name" :to="s.path" :title="s.label">
        <component :is="icon(s.icon)" :size="20" :stroke-width="1.75" aria-hidden="true" /><span>{{ s.label }}</span>
      </RouterLink>
    </nav>

    <div class="main">
      <!-- Móvil: cabecera con logo y menú -->
      <header class="mobile-top">
        <div class="brand"><img :src="logo" alt="" /><span>Plazafolio</span></div>
        <button class="pf-btn pf-btn--ghost pf-btn--sm icon-only" aria-label="Más secciones" @click="menuOpen = true">
          <Ellipsis :size="20" :stroke-width="1.75" />
        </button>
      </header>

      <main class="content"><RouterView /></main>
    </div>

    <!-- Móvil y tablet vertical: barra inferior -->
    <nav class="pf-tabbar bottom" aria-label="Principal">
      <RouterLink v-for="s in tabs" :key="s.name" :to="s.path">
        <component :is="icon(s.icon)" :size="22" :stroke-width="1.75" aria-hidden="true" />{{ s.label }}
      </RouterLink>
    </nav>

    <!-- Menú «Más» en móvil -->
    <div v-if="menuOpen" class="sheet-backdrop" @click.self="menuOpen = false">
      <div class="sheet" role="dialog" aria-label="Más secciones">
        <div class="sheet-head"><span class="pf-overline">Más</span>
          <button class="pf-btn pf-btn--ghost pf-btn--sm icon-only" aria-label="Cerrar" @click="menuOpen = false"><X :size="20" :stroke-width="1.75" /></button>
        </div>
        <RouterLink v-for="s in menuItems" :key="s.name" :to="s.path" class="sheet-item" @click="menuOpen = false">
          <component :is="icon(s.icon)" :size="20" :stroke-width="1.75" aria-hidden="true" />{{ s.label }}
        </RouterLink>
      </div>
    </div>

    <InstallHint />
  </div>
</template>
