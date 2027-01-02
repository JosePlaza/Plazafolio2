<script setup>
import Num from '../components/Num.vue'
import { ref, computed } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { CalendarClock, CircleCheck } from 'lucide-vue-next'
import { eur, pct, css, byMonth } from '../lib/format'
import { useView } from '../lib/useView'
import AssetAvatar from '../components/AssetAvatar.vue'
import YoyChart from '../components/YoyChart.vue'
import CumulativeChart from '../components/CumulativeChart.vue'
import PayHistoryChart from '../components/PayHistoryChart.vue'
import DateTile from '../components/DateTile.vue'
import LogoLoader from '../components/LogoLoader.vue'

const { d, error } = useView('data/dividends', (r) => Array.isArray(r.months))
const route = useRoute(), router = useRouter()
const TABS = [['resumen', 'Resumen'], ['proximos', 'Próximos cobros'], ['historial', 'Historial']]
const tab = computed(() => (TABS.some((t) => t[0] === route.query.ver) ? route.query.ver : 'resumen'))
const setTab = (v) => router.replace({ query: { ...route.query, ver: v } })
const withInterest = ref((() => { try { return localStorage.getItem('pf-div-int') === '1' } catch { return false } })())
const toggleInterest = () => { withInterest.value = !withInterest.value; try { localStorage.setItem('pf-div-int', withInterest.value ? '1' : '0') } catch {} }
const showAll = ref(false)

const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const fdate = (s) => new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
const year = computed(() => d.value?.asOf.slice(0, 4))
const month = computed(() => Number(d.value?.asOf.slice(5, 7)))
const yearOf = (y) => d.value?.yoy.find((x) => x.year === y)
const sum = (a) => a.reduce((s, v) => s + (v ?? 0), 0)

// Resumen: año en curso frente al anterior a estas alturas
const yoyTitle = computed(() => {
  const cur = yearOf(year.value), prev = yearOf(String(year.value - 1))
  if (!cur) return ''
  const pick = (y, upTo) => sum(y.div.slice(0, upTo)) + (withInterest.value ? sum(y.int.slice(0, upTo)) : 0)
  const now = pick(cur, month.value)
  const what = withInterest.value ? 'en dividendos e intereses' : 'en dividendos'
  if (!prev || !pick(prev, month.value)) return `En ${year.value} llevas ${eur(now, { decimals: 0 })} ${what}`
  const diff = (now / pick(prev, month.value) - 1) * 100
  return `En ${year.value} llevas ${eur(now, { decimals: 0 })} ${what}, un ${Math.abs(diff).toFixed(0)} % ${diff >= 0 ? 'más' : 'menos'} que en ${year.value - 1} a estas alturas`
})

// Quién te paga: los 8 primeros y el resto en «Otros»
const PALETTE = ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'accent', 'chart-2', 'chart-3']
// Quién te paga: con o sin los activos que ya no tienes
const hideSold = ref((() => { try { return localStorage.getItem('pf-div-hide-sold') === '1' } catch { return false } })())
const toggleSold = () => { hideSold.value = !hideSold.value; try { localStorage.setItem('pf-div-hide-sold', hideSold.value ? '1' : '0') } catch {} }
const soldCount = computed(() => (d.value?.payers ?? []).filter((p) => !p.held).length)
const payersShown = computed(() => (d.value?.payers ?? []).filter((p) => !hideSold.value || p.held))
const payersTotal = computed(() => ({ gross: sum(payersShown.value.map((p) => p.totalGross)), tax: sum(payersShown.value.map((p) => p.totalTax)), net: sum(payersShown.value.map((p) => p.totalNet)) }))
const alloc = computed(() => {
  const ps = (d.value?.payers ?? []).filter((p) => p.share > 0).sort((a, b) => b.share - a.share)
  const top = ps.slice(0, 8).map((p, i) => ({ name: p.ticker, share: p.share, net: p.net, color: css(PALETTE[i]) }))
  const rest = ps.slice(8)
  if (rest.length) top.push({ name: `Otros (${rest.length})`, share: sum(rest.map((p) => p.share)), net: sum(rest.map((p) => p.net)), color: css('chart-6') })
  return top
})

