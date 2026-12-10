// Estado de la sesión en el navegador (se pregunta una vez y se reutiliza)
import { api } from './api'
let current = null
export function sessionState(force = false) {
  if (force || !current) current = api('session').catch((e) => (e.status === 0 || !navigator.onLine ? { signedIn: true, offline: true } : { signedIn: false }))
  return current
}
export function forgetSession() { current = Promise.resolve({ signedIn: false }) }
