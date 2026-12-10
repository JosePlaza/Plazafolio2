<script setup>
// Reglas de EL PLAN: meta, jubilación, estructura núcleo/satélites, límites y escenarios de la proyección
import { ref, onMounted } from 'vue'
import { Save, RotateCcw, CircleCheck, TriangleAlert } from 'lucide-vue-next'
import { api } from '../lib/api'
import { clearViewCache } from '../lib/useView'
import LogoLoader from './LogoLoader.vue'

const form = ref(null)
const defaults = ref(null)
const busy = ref(false)
const msg = ref(null)
const GROUPS = [
  { title: 'Meta y jubilación', fields: [['goal', 'Meta de patrimonio', '€', 1000], ['planTarget', 'Objetivo de EL PLAN a los 67', '€', 1000], ['retireYear', 'Año en que cumples 67', '', 1]] },
  { title: 'Estructura de la cartera', fields: [['coreCount', 'Acciones del núcleo', 'nº', 1], ['coreWeight', 'Peso de cada acción del núcleo', '%', 0.5], ['satelliteCount', 'Acciones satélite', 'nº', 1], ['satelliteWeight', 'Peso de cada satélite', '%', 0.5], ['weightTolerance', 'Margen antes de avisar', 'pp', 0.5], ['positionMax', 'Peso máximo de una posición', '%', 0.5]] },
  { title: 'Límites concretos', fields: [['jeqpTarget', 'JEQP: objetivo', '%', 0.5], ['jeqpMax', 'JEQP: máximo', '%', 0.5], ['btcMin', 'Bitcoin: objetivo mínimo', '%', 0.5], ['btcMax', 'Bitcoin: objetivo máximo', '%', 0.5], ['btcReview', 'Bitcoin: revisar a partir de', '%', 0.5]] },
  { title: 'Proyección', fields: [['s0', 'Escenario prudente', '% / año', 0.5], ['s1', 'Escenario base', '% / año', 0.5], ['s2', 'Escenario optimista', '% / año', 0.5], ['withdrawal', 'Retirada anual a los 67', '%', 0.5]] },
]
const toForm = (r) => ({ ...r, s0: r.scenarios?.[0], s1: r.scenarios?.[1], s2: r.scenarios?.[2] })
onMounted(async () => {
  try { const r = await api('settings'); form.value = toForm(r.rules); defaults.value = r.defaults } catch (e) { msg.value = { ok: false, text: e.message } }
})
async function save() {
  busy.value = true; msg.value = null
  try {
    const { s0, s1, s2, ...rest } = form.value
    const r = await api('settings', { method: 'POST', body: { rules: { ...rest, scenarios: [s0, s1, s2] } } })
    form.value = toForm(r.rules)
    clearViewCache()
    msg.value = { ok: true, text: 'Reglas guardadas. Plan, Resumen y Análisis ya usan los valores nuevos.' }
  } catch (e) { msg.value = { ok: false, text: e.message } } finally { busy.value = false }
}
const reset = () => { form.value = toForm(defaults.value); msg.value = { ok: true, text: 'Valores de EL PLAN 2.0 cargados. Pulsa «Guardar» para aplicarlos.' } }
</script>

<template>
  <div class="pf-card rules">
    <h2 class="h3">Reglas del plan</h2>
    <p class="body-sm muted">Las usa Plan para avisarte y para la proyección. Deja un peso vacío si no quieres que se compruebe.</p>
    <LogoLoader v-if="!form && !msg" :size="40" :block="false" label="" />
    <form v-else-if="form" @submit.prevent="save">
      <fieldset v-for="g in GROUPS" :key="g.title">
        <legend class="pf-overline">{{ g.title }}</legend>
        <div class="grid">
          <label v-for="f in g.fields" :key="f[0]" class="pf-field">
            <span class="lbl">{{ f[1] }}</span>
            <span class="inp"><input v-model.number="form[f[0]]" class="pf-input pf-num" type="number" :step="f[3]" min="0" inputmode="decimal" /><em v-if="f[2]">{{ f[2] }}</em></span>
          </label>
        </div>
      </fieldset>
      <fieldset>
        <legend class="pf-overline">Se dejan diluir</legend>
        <label class="pf-field wide"><span class="lbl">Tickers sin aportaciones (separados por comas)</span><input v-model="form.dilute" class="pf-input" type="text" placeholder="MAIN, BAM, CUBE, NTGY" /></label>
      </fieldset>
      <div class="actions">
        <button type="submit" class="pf-btn pf-btn--primary" :disabled="busy"><Save :size="18" :stroke-width="1.75" /> {{ busy ? 'Guardando…' : 'Guardar' }}</button>
        <button type="button" class="pf-btn pf-btn--ghost" :disabled="busy" @click="reset"><RotateCcw :size="18" :stroke-width="1.75" /> Valores de EL PLAN 2.0</button>
      </div>
    </form>
    <p v-if="msg" class="msg body-sm" :class="msg.ok ? 'ok' : 'err'" role="status"><component :is="msg.ok ? CircleCheck : TriangleAlert" :size="16" :stroke-width="1.75" /> {{ msg.text }}</p>
  </div>
</template>

<style scoped>
.rules { display: flex; flex-direction: column; gap: var(--space-3); }
.rules .h3, .rules > p { margin: 0; }
form { display: flex; flex-direction: column; gap: var(--space-5); }
fieldset { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-3); }
legend { padding: 0; margin-bottom: var(--space-3); }
.grid { display: grid; grid-template-columns: 1fr; gap: var(--space-3) var(--space-4); }
.pf-field { min-width: 0; }
.lbl { font-size: 13px; color: var(--ink-muted); }
.inp { display: flex; align-items: center; gap: var(--space-2); }
.inp input { flex: 1; min-width: 0; text-align: right; }
.inp em { font-style: normal; font-size: 12px; color: var(--ink-subtle); min-width: 44px; }
.wide { max-width: 520px; }
.actions { display: flex; flex-wrap: wrap; gap: var(--space-3); }
.msg { display: flex; align-items: center; gap: var(--space-2); margin: 0; }
.msg.ok { color: var(--gain); } .msg.err { color: var(--loss); }
@media (min-width: 700px) { .grid { grid-template-columns: repeat(2, 1fr); } }
@media (min-width: 1100px) { .grid { grid-template-columns: repeat(3, 1fr); } }
</style>
