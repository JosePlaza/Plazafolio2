<script setup>
// Aviso para añadir Plazafolio a la pantalla de inicio del móvil.
// Android/Chrome: botón «Instalar» (evento beforeinstallprompt). iPhone/Safari: instrucciones (no hay botón del sistema).
import { ref, onMounted } from 'vue'
import { Share, SquarePlus, X, Download } from 'lucide-vue-next'

const show = ref(false)
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent)
const deferred = ref(null)
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true

onMounted(() => {
  let dismissed = false
  try { dismissed = localStorage.getItem('pf-install-dismissed') === '1' } catch (e) {}
  if (standalone() || dismissed || !matchMedia('(max-width: 899px)').matches) return
  if (isIOS) show.value = true
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred.value = e; show.value = true })
})
async function install() {
  if (!deferred.value) return
  deferred.value.prompt()
  await deferred.value.userChoice
  deferred.value = null; show.value = false
}
function dismiss() {
  show.value = false
  try { localStorage.setItem('pf-install-dismissed', '1') } catch (e) {}
}
</script>

<template>
  <div v-if="show" class="install pf-card" role="status">
    <img src="/apple-touch-icon.png" alt="" class="install-icon" />
    <div class="install-text">
      <strong>Añade Plazafolio a tu pantalla de inicio</strong>
      <span v-if="isIOS">En Safari, toca <Share :size="16" :stroke-width="1.75" class="inline" /> Compartir, luego <SquarePlus :size="16" :stroke-width="1.75" class="inline" /> «Añadir a pantalla de inicio» y deja activado «Abrir como app web». Así se abre sin la barra de Safari.</span>
      <span v-else>Se abrirá a pantalla completa, como una app.</span>
    </div>
    <button v-if="!isIOS" class="pf-btn pf-btn--primary pf-btn--sm" @click="install"><Download :size="16" :stroke-width="1.75" />Instalar</button>
    <button class="pf-btn pf-btn--ghost pf-btn--sm icon-only" aria-label="Cerrar aviso" @click="dismiss"><X :size="18" :stroke-width="1.75" /></button>
  </div>
</template>
