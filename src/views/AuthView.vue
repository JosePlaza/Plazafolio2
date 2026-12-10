<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { Eye, EyeOff, CircleCheck, TriangleAlert, Mail, ArrowLeft } from 'lucide-vue-next'
import { api } from '../lib/api'
import { sessionState } from '../lib/session'
import { clearViewCache } from '../lib/useView'
import AuthPattern from '../components/AuthPattern.vue'
import logo from '../assets/logo.svg'

const route = useRoute(), router = useRouter()
const mode = computed(() => route.name) // login | registro | recuperar | restablecer
const TEXT = {
  login: ['Entra en tu cartera', 'Con tu email y contraseña, o con Google.'],
  registro: ['Crea tu cuenta', 'Plazafolio es privado: solo tu email puede registrarse.'],
  recuperar: ['Recupera tu contraseña', 'Te enviaremos un enlace para crear una nueva.'],
  restablecer: ['Nueva contraseña', 'Elige una contraseña de al menos 8 caracteres.'],
}
const email = ref('')
const password = ref('')
const repeat = ref('')
const show = ref(false)
const busy = ref(false)
const msg = ref(null)   // { ok, text }
const sent = ref(false) // pantalla de «revisa tu correo»
const token = ref(null)

watch(mode, () => { msg.value = null; sent.value = false; password.value = ''; repeat.value = '' })
onMounted(() => {
  const q = route.query
  if (q.confirmado) msg.value = { ok: true, text: 'Email confirmado. Ya puedes entrar.' }
  if (q.error) msg.value = { ok: false, text: String(q.error) }
  // Los enlaces de Supabase traen los datos tras «#»
  const h = new URLSearchParams(location.hash.slice(1))
  if (h.get('error_description')) msg.value = { ok: false, text: /expired|invalid/i.test(h.get('error_code') ?? h.get('error_description')) ? 'El enlace ha caducado o ya se usó: pide uno nuevo.' : h.get('error_description') }
  if (h.get('access_token')) token.value = h.get('access_token')
  if (location.hash) history.replaceState(null, '', location.pathname + location.search)
  if (mode.value === 'restablecer' && !token.value && !msg.value) msg.value = { ok: false, text: 'Abre esta página desde el enlace que te enviamos por email.' }
})

const strength = computed(() => {
  const p = password.value
  let s = 0
  if (p.length >= 8) s++; if (p.length >= 12) s++; if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++; if (/\d/.test(p)) s++; if (/[^A-Za-z0-9]/.test(p)) s++
  return { n: Math.min(4, s), label: ['Muy débil', 'Débil', 'Aceptable', 'Buena', 'Muy buena'][Math.min(4, s)] }
})
const needsNew = computed(() => mode.value === 'registro' || mode.value === 'restablecer')
const mismatch = computed(() => needsNew.value && repeat.value && repeat.value !== password.value)

async function submit() {
  msg.value = null
  if (needsNew.value && password.value.length < 8) { msg.value = { ok: false, text: 'La contraseña debe tener al menos 8 caracteres.' }; return }
  if (needsNew.value && password.value !== repeat.value) { msg.value = { ok: false, text: 'Las contraseñas no coinciden.' }; return }
  busy.value = true
  try {
    if (mode.value === 'login') {
      await api('session', { method: 'POST', body: { action: 'login', email: email.value, password: password.value } })
      await enter()
    } else if (mode.value === 'registro') {
      const r = await api('session', { method: 'POST', body: { action: 'register', email: email.value, password: password.value } })
      if (r.needsConfirmation) sent.value = true
      else { await api('session', { method: 'POST', body: { action: 'login', email: email.value, password: password.value } }); await enter() }
    } else if (mode.value === 'recuperar') {
      await api('session', { method: 'POST', body: { action: 'forgot', email: email.value } })
      sent.value = true
    } else {
      await api('session', { method: 'POST', body: { action: 'reset', accessToken: token.value, password: password.value } })
      await enter()
    }
  } catch (e) { msg.value = { ok: false, text: e.message } } finally { busy.value = false }
}
async function enter() {
  clearViewCache()
  await sessionState(true)
  const next = typeof route.query.next === 'string' && route.query.next.startsWith('/') && !route.query.next.startsWith('//') ? route.query.next : '/'
  router.replace(next)
}
</script>

