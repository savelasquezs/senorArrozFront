<template>
  <main class="min-h-dvh bg-stone-50 px-4 py-7 text-slate-900">
    <div class="mx-auto max-w-3xl">
      <header class="mb-6 flex items-center gap-3">
        <img :src="'/favicon.png'" alt="" class="h-11 w-11 rounded-xl" />
        <div><b class="text-lg">Señor Arroz</b><p class="text-xs text-slate-600">{{privateCase?'Consulta privada':'Domicilios · Consulta privada'}}</p></div>
      </header>
      <DisciplinaryPortal v-if="portal" :id="id" :session="portal.session" :initial="portal.record" :evidence-number="evidenceNumber" @close="close" />
      <section v-else-if="!record" class="mx-auto mt-[9vh] max-w-sm rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <h1 class="text-xl font-bold">{{ closed ? 'Consulta no disponible' : privateCase ? 'Consulta tu expediente' : 'Consulta tu recorrido' }}</h1>
        <p class="my-3 text-sm leading-relaxed text-slate-600">{{ closed ? 'El enlace venció o fue retirado. Consulta con tu administrador.' : 'Para proteger tu información, solicita un código en tu '+deliveryChannel+' registrado.' }}</p>
        <form v-if="!closed" class="space-y-3" @submit.prevent="submit(sent)">
          <label v-if="sent" class="block text-sm font-semibold">Código de seis dígitos
            <input v-model="code" inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code" maxlength="6" required
              class="mt-2 w-full rounded-xl border border-slate-300 py-3 text-center text-xl tracking-[.35em]" />
          </label>
          <p v-if="sent && privateCase" class="rounded-lg bg-emerald-50 p-3 text-sm leading-relaxed">Al consultar por primera vez la comunicación y sus soportes, el sistema registrará el recibido. Si es una apertura, calculará tu plazo para responder. Recibir no significa aceptar los hechos.</p>
          <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>
          <button :disabled="busy" class="min-h-12 w-full rounded-xl bg-emerald-800 font-semibold text-white disabled:opacity-60">
            {{ busy ? 'Un momento…' : sent ? privateCase ? 'Ver mi expediente' : 'Ver mi recorrido' : 'Solicitar código por '+deliveryChannel }}
          </button>
          <button v-if="sent" type="button" :disabled="busy || wait > 0" class="min-h-11 w-full text-sm font-medium text-emerald-800 disabled:text-slate-500" @click="submit(false)">
            {{ wait ? 'Reenviar en ' + wait + ' s' : 'Solicitar otro código' }}
          </button>
        </form>
      </section>
      <section v-else-if="playback" class="space-y-4">
        <div class="rounded-xl bg-emerald-950 p-5 text-white">
          <h1 class="text-xl font-semibold">{{ record.isStay ? 'Permanencia registrada' : 'Evento de seguimiento' }}</h1>
          <p class="mt-1 text-sm">{{ date(record.startedAt) }} – {{ hour(record.endedAt) }}</p>
          <p v-if="record.isStay" class="mt-2 text-2xl font-bold text-amber-300">{{ formatStayDuration(duration) }}</p>
        </div>
        <DeliveryStaySummary v-if="record.stayContext" :context="record.stayContext" :with-map="!record.points.length" />
        <DeliveryRoutePlayback v-if="record.points.length" :stay-context="record.stayContext" private-view :data="playback" :incident-start="Date.parse(record.startedAt)" :incident-end="Date.parse(record.endedAt)" />
        <p v-else class="rounded-xl bg-amber-50 p-4 text-amber-900">Sin ubicaciones disponibles para este intervalo.</p>
        <p class="text-sm text-slate-600">Solo lectura · Disponible hasta {{ date(record.expiresAt) }} (Colombia)</p>
      </section>
    </div>
  </main>
