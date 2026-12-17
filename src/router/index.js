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
    { path: '/:pathMatch(.*)*', redirect: '/' },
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

export default router