<template>
  <div class="auth">
    <aside class="brand-side" aria-hidden="true">
      <AuthPattern />
      <div class="brand-copy">
        <img :src="logo" alt="" />
        <p class="claim">Tu cartera,<br />clara.</p>
        <p class="sub">Patrimonio, dividendos y plan en un solo sitio. Solo lectura: tus datos siguen en Portfolio Performance y tu Excel.</p>
      </div>
    </aside>

    <main class="form-side">
      <div class="form-wrap">
        <div class="mobile-brand"><img :src="logo" alt="" /><span>Plazafolio</span></div>

        <!-- Revisa tu correo -->
        <template v-if="sent">
          <span class="mail-icon"><Mail :size="28" :stroke-width="1.75" /></span>
          <h1 class="h2">Revisa tu correo</h1>
          <p class="body muted">
            <template v-if="mode === 'registro'">Te hemos enviado un enlace a <b>{{ email }}</b> para confirmar la cuenta. Después, vuelve aquí y entra.</template>
            <template v-else>Si <b>{{ email }}</b> tiene cuenta en Plazafolio, te llegará un enlace para crear una contraseña nueva. Caduca en una hora.</template>
          </p>
          <p class="body-sm muted">¿No llega? Mira en la carpeta de spam o vuelve a intentarlo en un minuto.</p>
          <RouterLink to="/login" class="pf-btn pf-btn--secondary full"><ArrowLeft :size="18" :stroke-width="1.75" /> Volver a entrar</RouterLink>
        </template>

        <template v-else>
          <h1 class="h2">{{ TEXT[mode][0] }}</h1>
          <p class="body muted lead">{{ TEXT[mode][1] }}</p>

          <p v-if="msg" class="msg body-sm" :class="msg.ok ? 'ok' : 'err'" role="alert">
            <component :is="msg.ok ? CircleCheck : TriangleAlert" :size="18" :stroke-width="1.75" /> <span>{{ msg.text }}</span>
          </p>

          <template v-if="mode === 'login'">
            <a class="pf-btn pf-btn--secondary full google" href="/api/google/login?next=app">
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
              Continuar con Google
            </a>
            <div class="sep body-sm muted"><span>o con tu email</span></div>
          </template>

          <form novalidate @submit.prevent="submit">
            <label v-if="mode !== 'restablecer'" class="pf-field">
              <span class="lbl">Email</span>
              <input v-model.trim="email" class="pf-input" type="email" autocomplete="email" inputmode="email" required placeholder="tu@email.com" />
            </label>
            <label v-if="mode !== 'recuperar'" class="pf-field">
              <span class="lbl-row"><span class="lbl">{{ needsNew ? 'Contraseña nueva' : 'Contraseña' }}</span><RouterLink v-if="mode === 'login'" to="/recuperar" class="link body-sm">¿La has olvidado?</RouterLink></span>
              <span class="pw">
                <input v-model="password" class="pf-input" :type="show ? 'text' : 'password'" :autocomplete="needsNew ? 'new-password' : 'current-password'" required minlength="8" />
                <button type="button" class="eye" :aria-label="show ? 'Ocultar contraseña' : 'Mostrar contraseña'" @click="show = !show"><component :is="show ? EyeOff : Eye" :size="18" :stroke-width="1.75" /></button>
              </span>
              <span v-if="needsNew && password" class="meter" :data-n="strength.n"><i v-for="k in 4" :key="k" :class="{ on: k <= strength.n }" /><em>{{ strength.label }}</em></span>
            </label>
            <label v-if="needsNew" class="pf-field" :class="{ 'pf-field--error': mismatch }">
              <span class="lbl">Repite la contraseña</span>
              <input v-model="repeat" class="pf-input" :type="show ? 'text' : 'password'" autocomplete="new-password" required />
              <span v-if="mismatch" class="pf-field__help">No coincide con la anterior</span>
            </label>
            <button type="submit" class="pf-btn pf-btn--primary full" :disabled="busy || (mode === 'restablecer' && !token)">
              {{ busy ? 'Un momento…' : { login: 'Entrar', registro: 'Crear cuenta', recuperar: 'Enviar enlace', restablecer: 'Guardar y entrar' }[mode] }}
            </button>
          </form>

          <p class="foot body-sm muted">
            <template v-if="mode === 'login'">¿Primera vez? <RouterLink to="/registro" class="link">Crea tu cuenta</RouterLink></template>
            <template v-else-if="mode === 'registro'">¿Ya tienes cuenta? <RouterLink to="/login" class="link">Entra</RouterLink></template>
            <template v-else><RouterLink to="/login" class="link">Volver a entrar</RouterLink></template>
          </p>
        </template>
        <p class="legal body-sm muted"><RouterLink to="/privacidad" class="link">Privacidad</RouterLink></p>
      </div>
    </main>
  </div>
