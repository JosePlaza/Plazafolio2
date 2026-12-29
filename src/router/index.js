import { createRouter, createWebHistory } from 'vue-router'
import { sessionState } from '../lib/session'
import Section from '../views/SectionView.vue'
import Privacy from '../views/PrivacyView.vue'
import Settings from '../views/SettingsView.vue'

export const sections = [
  { path: '/', name: 'resumen', label: 'Resumen', icon: 'LayoutDashboard', question: '¿Cuánto tengo y cómo va?', tab: true },
  { path: '/cartera', name: 'cartera', label: 'Cartera', icon: 'BriefcaseBusiness', question: '¿Qué tengo?', tab: true },
  { path: '/dividendos', name: 'dividendos', label: 'Dividendos', icon: 'HandCoins', question: '¿Cuánto me paga la cartera?', tab: true },
  { path: '/ranking', name: 'ranking', label: 'Ranking', icon: 'ChartColumn', question: '¿Qué está más barato para comprar?', tab: true },
  { path: '/plan', name: 'plan', label: 'Plan', icon: 'Target', question: '¿Qué hago este mes?', tab: true },
  { path: '/simulaciones', name: 'simulaciones', label: 'Simulaciones', icon: 'Calculator', question: '¿Y si…?' },
  { path: '/movimientos', name: 'movimientos', label: 'Movimientos', icon: 'ArrowLeftRight', question: '¿Qué he hecho con mi dinero?' },
  { path: '/analisis', name: 'analisis', label: 'Análisis', icon: 'ChartLine', question: '¿Lo estoy haciendo bien?' },
  { path: '/ajustes', name: 'ajustes', label: 'Ajustes', icon: 'Settings', question: 'Fuentes, meta y grupos' },
]

const AUTH = () => import('../views/AuthView.vue')
const router = createRouter({
  history: createWebHistory(),
  routes: [
    ...sections.map((s) => ({ path: s.path, name: s.name, component: s.name === 'ajustes' ? Settings : s.name === 'resumen' ? () => import('../views/SummaryView.vue') : s.name === 'cartera' ? () => import('../views/PortfolioView.vue') : s.name === 'dividendos' ? () => import('../views/DividendsView.vue') : s.name === 'analisis' ? () => import('../views/AnalysisView.vue') : s.name === 'ranking' ? () => import('../views/RankingView.vue') : s.name === 'plan' ? () => import('../views/PlanView.vue') : s.name === 'movimientos' ? () => import('../views/MovementsView.vue') : s.name === 'simulaciones' ? () => import('../views/SimulationsView.vue') : Section, meta: s })),
    { path: '/privacidad', name: 'privacidad', component: Privacy, meta: { label: 'Privacidad', public: true } },
    { path: '/login', name: 'login', component: AUTH, meta: { label: 'Entrar', auth: true, public: true } },
    { path: '/registro', name: 'registro', component: AUTH, meta: { label: 'Crear cuenta', auth: true, public: true } },
    { path: '/recuperar', name: 'recuperar', component: AUTH, meta: { label: 'Recuperar contraseña', auth: true, public: true } },
    { path: '/restablecer', name: 'restablecer', component: AUTH, meta: { label: 'Nueva contraseña', auth: true, public: true } },
    { path: '/cartera/:key', name: 'activo', component: () => import('../views/AssetView.vue'), meta: { label: 'Activo' } },
    { path: '/analisis/ranking', redirect: '/ranking' },
    { path: '/:pathMatch(.*)*', name: 'no-encontrada', component: () => import('../views/NotFoundView.vue'), meta: { label: 'No encontrada' } },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

// Sin sesión, todo lleva al login (y de vuelta a donde ibas); con sesión, el login lleva a la app
router.beforeEach(async (to) => {
  if (to.name === 'restablecer' || to.name === 'privacidad') return true
  const s = await sessionState()
  if (!to.meta.public && !s.signedIn) return { name: 'login', query: to.fullPath !== '/' ? { next: to.fullPath } : {} }
  if (to.meta.auth && s.signedIn && !s.offline) return { path: '/' }
  return true
})

// Tras publicar una versión nueva, la app instalada se actualiza sola y borra los archivos de la anterior.
// Si la página abierta es la antigua, al entrar en una sección pide un archivo que ya no existe y la navegación
// se quedaba parada en silencio. Ahora, en ese caso, se recarga la app directamente en la sección pedida
// (como mucho una vez cada 10 s, para no entrar en bucle si el fallo es otro).
const CHUNK_ERROR = /dynamically imported module|Importing a module script failed|error loading dynamically imported|Unable to preload CSS|Failed to fetch/i
function reloadTo(path) {
  try {
    const last = Number(sessionStorage.getItem('pf-chunk-reload') || 0)
    if (Date.now() - last < 10000) return false
    sessionStorage.setItem('pf-chunk-reload', String(Date.now()))
  } catch {}
  window.location.assign(path)
  return true
}
router.onError((err, to) => { if (CHUNK_ERROR.test(err?.message ?? '')) reloadTo(to?.fullPath ?? window.location.pathname) })

export default router
