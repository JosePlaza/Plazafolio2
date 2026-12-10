// Formato es-ES y modo privado
import { ref } from 'vue'
export const privateMode = ref((() => { try { return localStorage.getItem('pf-private') === '1' } catch { return false } })())
export function togglePrivate() {
  privateMode.value = !privateMode.value
  try { localStorage.setItem('pf-private', privateMode.value ? '1' : '0') } catch {}
}
const nf = (min, max) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: 'always' })
const n2 = nf(2, 2), n0 = nf(0, 0)
export const eur = (n, { decimals = 2, sign = false, hide = true } = {}) => {
  if (n == null) return '—'
  if (hide && privateMode.value) return '••••• €'
  const s = (decimals ? n2 : n0).format(Math.abs(n))
  return `${n < 0 ? '−' : sign && n > 0 ? '+' : ''}${s} €`
}
export const pct = (n, { sign = true } = {}) => (n == null ? '—' : `${n < 0 ? '−' : sign && n > 0 ? '+' : ''}${n2.format(Math.abs(n))} %`)
export const tone = (n) => (n == null || Math.abs(n) < 0.005 ? 'flat' : n > 0 ? 'gain' : 'loss')
export const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim()