</template>

<style scoped>
.auth { min-height: 100dvh; display: grid; grid-template-columns: 1fr; background: var(--bg); }
.brand-side { display: none; position: relative; overflow: hidden; background: var(--surface); border-right: 1px solid var(--line); }
.brand-side :deep(svg) { position: absolute; inset: 0; width: 100%; height: 100%; opacity: .85;
  -webkit-mask-image: linear-gradient(200deg, #000 15%, rgba(0,0,0,.35) 45%, transparent 68%); mask-image: linear-gradient(200deg, #000 15%, rgba(0,0,0,.35) 45%, transparent 68%); }
.brand-copy { position: absolute; left: var(--space-10); right: var(--space-10); bottom: var(--space-10); display: flex; flex-direction: column; gap: var(--space-3); }
.brand-copy img { width: 44px; height: 44px; }
.claim { margin: 0; font-size: 44px; line-height: 48px; font-weight: 600; letter-spacing: -.02em; color: var(--ink); }
.sub { margin: 0; max-width: 40ch; color: var(--ink-muted); font-size: 15px; line-height: 22px; }
.form-side { display: flex; align-items: center; justify-content: center; padding: calc(env(safe-area-inset-top) + var(--space-8)) var(--space-5) var(--space-8); }
.form-wrap *, .form-wrap *::before, .form-wrap *::after { box-sizing: border-box; }
.form-wrap { width: 100%; max-width: 380px; display: flex; flex-direction: column; gap: var(--space-4); }
.mobile-brand { display: flex; align-items: center; gap: var(--space-2); font-weight: 600; font-size: 18px; margin-bottom: var(--space-4); }
.mobile-brand img { width: 32px; height: 32px; }
.h2 { margin: 0; }
.lead { margin: calc(var(--space-2) * -1) 0 0; }
form { display: flex; flex-direction: column; gap: var(--space-4); }
.pf-field { min-width: 0; }
.lbl { font-size: 13px; font-weight: 500; color: var(--ink); }
.lbl-row { display: flex; justify-content: space-between; align-items: baseline; }
.pf-input { width: 100%; height: 44px; font-size: 15px; }
.pw { position: relative; display: flex; }
.pw .pf-input { padding-right: 44px; }
.eye { position: absolute; right: 4px; top: 4px; width: 36px; height: 36px; display: grid; place-items: center; background: none; border: 0; color: var(--ink-subtle); cursor: pointer; border-radius: var(--radius-sm); }
.eye:hover { color: var(--ink); }
.meter { display: flex; align-items: center; gap: 4px; margin-top: 2px; }
.meter i { flex: 1; height: 4px; border-radius: 2px; background: var(--surface-sunken); }
.meter[data-n="1"] i.on { background: var(--loss); } .meter[data-n="2"] i.on { background: var(--chart-2); }
.meter[data-n="3"] i.on, .meter[data-n="4"] i.on { background: var(--gain); }
.meter em { font-style: normal; font-size: 12px; color: var(--ink-subtle); min-width: 72px; text-align: right; }
.full { width: 100%; justify-content: center; height: 44px; }
.google { gap: var(--space-3); }
.sep { display: flex; align-items: center; gap: var(--space-3); }
.sep::before, .sep::after { content: ''; flex: 1; height: 1px; background: var(--line); }
.msg { display: flex; gap: var(--space-2); align-items: flex-start; margin: 0; padding: var(--space-3); border-radius: var(--radius-sm); }
.msg svg { flex: none; margin-top: 1px; }
.msg.ok { background: var(--gain-soft); color: var(--gain); } .msg.err { background: var(--loss-soft); color: var(--loss); }
.link { color: var(--accent); text-decoration: none; font-weight: 500; }
.link:hover { text-decoration: underline; }
.foot { margin: 0; text-align: center; }
.legal { margin: var(--space-4) 0 0; text-align: center; }
.mail-icon { width: 56px; height: 56px; display: grid; place-items: center; border-radius: 16px; background: var(--accent-soft); color: var(--accent); }
@media (min-width: 900px) {
  .auth { grid-template-columns: minmax(380px, 1fr) minmax(440px, 1fr); }
  .brand-side { display: block; }
  .mobile-brand { display: none; }
}
</style>
