import { createRouter, createWebHistory } from 'vue-router'
import Section from '../views/SectionView.vue'
import Privacy from '../views/PrivacyView.vue'
import Settings from '../views/SettingsView.vue'

export const sections = [
  { path: '/', name: 'resumen', label: 'Resumen', icon: 'LayoutDashboard', question: '¿Cuánto tengo y cómo va?', tab: true },
  { path: '/cartera', name: 'cartera', label: 'Cartera', icon: 'BriefcaseBusiness', question: '¿Qué tengo?', tab: true },
  { path: '/dividendos', name: 'dividendos', label: 'Dividendos', icon: 'HandCoins', question: '¿Cuánto me paga la cartera?', tab: true },
  { path: '/ranking', name: 'ranking', label: 'Ranking', icon: 'ChartColumn', question: '¿Qué está más barato para comprar?', tab: true },
  { path: '/plan', name: 'plan', label: 'Plan', icon: 'Target', question: '¿Qué hago este mes?', tab: true },
  { path: '/movimientos', name: 'movimientos', label: 'Movimientos', icon: 'ArrowLeftRight', question: '¿Qué he hecho con mi dinero?' },
  { path: '/analisis', name: 'analisis', label: 'Análisis', icon: 'ChartLine', question: '¿Lo estoy haciendo bien?' },
  { path: '/ajustes', name: 'ajustes', label: 'Ajustes', icon: 'Settings', question: 'Fuentes, meta y grupos' },
]

export default createRouter({
  history: createWebHistory(),
  routes: [
    ...sections.map((s) => ({ path: s.path, name: s.name, component: s.name === 'ajustes' ? Settings : s.name === 'resumen' ? () => import('../views/SummaryView.vue') : s.name === 'cartera' ? () => import('../views/PortfolioView.vue') : s.name === 'dividendos' ? () => import('../views/DividendsView.vue') : s.name === 'analisis' ? () => import('../views/AnalysisView.vue') : s.name === 'ranking' ? () => import('../views/RankingView.vue') : s.name === 'plan' ? () => import('../views/PlanView.vue') : s.name === 'movimientos' ? () => import('../views/MovementsView.vue') : Section, meta: s })),
    { path: '/privacidad', name: 'privacidad', component: Privacy, meta: { label: 'Privacidad' } },
    { path: '/cartera/:key', name: 'activo', component: () => import('../views/AssetView.vue'), meta: { label: 'Activo' } },
    { path: '/analisis/ranking', redirect: '/ranking' },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})
