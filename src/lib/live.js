// Cotización en directo: al entrar en una vista con precios, se pide al servidor en segundo plano.
// El servidor consulta Yahoo como mucho cada 15 minutos; si algo ha cambiado, recalcula y las vistas se recargan.
import { ref } from 'vue'
import { api } from './api'

export const liveBusy = ref(false)
let pending = null, lastTry = 0
export function refreshLive() {
  if (pending) return pending
  if (Date.now() - lastTry < 5 * 60e3 || !navigator.onLine) return Promise.resolve(null)
  lastTry = Date.now(); liveBusy.value = true
  pending = api('data/live', { method: 'POST' })
    .then((r) => { if (r?.status === 'updated') window.dispatchEvent(new Event('pf-synced')); return r })
    .catch(() => null)
    .finally(() => { pending = null; liveBusy.value = false })
  return pending
}
