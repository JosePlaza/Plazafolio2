// Estado de la sesión en el navegador (se pregunta una vez y se reutiliza)
import { api } from './api'
let current = null
// Si el servidor no contesta en 8 s (red mala), se sigue como sin conexión en vez de dejar la navegación esperando;
// si de verdad no hay sesión, la primera llamada a los datos devuelve 401 y lleva al login
const timeout = (ms) => new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error('timeout'), { status: 0 })), ms))
export function sessionState(force = false) {
  if (force || !current) {
    const p = Promise.race([api('session'), timeout(8000)])
      .catch((e) => (e.status === 0 || !navigator.onLine ? { signedIn: true, offline: true } : { signedIn: false }))
    current = p
    // un fallo de red no se queda guardado: la siguiente navegación vuelve a preguntar
    p.then((r) => { if (r.offline && current === p) current = null })
  }
  return current
}
export function forgetSession() { current = Promise.resolve({ signedIn: false }) }
