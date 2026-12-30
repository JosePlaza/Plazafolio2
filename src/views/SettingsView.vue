<script setup>
import { ref, onMounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { forgetSession } from '../lib/session'
import { RefreshCw, FileSpreadsheet, LogOut, CircleCheck, TriangleAlert } from 'lucide-vue-next'
import { api } from '../lib/api'
import { clearViewCache } from '../lib/useView'
import { pickFiles } from '../lib/picker'
import RulesForm from '../components/RulesForm.vue'

const route = useRoute()
const router = useRouter()
const session = ref(null)
const state = ref(null)
const busy = ref('')
const message = ref(null)
const theme = ref((() => { try { return localStorage.getItem('pf-theme') || 'dark' } catch { return 'dark' } })())

const KIND = { portfolio_performance: 'Portfolio Performance', excel: 'Hoja de cartera' }
const fmt = (d) => (d ? new Date(d).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' }) : '—')
const eur = (n) => (n ?? 0).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })

async function load() {
  session.value = await api('session')
  if (session.value.signedIn) state.value = await api('sources').catch((e) => ({ error: e.message }))
}
onMounted(async () => {
  const q = route.query
  if (q.drive === 'conectado') message.value = { ok: true, text: 'Google Drive conectado. Ahora elige tus archivos.' }
  if (q.drive === 'error') message.value = { ok: false, text: q.motivo || 'No se pudo conectar con Google' }
  if (q.drive === 'cancelado') message.value = { ok: false, text: 'Has cancelado la conexión con Google.' }
  try { await load() } catch (e) { session.value = { signedIn: false }; message.value = { ok: false, text: e.message } }
})

const hasFiles = computed(() => state.value?.sources?.some((s) => s.kind === 'portfolio_performance'))

async function choose() {
  busy.value = 'pick'; message.value = null
  try {
    const sel = await pickFiles()
    if (!sel) return
    if (!sel.portfolio) { message.value = { ok: false, text: 'No has elegido ningún archivo .portfolio (el backup no vale).' }; return }
    state.value = await api('sources', { method: 'POST', body: sel })
    await sync(true)
  } catch (e) { message.value = { ok: false, text: e.message } } finally { busy.value = '' }
}
async function sync(force = false) {
  busy.value = 'sync'; message.value = null
  try {
    const r = await api(`sync?trigger=manual${force ? '&force=1' : ''}`, { method: 'POST' })
    message.value = r.status === 'skipped'
      ? { ok: true, text: 'Todo al día: no hay cambios desde la última lectura.' }
      : r.status === 'busy'
      ? { ok: true, text: 'Ya hay una sincronización en marcha; en unos segundos estará al día.' }
      : r.status === 'joined'
      ? { ok: true, text: `Ya había una sincronización en marcha y acaba de terminar: ${r.summary?.posiciones ?? '—'} posiciones, ${r.summary?.movimientos ?? '—'} movimientos, patrimonio ${eur(r.summary?.patrimonio)}.` }
      : { ok: true, text: `Sincronizado: ${r.summary.posiciones} posiciones, ${r.summary.movimientos} movimientos, patrimonio ${eur(r.summary.patrimonio)}.` }
  } catch (e) { message.value = { ok: false, text: e.message } } finally { busy.value = ''; await load() }
}
async function signOut() { await api('session', { method: 'DELETE' }); clearViewCache(); forgetSession(); router.replace('/login') }
function setTheme(t) {
  theme.value = t
  try { localStorage.setItem('pf-theme', t) } catch {}
  document.documentElement.dataset.theme = t === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : t
}
</script>

