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

// Fechas 'YYYY-MM-DD' agrupadas por mes, en el orden en que llegan
export const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const WD = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB']
export const weekday = (s) => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return WD[new Date(y, m - 1, d).getDay()] }
export function byMonth(list, get = (x) => x.date) {
  const out = []
  for (const item of list) {
    const key = String(get(item)).slice(0, 7)
    let g = out.at(-1)
    if (!g || g.key !== key) { g = { key, month: MONTHS[+key.slice(5, 7) - 1], year: key.slice(0, 4), items: [] }; out.push(g) }
    g.items.push(item)
  }
  return out
}

// Degradado de marca (naranja → azul) para líneas de Highcharts, de izquierda a derecha
export const brandGradient = () => ({ linearGradient: { x1: 0, y1: 0, x2: 1, y2: 0 }, stops: [[0, css('brand-orange')], [0.25, css('brand-coral')], [0.5, css('brand-magenta')], [0.75, css('brand-violet')], [1, css('brand-blue')]] })
