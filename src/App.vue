<script setup>
import { ref, onMounted } from 'vue'
import { RouterView, RouterLink, useRoute } from 'vue-router'
import { LayoutDashboard, BriefcaseBusiness, HandCoins, ChartColumn, Target, Calculator, ArrowLeftRight, ChartLine, Settings, Menu, X } from 'lucide-vue-next'
import { sections } from './router'
import { sessionState } from './lib/session'
import InstallHint from './components/InstallHint.vue'
import logo from './assets/logo.svg'

const route = useRoute()
const sideItems = sections.filter((s) => s.sidebar !== false)
const menuOpen = ref(false)
// La sección queda marcada también en sus páginas hijas (p. ej. la ficha de un activo dentro de Cartera)
const isActive = (s) => (s.path === '/' ? route.path === '/' : route.path === s.path || route.path.startsWith(`${s.path}/`))
// Al abrir la app: si hay sesión, comprobar si Drive tiene cambios (en segundo plano)
// Al abrir: sincroniza y, si han cambiado los datos, avisa a la vista abierta para que se recargue
onMounted(async () => {
  if (!(await sessionState()).signedIn) return
  fetch('/api/sync?trigger=open', { method: 'POST', credentials: 'same-origin' })
    .then((r) => (r.ok ? r.json() : null)).then((r) => { if (r?.views) window.dispatchEvent(new Event('pf-synced')) }).catch(() => {})
})
const ICONS = { LayoutDashboard, BriefcaseBusiness, HandCoins, ChartColumn, Target, Calculator, ArrowLeftRight, ChartLine, Settings }
const icon = (name) => ICONS[name]
</script>

<template>
  <RouterView v-if="route.meta.auth" />
  <div v-else class="shell">
    <!-- Escritorio y tablet horizontal: barra lateral (rail entre 900 y 1199) -->
    <nav class="pf-nav side" aria-label="Principal">
      <div class="pf-nav__brand"><img :src="logo" alt="" /><span>Plazafolio</span></div>
      <RouterLink v-for="s in sideItems" :key="s.name" :to="s.path" :title="s.label" :class="{ 'is-active': isActive(s) }" :aria-current="isActive(s) ? 'page' : undefined">
        <component :is="icon(s.icon)" :size="20" :stroke-width="1.75" aria-hidden="true" /><span>{{ s.label }}</span>
      </RouterLink>
    </nav>

    <div class="main">
      <!-- Móvil: cabecera con logo y menú -->
      <header class="mobile-top">
        <div class="brand"><img :src="logo" alt="" /><span>Plazafolio</span></div>
        <button class="pf-btn pf-btn--ghost pf-btn--sm icon-only" aria-label="Abrir menú" :aria-expanded="menuOpen" @click="menuOpen = true">
          <Menu :size="22" :stroke-width="1.75" />
        </button>
      </header>

      <main class="content"><RouterView /></main>
    </div>

    <!-- Móvil: menú lateral con todas las secciones -->
    <Transition name="drawer">
      <div v-if="menuOpen" class="nav-backdrop" @click.self="menuOpen = false" @keydown.esc="menuOpen = false">
        <nav class="nav-drawer" aria-label="Menú">
          <div class="nav-drawer__head">
            <div class="brand"><img :src="logo" alt="" /><span>Plazafolio</span></div>
            <button class="pf-btn pf-btn--ghost pf-btn--sm icon-only" aria-label="Cerrar menú" @click="menuOpen = false"><X :size="22" :stroke-width="1.75" /></button>
          </div>
          <RouterLink v-for="s in sideItems" :key="s.name" :to="s.path" class="nav-drawer__item" :class="{ 'is-active': isActive(s) }" @click="menuOpen = false">
            <component :is="icon(s.icon)" :size="20" :stroke-width="1.75" aria-hidden="true" /><span>{{ s.label }}</span>
          </RouterLink>
        </nav>
      </div>
    </Transition>

    <InstallHint />
  </div>
</template>