// Próximos cobros
const cumTitle = computed(() => {
  const cur = yearOf(year.value), next = yearOf(String(+year.value + 1))
  const tot = (y) => (y ? sum(y.div) + sum(y.int) + sum(y.est) + sum(y.estInt) : 0)
  return next && tot(next) ? `${year.value} cerrará en unos ${eur(tot(cur), { decimals: 0 })} y ${+year.value + 1} rondará los ${eur(tot(next), { decimals: 0 })}` : `${year.value} cerrará en unos ${eur(tot(cur), { decimals: 0 })}`
})
const calendar = computed(() => {
  if (!d.value) return []
  const out = []
  const [y0, m0] = d.value.asOf.split('-').map(Number)
  for (let i = 0; i < 12; i++) {
    const dt = new Date(Date.UTC(y0, m0 - 1 + i, 1)), key = dt.toISOString().slice(0, 7)
    const paid = i === 0 ? d.value.history.filter((p) => p.date.startsWith(key)).map((p) => ({ ...p, paid: true })) : []
    const items = [...paid, ...d.value.forecast.filter((f) => f.date.startsWith(key))].sort((a, b) => a.date.localeCompare(b.date))
    out.push({ key, label: `${MES[dt.getUTCMonth()]}${dt.getUTCMonth() === 0 || i === 0 ? ' ' + dt.getUTCFullYear() : ''}`, items, total: sum(items.map((x) => x.net)) })
  }
  return out
})
const maxMonth = computed(() => Math.max(1, ...calendar.value.map((m) => m.total)))

// Historial
const history = computed(() => (showAll.value ? d.value.history : d.value.history.slice(0, 20)))
const histTitle = computed(() => (d.value?.history.length ? `Llevas ${eur(sum(d.value.history.map((p) => p.net)), { decimals: 0 })} cobrados en dividendos desde ${fdate(d.value.history.at(-1).date)}` : 'Aún no has cobrado dividendos'))
</script>

