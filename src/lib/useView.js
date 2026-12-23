// Carga de una vista: enseña al instante la última versión guardada en el dispositivo y la refresca por detrás.
// También se recarga cuando la app termina de sincronizar (evento «pf-synced»).
import { ref, onMounted, onUnmounted } from 'vue'
import { api } from './api'
import { forgetSession } from './session'
import { refreshLive } from './live'
import router from '../router'

const KEY = (path) => `pf-cache:${path}`
export function clearViewCache() {
  try { Object.keys(localStorage).filter((k) => k.startsWith('pf-cache:')).forEach((k) => localStorage.removeItem(k)) } catch {}
}

export function useView(path, valid = () => true, { live = false } = {}) {
  const d = ref(null)
  const error = ref(null)
  const accept = (r) => {
    if (!r.empty && !valid(r)) throw new Error('La respuesta del servidor no tiene el formato esperado')
    d.value = r
  }
  async function load() {
    let shown = !!d.value
    if (!shown) { try { const c = localStorage.getItem(KEY(path)); if (c) { accept(JSON.parse(c)); shown = true } } catch {} }
    try {
      const r = await api(path)
      accept(r)
      error.value = null
      try { localStorage.setItem(KEY(path), JSON.stringify(r)) } catch {}
    } catch (e) {
      if (e.status === 401) { clearViewCache(); forgetSession(); d.value = null; router.replace({ name: 'login', query: { next: router.currentRoute.value.fullPath } }); return }
      else if (!shown) error.value = e
    }
  }
  const onSync = () => load()
  onMounted(() => { load(); window.addEventListener('pf-synced', onSync); if (live) refreshLive() })
  onUnmounted(() => window.removeEventListener('pf-synced', onSync))
  return { d, error, load }
}
