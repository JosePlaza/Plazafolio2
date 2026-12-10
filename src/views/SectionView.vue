<script setup>
import { computed } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
const route = useRoute()
const s = computed(() => route.meta)
</script>

<template>
  <section class="page">
    <p class="pf-overline">{{ s.question }}</p>
    <h1 class="h1 page-title">{{ s.label }}</h1>
    <div class="pf-card empty">
      <svg class="pf-pat" viewBox="0 0 220 24" width="220" height="24" aria-hidden="true">
        <rect class="o" x="0" y="0" width="24" height="24" rx="6"/><rect class="o" x="28" y="0" width="24" height="24" rx="6"/>
        <rect class="c" x="56" y="0" width="52" height="24" rx="6"/><rect class="m" x="112" y="0" width="24" height="24" rx="6"/>
        <rect class="v" x="140" y="0" width="24" height="24" rx="6"/><rect class="b" x="168" y="0" width="52" height="24" rx="6"/>
      </svg>
      <h2 class="h2">Aún no hay ningun dato</h2>
      <p class="body muted">Conecta tu archivo de Portfolio Performance y el Excel desde Google Drive para ver esta sección.</p>
      <RouterLink v-if="route.name !== 'ajustes'" to="/ajustes" class="pf-btn pf-btn--primary">Ir a Ajustes</RouterLink>
    </div>
  </section>
</template>