<template>
  <section class="page dividends">
    <p class="pf-overline">¿Cuánto me paga la cartera?</p>
    <h1 class="h1 page-title">Dividendos</h1>

    <div v-if="error" class="pf-card empty">
      <h2 class="h2">{{ error.status === 401 ? 'Inicia sesión para ver tus dividendos' : 'No se pudieron cargar los datos' }}</h2>
      <p class="body muted">{{ error.status === 401 ? 'Conecta Google Drive en Ajustes.' : error.message }}</p>
      <RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Ir a Ajustes</RouterLink>
    </div>

    <div v-else-if="d && d.empty" class="pf-card empty"><h2 class="h2">Aún no hay datos</h2><RouterLink to="/ajustes" class="pf-btn pf-btn--primary">Sincronizar en Ajustes</RouterLink></div>

    <template v-else-if="d">
      <div class="toolbar">
        <div class="pf-seg" role="tablist" aria-label="Apartado">
          <button v-for="t in TABS" :key="t[0]" role="tab" :aria-pressed="tab === t[0]" :aria-selected="tab === t[0]" @click="setTab(t[0])">{{ t[1] }}</button>
        </div>
      </div>

      <!-- RESUMEN -->
      <template v-if="tab === 'resumen'">
        <div class="kpis">
          <div class="pf-card pf-stat"><p class="pf-overline">Cobrado 12 meses</p><p class="pf-stat__value"><Num :value="d.net12m" /></p>
            <div class="pf-stat__meta">neto · <Num :value="d.gross12m" :decimals="0" /> bruto<template v-if="d.growth != null"> · <span :class="d.growth >= 0 ? 't-gain' : 't-loss'"><Num kind="pct" :value="d.growth" /></span></template></div></div>
          <div class="pf-card pf-stat"><p class="pf-overline">Previsión 12 meses</p><p class="pf-stat__value"><Num :value="d.forward12m" /></p>
            <div class="pf-stat__meta">unos <Num :value="d.monthlyAvg" /> al mes · {{ d.payersCount }} pagadores</div></div>
          <div class="pf-card pf-stat"><p class="pf-overline">Rentabilidad por dividendo</p><p class="pf-stat__value"><Num kind="pct" :value="d.yields?.payers.yield" :sign="false" /></p>
            <div class="pf-stat__meta">de lo que reparte · YoC <Num kind="pct" :value="d.yields?.payers.yoc" :sign="false" /><br>toda la cartera <Num kind="pct" :value="d.yields?.all.yield" :sign="false" /> · YoC <Num kind="pct" :value="d.yields?.all.yoc" :sign="false" /> · bruta prevista</div></div>
          <div class="pf-card pf-stat"><p class="pf-overline">Retenido 12 meses</p><p class="pf-stat__value"><Num :value="d.tax12m" /></p>
            <div class="pf-stat__meta"><Num kind="pct" :value="d.taxRate" :sign="false" /> del bruto · intereses <Num :value="d.interest12m" :decimals="0" /></div></div>
        </div>

        <div class="pf-card block">
          <div class="block-head">
            <h2 class="h3">{{ yoyTitle }}</h2>
            <label class="switch body-sm"><input type="checkbox" role="switch" :checked="withInterest" @change="toggleInterest" /><span class="track" aria-hidden="true" />Incluir intereses</label>
          </div>
          <p class="body-sm muted">Cobros netos de cada mes por año · los meses que faltan, estimados en el color del año más suave</p>
          <YoyChart :yoy="d.yoy" :interest="withInterest" :year="year" />
          <div class="years-wrap"><table class="pf-table years">
            <thead><tr><th>Año</th><th class="is-num">Bruto</th><th class="is-num col-x">Retenido</th><th class="is-num">Neto</th><th class="is-num">Intereses</th></tr></thead>
            <tbody>
              <tr v-for="y in [...d.years].reverse()" :key="y.year"><td class="pf-num">{{ y.year }}</td><td class="is-num">{{ eur(y.gross) }}</td><td class="is-num col-x">{{ eur(y.tax) }}</td><td class="is-num">{{ eur(y.net) }}</td><td class="is-num">{{ eur(y.interest) }}</td></tr>
              <tr class="muted-row"><td>Próximos 12 meses</td><td class="is-num">—</td><td class="is-num col-x">—</td><td class="is-num">{{ eur(d.forward12m) }}</td><td class="is-num">—</td></tr>
            </tbody>
          </table></div>
        </div>

        <div class="pf-card block">
          <h2 class="h3">{{ alloc[0] ? `${alloc[0].name} pone el ${(alloc[0].share * 100).toFixed(0)} % de tus dividendos` : 'Quién te paga' }}</h2>
          <p class="body-sm muted">Quién te paga · reparto de lo cobrado en los últimos 12 meses</p>
          <div class="pf-alloc__bar" role="img" aria-label="Reparto de dividendos por activo">
            <span v-for="a in alloc" :key="a.name" :style="{ flex: a.share, background: a.color }" :title="`${a.name} ${(a.share * 100).toFixed(1)} %`" />
          </div>
          <ul class="pf-legend">
            <li v-for="a in alloc" :key="a.name"><i :style="{ background: a.color }" /><span class="lg-name">{{ a.name }}</span><b>{{ (a.share * 100).toFixed(1).replace('.', ',') }} %</b><em>{{ eur(a.net, { decimals: 0 }) }}</em></li>
          </ul>
          <div class="tbl-tools">
            <span class="body-sm muted">{{ payersShown.length }} {{ payersShown.length === 1 ? 'activo' : 'activos' }}<template v-if="soldCount"> · {{ soldCount }} {{ soldCount === 1 ? 'vendido' : 'vendidos' }}</template></span>
            <label v-if="soldCount" class="switch body-sm"><input type="checkbox" role="switch" :checked="hideSold" @change="toggleSold" /><span class="track" aria-hidden="true" />Ocultar los que ya no tengo</label>
          </div>
          <div class="table-wrap">
            <table class="pf-table payers">
              <thead><tr><th>Activo</th><th class="is-num col-m">Bruto</th><th class="is-num col-m">Retenido</th><th class="is-num">Neto</th><th class="is-num col-m">Yield</th><th class="is-num col-m">YoC</th></tr></thead>
              <tbody><tr v-for="p in payersShown" :key="p.id" :class="{ sold: !p.held }">
                <td><div class="pf-asset"><AssetAvatar :logo="p.logo" :ticker="p.ticker" :size="28" /><div class="who"><span class="name">{{ p.name }}</span><span class="pf-asset__ticker">{{ p.ticker }} · {{ p.payments }} {{ p.payments === 1 ? 'cobro' : 'cobros' }}<template v-if="!p.held"> · vendida</template></span><span v-if="p.held" class="m-only m-meta pf-num"><span class="nw">Yield {{ p.yield != null ? pct(p.yield, { sign: false }) : '—' }}</span> · <span class="nw">YoC {{ p.yoc != null ? pct(p.yoc, { sign: false }) : '—' }}</span></span></div></div></td>
                <td class="is-num col-m">{{ eur(p.totalGross) }}</td>
                <td class="is-num col-m muted">{{ eur(p.totalTax) }}</td>
                <td class="is-num">{{ eur(p.totalNet) }}<div class="m-only m-meta pf-num">bruto {{ eur(p.totalGross) }}</div><div class="m-only m-meta pf-num">ret. {{ eur(p.totalTax) }}</div></td>
                <td class="is-num col-m">{{ p.yield != null ? pct(p.yield, { sign: false }) : '—' }}</td>
                <td class="is-num col-m">{{ p.yoc != null ? pct(p.yoc, { sign: false }) : '—' }}</td>
              </tr></tbody>
              <tfoot><tr><td>Total</td><td class="is-num col-m"><Num :value="payersTotal.gross" /></td><td class="is-num col-m muted"><Num :value="payersTotal.tax" /></td><td class="is-num"><Num :value="payersTotal.net" /></td><td class="col-m" /><td class="col-m" /></tr></tfoot>
            </table>
          </div>
          <p class="body-sm muted">Bruto, retenido y neto: todo lo cobrado de cada activo desde el principio. Yield y YoC: el dividendo bruto previsto para los próximos 12 meses, sobre el valor actual y sobre lo que te costó; son los mismos que en Cartera y Simulaciones.</p>

        </div>
      </template>

      <!-- PRÓXIMOS COBROS -->
      <template v-else-if="tab === 'proximos'">
        <div class="pf-card block">
          <h2 class="h3">{{ cumTitle }}</h2>
          <p class="body-sm muted">Dividendos e intereses netos acumulados en cada año · continua: cobrado; discontinua: estimado</p>
          <CumulativeChart :yoy="d.yoy" :year="year" :month="month" />
        </div>
        <div class="cal">
          <div v-for="m in calendar" :key="m.key" class="pf-card month">
            <div class="m-head"><span class="m-name">{{ m.label }}</span><span class="pf-num">{{ eur(m.total, { decimals: 0 }) }}</span></div>
            <span class="m-bar"><span :style="{ width: `${(m.total / maxMonth) * 100}%` }" /></span>
            <ul v-if="m.items.length">
              <li v-for="p in m.items" :key="p.id + p.date" :class="{ paid: p.paid }">
                <span class="day pf-num">{{ p.date.slice(8) }}</span>
                <AssetAvatar :logo="p.logo" :ticker="p.ticker" :size="22" />
                <span class="tk">{{ p.ticker }}</span>
                <CircleCheck v-if="p.paid" :size="14" :stroke-width="2" class="t-gain" aria-label="cobrado" />
                <span class="pf-num amt">{{ p.paid ? '' : '≈ ' }}{{ eur(p.net) }}</span>
              </li>
            </ul>
            <p v-else class="body-sm muted">Sin cobros previstos</p>
          </div>
        </div>
        <p class="body-sm muted note"><CalendarClock :size="14" :stroke-width="1.75" aria-hidden="true" /> Fechas e importes estimados con tu último cobro de cada activo y los títulos que tienes hoy. Los del mes en curso con ✓ ya están cobrados.</p>
      </template>

      <!-- HISTORIAL -->
      <template v-else>
        <div class="pf-card block">
          <h2 class="h3">{{ histTitle }}</h2>
          <p class="body-sm muted"><span class="key key-a" /> Acumulado &nbsp; <span class="key key-c" /> Cobrado cada día</p>
          <PayHistoryChart :history="d.history" />
        </div>
        <div class="pf-card list-card">
          <table class="pf-table hist">
            <thead><tr><th>Fecha</th><th>Activo</th><th class="is-num col-x">Bruto</th><th class="is-num col-x">Retenido</th><th class="is-num">Neto</th></tr></thead>
            <tbody>
              <template v-for="g in byMonth(history)" :key="g.key">
                <tr class="pf-month-row"><td colspan="5"><span class="pf-month">{{ g.month }} <span>{{ g.year }}</span></span></td></tr>
                <tr v-for="p in g.items" :key="p.id + p.date + p.net">
                  <td class="date-cell"><DateTile :date="p.date" /></td>
                  <td><div class="pf-asset"><AssetAvatar :logo="p.logo" :ticker="p.ticker" :size="28" /><div class="who"><span class="name">{{ p.name }}</span><span class="pf-asset__ticker">{{ p.ticker }}<span class="m-inline"> · <span class="nowrap">bruto {{ eur(p.gross) }}</span></span></span></div></div></td>
                  <td class="is-num col-x">{{ eur(p.gross) }}</td><td class="is-num col-x">{{ eur(p.tax) }}</td><td class="is-num">{{ eur(p.net) }}</td>
                </tr>
              </template>
            </tbody>
          </table>
          <button v-if="d.history.length > 20" class="pf-btn pf-btn--ghost more" @click="showAll = !showAll">{{ showAll ? 'Ver menos' : `Ver los ${d.history.length} cobros` }}</button>
        </div>
      </template>
    </template>

    <LogoLoader v-else label="Calculando tus dividendos" />
  </section>