<template>
  <section class="page settings">
    <p class="pf-overline">Fuentes, meta y grupos</p>
    <h1 class="h1 page-title">Ajustes</h1>

    <p v-if="message" class="note" :class="message.ok ? 'is-ok' : 'is-error'" role="status">
      <component :is="message.ok ? CircleCheck : TriangleAlert" :size="18" :stroke-width="1.75" />{{ message.text }}
    </p>

    <div class="pf-card block">
      <h2 class="h2">Fuentes de datos</h2>
      <template v-if="!session">
        <p class="body muted">Cargando…</p>
      </template>
      <template v-else-if="!session.signedIn">
        <p class="body muted">Plazafolio lee tu archivo de Portfolio Performance y tu hoja de cartera desde Google Drive, en modo solo lectura. Solo verá los archivos que elijas.</p>
        <a class="pf-btn pf-btn--primary" href="/api/google/login">Conectar Google Drive</a>
      </template>
      <template v-else>
        <p class="body muted">Sesión iniciada como <strong>{{ session.email }}</strong>.</p>
        <ul v-if="state?.sources?.length" class="sources">
          <li v-for="s in state.sources" :key="s.kind">
            <FileSpreadsheet :size="20" :stroke-width="1.75" class="muted" />
            <div>
              <div class="body-strong">{{ s.file_name || '—' }}</div>
              <div class="body-sm muted">{{ KIND[s.kind] }} · modificado {{ fmt(s.modified_time) }} · leído {{ fmt(s.last_synced_at) }}</div>
              <div v-if="s.status === 'error'" class="body-sm err">{{ s.error }}</div>
            </div>
            <span class="pf-tag" :class="s.status === 'ok' ? 'pf-tag--accent' : s.status === 'error' ? 'pf-tag--warning' : ''">{{ s.status === 'ok' ? 'Al día' : s.status === 'error' ? 'Error' : 'Pendiente' }}</span>
          </li>
        </ul>
        <p v-else class="body muted">Aún no has elegido archivos. Marca <code>PorfolioV2.portfolio</code> (no el backup) y tu hoja de cartera.</p>
        <div class="actions">
          <button class="pf-btn" :class="hasFiles ? 'pf-btn--secondary' : 'pf-btn--primary'" :disabled="!!busy" @click="choose">
            {{ busy === 'pick' ? 'Abriendo…' : hasFiles ? 'Volver a elegir archivos' : 'Elegir archivos de Drive' }}
          </button>
          <button v-if="hasFiles" class="pf-btn pf-btn--primary" :disabled="!!busy" @click="sync(true)">
            <RefreshCw :size="18" :stroke-width="1.75" :class="{ spin: busy === 'sync' }" />{{ busy === 'sync' ? 'Sincronizando…' : 'Sincronizar ahora' }}
          </button>
        </div>
        <p v-if="state?.lastRun" class="body-sm muted">Última sincronización: {{ fmt(state.lastRun.finished_at || state.lastRun.started_at) }} · {{ state.lastRun.status }}</p>
      </template>
    </div>

    <div class="pf-card block">
      <h2 class="h2">Apariencia</h2>
      <div class="pf-seg" role="group" aria-label="Tema">
        <button v-for="t in [['dark','Oscuro'],['light','Claro'],['system','Sistema']]" :key="t[0]" :aria-pressed="theme === t[0]" @click="setTheme(t[0])">{{ t[1] }}</button>
      </div>
    </div>

    <RulesForm v-if="session?.signedIn" />

    <button v-if="session?.signedIn" class="pf-btn pf-btn--ghost" @click="signOut"><LogOut :size="18" :stroke-width="1.75" />Cerrar sesión</button>
  </section>
</template>

<style scoped>
.settings { max-width: 760px; }
.block { display: flex; flex-direction: column; gap: var(--space-3); margin-bottom: var(--space-4); }
.block .h2, .block p { margin: 0; }
.actions { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.sources { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-3); }
.sources li { display: flex; gap: var(--space-3); align-items: flex-start; }
.sources li > div { flex: 1; min-width: 0; word-break: break-word; }
.note { display: flex; gap: var(--space-2); align-items: center; padding: var(--space-3) var(--space-4); border-radius: var(--radius-md); margin: 0 0 var(--space-4); }
.is-ok { background: var(--gain-soft); color: var(--ink); }
.is-ok svg { color: var(--gain); flex: none; }
.is-error { background: var(--loss-soft); color: var(--ink); }
.is-error svg { color: var(--loss); flex: none; }
.err { color: var(--loss); }
code { font-family: var(--font-mono); font-size: 13px; }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