</template>
<script setup lang="ts">
import { computed, defineAsyncComponent, onUnmounted, ref, shallowRef } from 'vue'
import DeliveryStaySummary from '@/components/delivery/DeliveryStaySummary.vue'
import type { DeliveryStayReview, DeliveryPlaybackResponse, DeliveryPlaybackPoint, TrackingCoverage } from '@/services/MainAPI/deliveryTrackingIncidentsApi'
import { formatStayDuration } from '@/composables/useDeliveryRoutePlayback'
const DeliveryRoutePlayback = defineAsyncComponent(() => import('@/components/delivery/DeliveryRoutePlayback.vue'))
interface Evidence {
  stayContext?: DeliveryStayReview | null
  from:string; to:string; startedAt:string; endedAt:string; serverTime:string; expiresAt:string
  isStay:boolean; radiusMeters:number; averageAccuracyMeters:number; centerLatitude:number|null; centerLongitude:number|null; coverage:TrackingCoverage
  points:Pick<DeliveryPlaybackPoint,'recordedAt'|'latitude'|'longitude'|'accuracyMeters'|'trackingMode'>[]
}
const record = shallowRef<Evidence>()
import DisciplinaryPortal from '@/components/users/DisciplinaryPortal.vue'
import type { PortalRecord } from '@/services/MainAPI/discipline'
const privateCase=location.hash.startsWith('#d-')
const portal=shallowRef<{session:string;record:PortalRecord}>()
const email=privateCase && location.hash.endsWith('/correo')
const deliveryChannel=email?'correo':'WhatsApp'
const link = location.hash.slice(privateCase?3:1,email?-7:undefined)
const evidence = privateCase ? link.match(/\/evidencia\/([1-9]|1\d|20)$/) : null
const evidenceNumber = evidence ? Number(evidence[1]) : undefined
const id = (evidence ? link.slice(0, evidence.index) : link).replace(/^([a-f0-9]{8})([a-f0-9]{4})([a-f0-9]{4})([a-f0-9]{4})([a-f0-9]{12})$/i, '$1-$2-$3-$4-$5')
history.replaceState(null,'',location.pathname)
const closed = ref(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))
const code = ref(''), sent = ref(false), busy = ref(false), error = ref(''), wait = ref(0)
const date = (iso:string) => new Date(iso).toLocaleString('es-CO',{timeZone:'America/Bogota',dateStyle:'medium',timeStyle:'short'})
const hour = (iso:string) => new Date(iso).toLocaleTimeString('es-CO',{timeZone:'America/Bogota',timeStyle:'short'})
const duration = computed(() => record.value ? (Date.parse(record.value.endedAt)-Date.parse(record.value.startedAt))/1000 : 0)
const playback = computed<DeliveryPlaybackResponse | undefined>(() => {
  const r = record.value
  if (!r) return
  const points = r.points.map((p,i) => ({...p,id:i+1,deliverymanId:1,workSessionId:1,syncedAt:null,
    deliveryRouteId:null,batteryLevelPercent:null,headingDegrees:null,gpsEnabled:null,internetAvailable:null}))
  const core = points.filter(p => Date.parse(p.recordedAt) >= Date.parse(r.startedAt) && Date.parse(p.recordedAt) <= Date.parse(r.endedAt))
  return {from:r.from, to:r.to, serverTimezone:'America/Bogota',deliverymen:[{
    deliverymanId:1,deliverymanName:'Mi recorrido',branchId:0,branchName:'',points,events:[],coverage:r.coverage,
    stays:r.isStay && r.centerLatitude != null && r.centerLongitude != null ? [{
      id:1,workSessionId:1,deliveryRouteId:null,startedAt:r.startedAt,endedAt:r.endedAt,isActive:false,
      durationSeconds:duration.value,centerLatitude:r.centerLatitude,centerLongitude:r.centerLongitude,
      radiusMeters:r.radiusMeters,averageAccuracyMeters:r.averageAccuracyMeters,pointCount:core.length,
      firstLocationId:core[0]?.id ?? 0,lastLocationId:core[core.length-1]?.id ?? 0,distanceToBranchMeters:null,
      distanceToOrderMeters:null,classification:'pending_review',orders:[]
    }] : []
  }]}
})
let deadline = 0
const tick = window.setInterval(() => {
  if (wait.value > 0) wait.value--
  if ((portal.value||record.value) && Date.now() >= deadline) close()
},1000)
function close() { portal.value=undefined;record.value = undefined; closed.value = true; code.value = '' }
const abort = new AbortController()
function reopenEvidence() {
  if (!location.hash.startsWith('#d-')) return
  close()
  location.reload()
}
window.addEventListener('pagehide',close)
window.addEventListener('hashchange',reopenEvidence)
onUnmounted(() => {
  abort.abort()
  clearInterval(tick)
  window.removeEventListener('pagehide',close)
  window.removeEventListener('hashchange',reopenEvidence)
})
async function submit(verify:boolean) {
  if (busy.value || closed.value) return
  busy.value = true
  error.value = ''
  try {
    const base = import.meta.env.VITE_API_URL || 'http://localhost:8080/api'
    const response = await fetch(base.replace(/\/$/,'') + (privateCase?'/disciplinary-portal/':'/delivery-cases/') + (verify ? 'verify':'code'), {
      method:'POST',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:abort.signal,
      headers:{'Content-Type':'application/json'},body:JSON.stringify({id,code:verify ? code.value : null,email:email || undefined})
    })
    code.value = ''
    if (response.status === 404) return close()
    if (!response.ok) {
      if (privateCase && response.status === 409 && (await response.json().catch(() => null))?.reason === 'confirm_phone') {
        error.value = 'Abre la campana de la app de domicilios y elige «Confirmar mi WhatsApp». Después vuelve aquí y solicita el código.'
        sent.value = false
        return
      }
      error.value = response.status === 429 ? 'Espera antes de volver a intentarlo.' : response.status === 400 ?
        'Código incorrecto o vencido.' : 'No se pudo completar la solicitud. Inténtalo de nuevo.'
    } else if (verify) {
      const value: Evidence & {session:string;record:PortalRecord} = await response.json()
      deadline = Date.now() + Date.parse(value.expiresAt) - Date.parse(value.serverTime)
      if (!closed.value) {
        if(privateCase)portal.value=value
        else record.value = value
      }
    } else { sent.value = true; wait.value = 45 }
  } catch { error.value = 'Revisa tu conexión e inténtalo de nuevo.' }
  finally { busy.value = false }
}
</script>