</template>

<style scoped>
.dividends { display: flex; flex-direction: column; gap: var(--space-4); }
.page-title { margin-bottom: var(--space-2); }
.toolbar .pf-seg { overflow-x: auto; max-width: 100%; }
.toolbar .pf-seg button { white-space: nowrap; flex: none; }
.kpis { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3); }
.kpis .pf-stat { min-width: 0; padding: var(--space-5); }
.kpis .pf-stat .pf-overline { margin: 0; }
.t-gain { color: var(--gain); } .t-loss { color: var(--loss); }
.block { display: flex; flex-direction: column; gap: var(--space-2); }
.block .h3, .block p { margin: 0; }
.block-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--space-3); }
.switch { display: inline-flex; align-items: center; gap: var(--space-2); cursor: pointer; color: var(--ink-muted); user-select: none; }
.switch input { position: absolute; opacity: 0; pointer-events: none; }
.switch .track { position: relative; width: 34px; height: 20px; border-radius: 999px; background: var(--surface-sunken); border: 1px solid var(--line-strong); transition: background .15s; }
.switch .track::after { content: ''; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: var(--ink-subtle); transition: transform .15s, background .15s; }
.switch input:checked + .track { background: var(--accent); border-color: var(--accent); }
.switch input:checked + .track::after { transform: translateX(14px); background: var(--on-accent); }
.switch input:focus-visible + .track { outline: 2px solid var(--focus); outline-offset: 2px; }
.years-wrap { margin-top: var(--space-3); max-width: 100%; overflow-x: auto; }
@media (max-width: 599px) { .years-wrap { margin-left: calc(var(--space-4) * -1); margin-right: calc(var(--space-4) * -1); } .years th, .years td { padding-left: var(--space-3); padding-right: var(--space-3); } }
.muted-row td { color: var(--ink-muted); }
.pf-alloc__bar { margin-top: var(--space-2); }
.pf-alloc__bar span { min-width: 3px; }
.pf-legend li { min-width: 0; }
.pf-legend .lg-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pf-legend b, .pf-legend em { white-space: nowrap; flex: none; }
.pf-legend em { width: auto; min-width: 48px; }
.table-wrap { margin: var(--space-3) calc(var(--space-6) * -1) 0; max-width: calc(100% + var(--space-6) * 2); overflow-x: auto; }
.m-only, .m-inline { display: none; }
.m-meta { font-size: 12px; line-height: 1.4; color: var(--ink-muted); margin-top: 2px; }
.m-meta .nw { white-space: nowrap; }
.who { display: flex; flex-direction: column; min-width: 0; }
.name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 30ch; }
.cal { display: grid; grid-template-columns: 1fr; gap: var(--space-3); }
.month { display: flex; flex-direction: column; gap: var(--space-2); padding: var(--space-4); }
.month p { margin: 0; }
.m-head { display: flex; justify-content: space-between; align-items: baseline; }
.m-name { font-weight: 600; text-transform: capitalize; }
.m-bar { height: 4px; border-radius: 999px; background: var(--surface-sunken); }
.m-bar span { display: block; height: 100%; border-radius: inherit; background: var(--chart-1); }
.month ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.month li { display: flex; align-items: center; gap: var(--space-2); font-size: 13px; }
.month li.paid { opacity: .75; }
.day { width: 20px; color: var(--ink-subtle); font-size: 12px; }
.tk { flex: 1; min-width: 0; font-weight: 500; }
.amt { font-size: 12px; }
.note { display: flex; gap: var(--space-2); align-items: flex-start; margin: 0; }
.note svg { flex: none; margin-top: 3px; }
.key { display: inline-block; width: 14px; height: 2px; vertical-align: middle; margin-right: 4px; border-radius: 2px; background: linear-gradient(90deg, var(--brand-orange), var(--brand-coral), var(--brand-magenta), var(--brand-violet), var(--brand-blue)); }
.key-c { width: 8px; height: 10px; border: 0; background: var(--chart-green); vertical-align: -1px; }
.list-card { padding: var(--space-2) 0; overflow: hidden; }
.nowrap { white-space: nowrap; }
.more { margin: var(--space-2) var(--space-4); }
@media (min-width: 600px) { .cal { grid-template-columns: repeat(2, 1fr); } }
@media (min-width: 900px) { .kpis { grid-template-columns: repeat(4, 1fr); } }
@media (min-width: 1200px) { .cal { grid-template-columns: repeat(3, 1fr); } }
@media (max-width: 599px) { .col-m { display: none; } .m-inline { display: inline; } .hist { width: 100%; } .hist td { vertical-align: top; } .hist td:nth-child(2) { width: 100%; } .hist .pf-asset > :first-child { display: none; } .hist th, .hist td { padding-left: var(--space-3); padding-right: var(--space-3); } .hist .is-num { white-space: nowrap; } .hist .pf-asset { align-items: flex-start; } .hist .who .name { white-space: normal; max-width: none; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.3; } .table-wrap table { width: 100%; } .table-wrap th { white-space: normal; } .table-wrap td:first-child { width: 100%; } .m-only { display: block; } .table-wrap .is-num { white-space: nowrap; vertical-align: top; } .table-wrap td { vertical-align: top; } .table-wrap .pf-asset { align-items: flex-start; } .table-wrap .who .name { white-space: normal; max-width: none; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.3; } .pf-legend { grid-template-columns: 1fr; gap: 0; } .pf-legend li { padding: 7px 0; border-top: 1px solid var(--line); } .table-wrap th, .table-wrap td { padding-left: var(--space-3); padding-right: var(--space-3); } .table-wrap .name { max-width: 13ch; } .col-x { display: none; } .kpis .pf-stat { padding: var(--space-4); } .name { max-width: 18ch; } .table-wrap { margin: var(--space-3) calc(var(--space-4) * -1) 0; max-width: calc(100% + var(--space-4) * 2); } }
.tbl-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-2); margin-top: var(--space-3); }
.payers tr.sold td { color: var(--ink-muted); }
.payers tfoot td { font-weight: 600; border-top: 1px solid var(--line-strong); border-bottom: 0; }
</style>
