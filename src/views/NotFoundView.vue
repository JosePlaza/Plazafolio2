<script setup>
// Página 404: una cotización que sube y se desploma hasta cero, con salida rápida a las secciones de la app
import { computed } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { LayoutDashboard, BriefcaseBusiness, HandCoins, ChartColumn, Target, Calculator, ArrowLeftRight, ChartLine, Settings, ArrowLeft } from 'lucide-vue-next'
import { sections } from '../router'

const route = useRoute(), router = useRouter()
const ICONS = { LayoutDashboard, BriefcaseBusiness, HandCoins, ChartColumn, Target, Calculator, ArrowLeftRight, ChartLine, Settings }
const links = sections.filter((s) => s.name !== 'resumen')
const path = computed(() => route.fullPath.length > 48 ? `${route.fullPath.slice(0, 45)}…` : route.fullPath)
const back = () => (window.history.length > 1 ? router.back() : router.push('/'))

// Cotización inventada: sube con altibajos y, en el último tramo, cae a plomo
const W = 640, H = 220
const pts = [8, 14, 11, 22, 19, 30, 26, 38, 35, 47, 43, 55, 52, 63, 60, 72, 69, 80, 77, 86]
const step = 360 / (pts.length - 1)
const y = (v) => H - 30 - (v / 100) * (H - 60)
const rise = pts.map((v, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')
const peakX = 360, peakY = y(pts.at(-1)), floorY = H - 30
const line = `${rise} L${peakX + 34} ${(peakY + 18).toFixed(1)} L${peakX + 52} ${(peakY + 6).toFixed(1)} L${peakX + 96} ${floorY}`
const area = `${line} L${peakX + 96} ${H} L0 ${H} Z`
</script>

<template>
  <section class="page nf">
    <div class="pf-card hero-404">
      <svg class="chart" :viewBox="`0 0 ${W} ${H}`" role="img" aria-label="Gráfica de una cotización que sube y cae hasta cero">
        <defs>
          <linearGradient id="nf-stroke" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stop-color="var(--brand-orange)" /><stop offset=".3" stop-color="var(--brand-coral)" />
            <stop offset=".55" stop-color="var(--brand-magenta)" /><stop offset=".8" stop-color="var(--brand-violet)" /><stop offset="1" stop-color="var(--brand-blue)" />
          </linearGradient>
          <linearGradient id="nf-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stop-color="var(--brand-magenta)" stop-opacity=".22" /><stop offset="1" stop-color="var(--brand-magenta)" stop-opacity="0" />
          </linearGradient>
        </defs>
        <g class="grid"><line v-for="g in 4" :key="g" x1="0" :x2="W" :y1="g * 44" :y2="g * 44" /></g>
        <path class="area" :d="area" fill="url(#nf-fill)" />
        <path class="line" :d="line" fill="none" stroke="url(#nf-stroke)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" pathLength="1" />
        <line class="flat" :x1="peakX + 96" :x2="W - 8" :y1="floorY" :y2="floorY" />
        <circle class="dot" :cx="W - 8" :cy="floorY" r="5" />
        <text class="tag" :x="W - 8" :y="floorY - 16" text-anchor="end">−100 %</text>
      </svg>
      <p class="code pf-num" aria-hidden="true">404</p>
    </div>

    <div class="copy">
      <p class="pf-overline">Error 404</p>
      <h1 class="h1">Esta página ya no cotiza</h1>
      <p class="body muted">La dirección <code>{{ path }}</code> no existe en Plazafolio. Puede que esté mal escrita o que la sección haya cambiado de sitio. Tu cartera sigue igual.</p>
      <div class="actions">
        <RouterLink to="/" class="pf-btn pf-btn--primary"><LayoutDashboard :size="18" :stroke-width="1.75" />Ir al Resumen</RouterLink>
        <button type="button" class="pf-btn pf-btn--ghost" @click="back"><ArrowLeft :size="18" :stroke-width="1.75" />Volver atrás</button>
      </div>
    </div>

    <nav class="jump" aria-label="Secciones">
      <p class="body-sm muted">O ve directamente a</p>
      <ul>
        <li v-for="s in links" :key="s.name">
          <RouterLink :to="s.path" class="pf-card jump-card">
            <component :is="ICONS[s.icon]" :size="20" :stroke-width="1.75" aria-hidden="true" />
            <span><b>{{ s.label }}</b><small class="muted">{{ s.question }}</small></span>
          </RouterLink>
        </li>
      </ul>
    </nav>
  </section>
</template>

<style scoped>
.nf { display: flex; flex-direction: column; gap: var(--space-6); max-width: 880px; }
.hero-404 { position: relative; padding: var(--space-4) var(--space-4) 0; overflow: hidden; }
.chart { display: block; width: 100%; height: auto; }
.grid line { stroke: var(--line); stroke-width: 1; stroke-dasharray: 2 6; }
.line { stroke-dasharray: 1; stroke-dashoffset: 1; animation: draw 1.6s cubic-bezier(.65, 0, .35, 1) .15s forwards; }
.area { opacity: 0; animation: fade .6s ease 1.2s forwards; }
.flat { stroke: var(--loss); stroke-width: 2; stroke-dasharray: 6 6; opacity: 0; animation: fade .4s ease 1.7s forwards; }
.dot { fill: var(--loss); opacity: 0; animation: fade .3s ease 1.9s forwards, pulse 2s ease 2.2s infinite; transform-origin: center; transform-box: fill-box; }
.tag { fill: var(--loss); font-family: var(--font-mono); font-size: 14px; font-weight: 600; opacity: 0; animation: fade .3s ease 1.9s forwards; }
.code { position: absolute; top: var(--space-3); left: var(--space-5); margin: 0; font-size: clamp(56px, 12vw, 112px); line-height: 1; font-weight: 600; letter-spacing: -.04em;
  background: linear-gradient(90deg, var(--brand-orange), var(--brand-magenta) 55%, var(--brand-blue)); -webkit-background-clip: text; background-clip: text; color: transparent; opacity: .95; }
.copy { display: flex; flex-direction: column; gap: var(--space-2); }
.copy .h1, .copy p { margin: 0; }
.copy code { font-family: var(--font-mono); font-size: 13px; background: var(--surface-sunken); border: 1px solid var(--line); padding: 1px 6px; border-radius: var(--radius-xs); color: var(--ink); word-break: break-all; }
.actions { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-top: var(--space-3); }
.actions .pf-btn { display: inline-flex; align-items: center; gap: var(--space-2); text-decoration: none; }
.jump ul { list-style: none; margin: var(--space-2) 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: var(--space-2); }
.jump-card { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-4); text-decoration: none; color: var(--ink); transition: border-color .15s ease, transform .15s ease; }
.jump-card:hover { border-color: color-mix(in srgb, var(--brand-violet) 55%, var(--line)); transform: translateY(-1px); }
.jump-card svg { flex: none; color: var(--ink-muted); }
.jump-card span { display: flex; flex-direction: column; min-width: 0; }
.jump-card b { font-weight: 600; font-size: 14px; }
.jump-card small { font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@keyframes draw { to { stroke-dashoffset: 0; } }
@keyframes fade { to { opacity: 1; } }
@keyframes pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.5); } }
@media (prefers-reduced-motion: reduce) { .line, .area, .flat, .dot, .tag { animation: none; opacity: 1; stroke-dashoffset: 0; } }
@media (max-width: 699px) { .hero-404 { padding: var(--space-3) var(--space-2) 0; } .code { left: var(--space-3); } }
</style>
