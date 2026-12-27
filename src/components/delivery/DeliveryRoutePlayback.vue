<template>
  <div class="space-y-3">
    <div v-for="driver in data.deliverymen" :key="driver.deliverymanId" v-memo="[driver]" class="space-y-1 text-sm">
      <template v-if="driver.coverage">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <strong>{{ driver.deliverymanName }}</strong>
          <span class="font-semibold text-emerald-700">{{ driver.coverage.percent }}% del intervalo con señal</span>
          <span v-if="driver.coverage.lastPoint" class="text-xs text-slate-600">Último punto {{ formatDateTime(driver.coverage.lastPoint) }}</span>
        </div>
        <details v-if="driver.coverage.gaps.length" class="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
          <summary class="cursor-pointer">{{ driver.coverage.gaps.length }} tramo(s) sin datos · No se puede confirmar movimiento ni permanencia</summary>
          <p v-for="gap in driver.coverage.gaps" :key="gap.from" class="text-xs">{{ formatClock(time(gap.from)) }} – {{ formatClock(time(gap.to)) }} · {{ formatDuration(time(gap.to)-time(gap.from)) }}</p>
        </details>
        <div v-for="r in driver.routes" :key="r.id" class="flex flex-wrap gap-x-3 rounded-lg bg-slate-50 p-2 text-xs text-slate-700">
          <b>Ruta #{{ r.id }} · GPS {{ r.coverage.percent }}%</b>
          <span>{{ r.deliverySeconds == null ? 'Salida o entrega sin confirmar' : 'Hasta última entrega ' + formatStayDuration(r.deliverySeconds) }}</span>
          <span>Regreso {{ r.returnSeconds == null ? 'sin confirmar' : formatStayDuration(r.returnSeconds) }}</span>
          <span v-if="r.durationSeconds != null && r.targetSeconds != null && r.durationSeconds > r.targetSeconds" class="font-semibold text-amber-800">Demora total {{ formatStayDuration(r.durationSeconds - r.targetSeconds) }}</span>
          <span v-else-if="!r.targetSeconds">Sin tiempo estimado</span>
        </div>
      </template>
    </div>
    <div v-if="error" class="flex h-72 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 px-6 text-center text-sm text-amber-800">
      {{ error }}
    </div>
    <div v-else class="relative">
      <div ref="mapContainer" class="h-[min(460px,52dvh)] w-full rounded-xl border border-gray-200" />
      <BaseLoading v-if="initializing" text="Inicializando Google Maps..." class="absolute inset-0 rounded-xl bg-white/80" />
      <button type="button" class="absolute right-3 top-3 rounded-lg bg-white px-3 py-2 text-xs font-semibold shadow" @click="enableFollow">
        {{ engine.followEnabled.value ? 'Siguiendo recorrido' : 'Seguir recorrido' }}
      </button>
    </div>

    <div class="rounded-xl border border-gray-200 bg-white p-3">
      <div v-memo="[data, incidentStart, incidentEnd]" class="relative mb-2 h-3">
        <div v-if="incidentStart != null && incidentEnd != null" class="absolute top-0 h-3 rounded bg-amber-300/70" :style="incidentBandStyle" />
        <i v-for="event in allEvents" :key="event.id" class="absolute top-0 h-3 w-0.5 bg-red-500" :style="{ left: `${percent(time(event.recordedAt))}%` }" :title="event.eventType" />
      </div>
      <input class="w-full accent-emerald-600" type="range" min="0" max="1000" :value="Math.round(engine.progress.value * 1000)" @input="seekSlider" />
      <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-1">
          <BaseButton size="sm" variant="outline" @click="engine.restart">↺</BaseButton>
          <BaseButton size="sm" variant="outline" @click="engine.stepBackward">−10 s</BaseButton>
          <BaseButton size="sm" @click="engine.togglePlayback">{{ engine.isPlaying.value ? 'Pausar' : 'Reproducir' }}</BaseButton>
          <BaseButton size="sm" variant="outline" @click="engine.stepForward">+10 s</BaseButton>
          <BaseButton size="sm" variant="outline" @click="engine.goToEnd">Final</BaseButton>
        </div>
        <div class="flex items-center gap-2 text-xs text-gray-600">
          <span>{{ formatClock(engine.displayTimestamp.value) }} / {{ formatDuration(engine.duration.value) }}</span>
          <select :value="engine.playbackRate.value" class="rounded border border-gray-300 px-2 py-1" @change="engine.setPlaybackRate(Number(($event.target as HTMLSelectElement).value))">
            <option v-for="rate in rates" :key="rate" :value="rate">{{ rate }}x</option>
          </select>
        </div>
      </div>
    </div>

    <div v-if="!privateView" class="flex flex-wrap gap-2">
      <button
        v-for="(deliveryman, index) in data.deliverymen"
        :key="deliveryman.deliverymanId"
        type="button"
        class="flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold"
        :class="hiddenIds.has(deliveryman.deliverymanId) ? 'opacity-40' : ''"
        @click="toggleVisibility(deliveryman.deliverymanId)"
      >
        <i class="h-2.5 w-2.5 rounded-full" :style="{ backgroundColor: colors[index % colors.length] }" />
        {{ deliveryman.deliverymanName }}
      </button>
      <span v-if="hasCurrentRouteOrders" class="flex items-center gap-1 px-2 py-1.5 text-xs text-gray-600"><i class="h-2.5 w-2.5 rounded-full bg-violet-600" /> Pedido de ruta en curso</span>
      <span v-if="hasPreviousRouteOrders" class="flex items-center gap-1 px-2 py-1.5 text-xs text-gray-600"><i class="h-2.5 w-2.5 rounded-full bg-blue-600" /> Pedido de ruta anterior</span>
      <span v-if="hasRelatedOrders" class="flex items-center gap-1 px-2 py-1.5 text-xs text-gray-600"><i class="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Ubicación relacionada</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { supportedStayDuration } from '@/utils/trackingEvidence'
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseLoading from '@/components/ui/BaseLoading.vue'
import type {
  DeliveryStayReview,
  DeliveryPlaybackDeliveryman,
  DeliveryPlaybackOrder,
  DeliveryPlaybackPoint,
  DeliveryPlaybackResponse,
  DeliveryPlaybackStay,
} from '@/services/MainAPI/deliveryTrackingIncidentsApi'
import {
  drawStayOrders,
  stayOrderHtml,
  loadDeliveryMap,
  escapeMapHtml,
  formatStayDuration,
  indexPlayback,
  isPointInsideStay,
  useDeliveryRoutePlayback,
} from '@/composables/useDeliveryRoutePlayback'

const props = defineProps<{
  privateView?: boolean
  stayContext?: DeliveryStayReview | null
  data: DeliveryPlaybackResponse
  incidentStart?: number | null
  incidentEnd?: number | null
  evidencePointIds?: number[]
}>()

interface StayOverlay {
  marker: google.maps.Marker
  circle: google.maps.Circle
  stay: DeliveryPlaybackStay
  duration: number
}

interface DeliverymanMapState {
  timeline: ReturnType<typeof indexPlayback>
  renderedPointCount: number
  nextMarker: number
  markerFrame: number | null
  lastSecond: number
  head: google.maps.Polyline | null
  pointMarkers: Map<number, google.maps.Marker>
  evidenceHalos: Map<number, google.maps.Marker>
  routeLines: google.maps.Polyline[]
  stayMarkers: Map<string, StayOverlay>
  orderMarkers: Map<number, google.maps.Marker>
  activeMarker: google.maps.Marker | null
  activePoint: DeliveryPlaybackPoint | null
}

const mapContainer = ref<HTMLDivElement | null>(null)
const initializing = ref(true)
const error = ref('')
const hiddenIds = reactive(new Set<number>())
const colors = ['#2563eb', '#dc2626', '#059669', '#7c3aed', '#d97706', '#0891b2']
const rates = [0.5, 1, 2, 5, 10, 30, 60]
const start = computed(() => Date.parse(props.data.from))
const end = computed(() => Date.parse(props.data.to))
const engine = useDeliveryRoutePlayback(() => start.value, () => end.value)
const allEvents = computed(() => props.data.deliverymen.flatMap(item => item.events))
const allStayOrders = computed(() => props.stayContext?.orders.length ? [] : props.data.deliverymen.flatMap(item => item.stays.flatMap(stay => stay.orders)))
const hasCurrentRouteOrders = computed(() => allStayOrders.value.some(order => order.roles.includes('current_route')))
const hasPreviousRouteOrders = computed(() => allStayOrders.value.some(order => order.roles.includes('previous_route')))
const hasRelatedOrders = computed(() => allStayOrders.value.some(order => order.roles.includes('related')))
const mapStates = new Map<number, DeliverymanMapState>()
const activePositions = new Map<number, google.maps.LatLngLiteral>()
const pulseMarkers = new Set<google.maps.Marker>()
const evidenceIds = computed(() => new Set(props.evidencePointIds))

let map: google.maps.Map | null = null
let infoWindow: google.maps.InfoWindow | null = null
let reviewMarkers: google.maps.Marker[] = []
let listeners: google.maps.MapsEventListener[] = []
let cameraMovingProgrammatically = false
let cameraMoveToken = 0
let lastCameraMoveAt = 0

const time = Date.parse
const percent = (value: number) => Math.max(0, Math.min(100,
  ((value - start.value) / Math.max(1, end.value - start.value)) * 100))
const incidentBandStyle = computed(() => ({
  left: `${percent(props.incidentStart!)}%`,
  width: `${percent(props.incidentEnd!) - percent(props.incidentStart!)}%`,
}))
const dateFormatter = new Intl.DateTimeFormat('es-CO', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'America/Bogota' })
const formatDateTime = (value: string) => dateFormatter.format(time(value))
const popup = (deliveryman: DeliveryPlaybackDeliveryman, point: DeliveryPlaybackPoint) =>
  props.privateView ? formatDateTime(point.recordedAt) :
  `<div style="max-width:260px;font-size:12px"><b>${escapeMapHtml(deliveryman.deliverymanName)}</b><br>${formatDateTime(point.recordedAt)}<br>${point.latitude.toFixed(6)}, ${point.longitude.toFixed(6)}<br>Precisión: ${point.accuracyMeters == null ? 'sin dato' : `${Math.round(point.accuracyMeters)} m`} · Batería: ${point.batteryLevelPercent == null ? 'sin dato' : `${point.batteryLevelPercent}%`}<br>GPS: ${point.gpsEnabled === false ? 'apagado' : 'activo'} · Internet: ${point.internetAvailable === false ? 'no' : 'sí'}<br>Modo: ${escapeMapHtml(point.trackingMode || 'sin dato')}<br>Sincronización: ${point.syncedAt ? formatDateTime(point.syncedAt) : 'sin dato'}${point.syncedAt && time(point.syncedAt) - time(point.recordedAt) > 60000 ? '<br><b>Enviado offline</b>' : ''}<br>Ruta: ${point.deliveryRouteId ?? '—'} · Jornada: ${point.workSessionId ?? '—'}</div>`

function formatDuration(milliseconds: number) {
  return formatStayDuration(milliseconds / 1000)
}

const clockFormatter = new Intl.DateTimeFormat('es-CO', {
  hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'America/Bogota',
})
const formatClock = (timestamp: number) => clockFormatter.format(timestamp)

function getMapState(driver: DeliveryPlaybackDeliveryman) {
  const deliverymanId = driver.deliverymanId
  const existing = mapStates.get(deliverymanId)
  if (existing) return existing
  const state: DeliverymanMapState = {
    timeline: indexPlayback(driver),
    renderedPointCount: -1,
    nextMarker: 0,
    markerFrame: null,
    lastSecond: -1,
    head: null,
    pointMarkers: new Map(),
    evidenceHalos: new Map(),
    routeLines: [],
    stayMarkers: new Map(),
    orderMarkers: new Map(),
    activeMarker: null,
    activePoint: null,
  }
  mapStates.set(deliverymanId, state)
  return state
}

function clearMapState(state: DeliverymanMapState) {
  if (state.markerFrame != null) cancelAnimationFrame(state.markerFrame)
  state.head?.setMap(null)
  state.pointMarkers.forEach(marker => marker.setMap(null))
  state.evidenceHalos.forEach(marker => marker.setMap(null))
  state.stayMarkers.forEach(({ marker, circle }) => {
    marker.setMap(null)
    circle.setMap(null)
  })
  state.orderMarkers.forEach(marker => marker.setMap(null))
  state.routeLines.forEach(line => line.setMap(null))
  state.activeMarker?.setMap(null)
  state.pointMarkers.clear()
  state.evidenceHalos.clear()
  state.stayMarkers.clear()
  state.orderMarkers.clear()
  state.routeLines = []
  state.activeMarker = null
  state.activePoint = null
  state.renderedPointCount = -1
}

function clearObjects() {
  mapStates.forEach(clearMapState)
  mapStates.clear()
  pulseMarkers.forEach(marker => marker.setMap(null))
  pulseMarkers.clear()
  activePositions.clear()
}

function moveCamera(action: () => void) {
  if (!map) return
  const token = ++cameraMoveToken
  cameraMovingProgrammatically = true
  action()
  google.maps.event.addListenerOnce(map, 'idle', () => {
    if (token === cameraMoveToken) cameraMovingProgrammatically = false
  })
}

function showReviewOrders(fit = false) {
  reviewMarkers.forEach(marker => marker.setMap(null))
  reviewMarkers = []
  const stay = props.stayContext
  if (!map || !infoWindow || !stay || !stay.orders.length || !props.data.deliverymen[0] || hiddenIds.has(props.data.deliverymen[0].deliverymanId)) return
  const bounds = new google.maps.LatLngBounds()
  reviewMarkers = drawStayOrders(map, infoWindow, stay.orders, bounds)
  if (!fit || !reviewMarkers.length) return
  if (stay.centerLatitude != null && stay.centerLongitude != null)
    bounds.extend({ lat: stay.centerLatitude, lng: stay.centerLongitude })
  engine.followEnabled.value = false
  moveCamera(() => map!.fitBounds(bounds, 60))
}

function centerOnRouteStart() {
  if (!map) return
  const starts = props.data.deliverymen
    .filter(item => !hiddenIds.has(item.deliverymanId))
    .map(item => item.points[0])
    .filter((point): point is DeliveryPlaybackPoint => Boolean(point))
  if (!starts.length) return
  if (starts.length === 1) {
    moveCamera(() => {
      map!.setZoom(16)
      map!.panTo({ lat: starts[0]!.latitude, lng: starts[0]!.longitude })
    })
    return
  }
  const bounds = new google.maps.LatLngBounds()
  starts.forEach(point => bounds.extend({ lat: point.latitude, lng: point.longitude }))
  moveCamera(() => map!.fitBounds(bounds, 80))
}

function occurredPointCount(points: number[], timestamp: number) {
  let low = 0
  let high = points.length
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (points[middle]! <= timestamp) low = middle + 1
    else high = middle
  }
  return low
}

function interpolate(a: DeliveryPlaybackPoint, b: DeliveryPlaybackPoint, timestamp: number, start: number, end: number) {
  const ratio = end === start ? 0 : Math.max(0, Math.min(1, (timestamp - start) / (end - start)))
  return {
    lat: a.latitude + (b.latitude - a.latitude) * ratio,
    lng: a.longitude + (b.longitude - a.longitude) * ratio,
  }
}

function createPointMarker(
  deliveryman: DeliveryPlaybackDeliveryman,
  point: DeliveryPlaybackPoint,
  color: string,
  isEvidence: boolean,
) {
  const marker = new google.maps.Marker({
    map,
    position: { lat: point.latitude, lng: point.longitude },
    title: isEvidence ? 'Punto del incidente' : `${deliveryman.deliverymanName} · punto GPS`,
    zIndex: isEvidence ? 21 : 10,
    icon: {
      path: google.maps.SymbolPath.CIRCLE,
      fillColor: isEvidence ? '#ffffff' : color,
      fillOpacity: 1,
      strokeColor: isEvidence ? '#d97706' : '#ffffff',
      strokeWeight: isEvidence ? 3 : 2,
      scale: isEvidence ? 7 : 6,
    },
  })
  marker.addListener('click', () => {
    infoWindow?.setContent(popup(deliveryman, point))
    infoWindow?.open({ map, anchor: marker })
  })
  return marker
}

function createEvidenceHalo(point: DeliveryPlaybackPoint) {
  return new google.maps.Marker({
    map,
    position: { lat: point.latitude, lng: point.longitude },
    title: 'Punto del incidente',
    zIndex: 20,
    icon: {
      path: google.maps.SymbolPath.CIRCLE,
      fillColor: '#fef3c7',
      fillOpacity: .7,
      strokeColor: '#f59e0b',
      strokeWeight: 4,
      scale: 12,
    },
  })
}

function syncRouteLines(state: DeliverymanMapState, points: DeliveryPlaybackPoint[], count: number, color: string) {
  const { gapAfter } = state.timeline
  let start = Math.max(0, state.renderedPointCount)
  if (count < start) {
    state.routeLines.forEach(line => line.setMap(null))
    state.routeLines = []
    start = 0
  }
  for (let i = Math.max(start, 1); i < count; i++) {
    if (gapAfter.has(i - 1)) continue
    const point = points[i]!
    if (i > 1 && !gapAfter.has(i - 2)) {
      state.routeLines[state.routeLines.length - 1]!.getPath().push(new google.maps.LatLng(point.latitude, point.longitude))
      continue
    }
    const previous = points[i - 1]!
    const path = [{ lat: previous.latitude, lng: previous.longitude }, { lat: point.latitude, lng: point.longitude }]
    while (i + 1 < count && !gapAfter.has(i)) {
      i++
      const current = points[i]!
      path.push({ lat: current.latitude, lng: current.longitude })
    }
    state.routeLines.push(new google.maps.Polyline({ map, path, strokeColor: color, strokeWeight: 4 }))
  }
}

function showPointPulse(point: DeliveryPlaybackPoint, color: string) {
  const pulse = new google.maps.Marker({
    map,
    position: { lat: point.latitude, lng: point.longitude },
    zIndex: 25,
    icon: {
      path: google.maps.SymbolPath.CIRCLE,
      fillColor: color,
      fillOpacity: .2,
      strokeColor: color,
      strokeWeight: 2,
      scale: 18,
    },
  })
  pulseMarkers.add(pulse)
  window.setTimeout(() => {
    pulse.setMap(null)
    pulseMarkers.delete(pulse)
  }, 650)
}

function stayDurationSeconds(stay: DeliveryPlaybackStay, playhead: number) {
  return supportedStayDuration(stay, playhead)
}

const roleLabels: Record<string, string> = {
  current_route: 'Pedido de la ruta en curso',
  previous_route: 'Pedido de la ruta anterior',
  related: 'Ubicación relacionada',
}

function orderDescription(order: DeliveryPlaybackOrder) {
  const roles = order.roles.map(role => roleLabels[role]).join(' · ')
  return `<div style="margin-top:6px"><b>${escapeMapHtml(roles)} #${order.orderId}</b><br>${escapeMapHtml(order.address || 'Dirección no disponible')}${order.deliveredAt ? `<br>Entregado: ${formatDateTime(order.deliveredAt)}` : ''}</div>`
}

function stayPopup(deliveryman: DeliveryPlaybackDeliveryman, stay: DeliveryPlaybackStay) {
  const duration = formatStayDuration(stayDurationSeconds(stay, engine.currentTimestamp.value))
  const end = stay.endedAt ? formatDateTime(stay.endedAt) : 'Sin dato'
  const review = props.stayContext
  const relatedOrders = review && Math.abs(time(review.startedAt) - time(stay.startedAt)) < 1000
    ? review.orders.map(o => '<br>' + stayOrderHtml(o)).join('')
    : stay.orders.map(orderDescription).join('')
  return `<div style="max-width:320px;font-size:12px;line-height:1.45"><b>Estadía · ${escapeMapHtml(deliveryman.deliverymanName)}</b><br>Inicio: ${formatDateTime(stay.startedAt)}<br>Evidencia hasta: ${end}<br>Duración respaldada: <b>${duration}</b><br>Puntos agrupados: ${stay.pointCount}<br>Ubicación aproximada: ${stay.centerLatitude.toFixed(6)}, ${stay.centerLongitude.toFixed(6)}<br>Radio observado: ${Math.round(stay.radiusMeters)} m<br>Distancia a sucursal: ${stay.distanceToBranchMeters == null ? 'sin dato' : `${Math.round(stay.distanceToBranchMeters)} m`}<br>Distancia al pedido: ${stay.distanceToOrderMeters == null ? 'sin dato' : `${Math.round(stay.distanceToOrderMeters)} m`}${relatedOrders || '<br>Sin pedidos relacionados'}</div>`
}

function openStay(deliveryman: DeliveryPlaybackDeliveryman, stay: DeliveryPlaybackStay, anchor: google.maps.Marker) {
  infoWindow?.setContent(stayPopup(deliveryman, stay))
  infoWindow?.open({ map, anchor })
}

function syncStayOverlays(
  state: DeliverymanMapState,
  deliveryman: DeliveryPlaybackDeliveryman,
  playhead: number,
) {
  const visibleStays = deliveryman.stays.filter(stay => time(stay.startedAt) <= playhead)
  const desiredStays = new Set(visibleStays.map(stay => String(stay.id)))
  state.stayMarkers.forEach(({ marker, circle }, key) => {
    if (!desiredStays.has(key)) {
      marker.setMap(null)
      circle.setMap(null)
      state.stayMarkers.delete(key)
    }
  })

  visibleStays.forEach(stay => {
    const key = String(stay.id)
    const position = { lat: stay.centerLatitude, lng: stay.centerLongitude }
    let overlay = state.stayMarkers.get(key)
    if (!overlay) {
      const marker = new google.maps.Marker({
        map,
        position,
        zIndex: 24,
        title: 'Ver detalle de la estadía',
        label: {
          text: formatStayDuration(stayDurationSeconds(stay, playhead)),
          color: '#111827',
          fontSize: '12px',
          fontWeight: '700',
        },
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          fillColor: '#fbbf24',
          fillOpacity: .95,
          strokeColor: '#ffffff',
          strokeWeight: 3,
          scale: 22,
        },
      })
      const circle = new google.maps.Circle({
        map,
        center: position,
        radius: Math.max(stay.radiusMeters, 5),
        fillColor: '#facc15',
        fillOpacity: .22,
        strokeColor: '#d97706',
        strokeOpacity: .9,
        strokeWeight: 2,
        clickable: true,
      })
      overlay = { marker, circle, stay, duration: stayDurationSeconds(stay, playhead) }
      state.stayMarkers.set(key, overlay)
      marker.addListener('click', () => openStay(deliveryman, state.stayMarkers.get(key)?.stay || stay, marker))
      circle.addListener('click', () => openStay(deliveryman, state.stayMarkers.get(key)?.stay || stay, marker))
    }
  })

  const orders = new Map<number, DeliveryPlaybackOrder>()
  if (!props.stayContext?.orders.length) visibleStays.flatMap(stay => stay.orders).forEach(order => {
    const current = orders.get(order.orderId)
    orders.set(order.orderId, current
      ? { ...current, roles: [...new Set([...current.roles, ...order.roles])] }
      : order)
  })
  state.orderMarkers.forEach((marker, orderId) => {
    const order = orders.get(orderId)
    if (!order || order.latitude == null || order.longitude == null) {
      marker.setMap(null)
      state.orderMarkers.delete(orderId)
    }
  })
  orders.forEach(order => {
    if (order.latitude == null || order.longitude == null || state.orderMarkers.has(order.orderId)) return
    const role = order.roles.includes('related') ? 'related' : order.roles[0] || 'current_route'
    const styles = role === 'related'
      ? { color: '#059669', label: 'R' }
      : role === 'previous_route'
        ? { color: '#2563eb', label: 'A' }
        : { color: '#7c3aed', label: 'P' }
    const marker = new google.maps.Marker({
      map,
      position: { lat: order.latitude, lng: order.longitude },
      title: `${order.roles.map(item => roleLabels[item]).join(' · ')} #${order.orderId}`,
      zIndex: 18,
      label: { text: styles.label, color: '#ffffff', fontWeight: '700' },
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        fillColor: styles.color,
        fillOpacity: 1,
        strokeColor: '#ffffff',
        strokeWeight: 2,
        scale: 12,
      },
    })
    marker.addListener('click', () => {
      infoWindow?.setContent(`<div style="max-width:260px;font-size:12px">${orderDescription(order)}</div>`)
      infoWindow?.open({ map, anchor: marker })
    })
    state.orderMarkers.set(order.orderId, marker)
  })
}

function removePoint(state: DeliverymanMapState, id: number) {
  state.pointMarkers.get(id)?.setMap(null)
  state.pointMarkers.delete(id)
  state.evidenceHalos.get(id)?.setMap(null)
  state.evidenceHalos.delete(id)
}

function addPoint(state: DeliverymanMapState, driver: DeliveryPlaybackDeliveryman, point: DeliveryPlaybackPoint, color: string) {
  const evidence = evidenceIds.value.has(point.id)
  state.pointMarkers.set(point.id, createPointMarker(driver, point, color, evidence))
  if (evidence) state.evidenceHalos.set(point.id, createEvidenceHalo(point))
}

function addPointMarkers(state: DeliverymanMapState, driver: DeliveryPlaybackDeliveryman, color: string) {
  if (state.markerFrame != null) return
  const deadline = performance.now() + 5
  while (state.nextMarker < state.renderedPointCount) {
    const point = driver.points[state.nextMarker++]!
    if (!driver.stays.some(stay => isPointInsideStay(point, stay))) addPoint(state, driver, point, color)
    if (state.nextMarker < state.renderedPointCount && performance.now() >= deadline) {
      state.markerFrame = requestAnimationFrame(() => {
        state.markerFrame = null
        addPointMarkers(state, driver, color)
      })
      break
    }
  }
}

function syncHistoricalOverlays(
  state: DeliverymanMapState, driver: DeliveryPlaybackDeliveryman, count: number, color: string, now: number,
) {
  while (state.nextMarker > count) removePoint(state, driver.points[--state.nextMarker]!.id)
  syncRouteLines(state, driver.points, count, color)
  syncStayOverlays(state, driver, now)
  if (engine.isPlaying.value && count > state.renderedPointCount && count > 0) {
    const latest = driver.points[count - 1]!
    if (!driver.stays.some(stay => isPointInsideStay(latest, stay))) showPointPulse(latest, color)
  }
  state.renderedPointCount = count
  addPointMarkers(state, driver, color)
}

function updateStayCounters(state: DeliverymanMapState, now: number) {
  const second = Math.floor(now / 1000)
  if (second === state.lastSecond) return
  state.lastSecond = second
  state.stayMarkers.forEach(overlay => {
    const duration = stayDurationSeconds(overlay.stay, now)
    if (duration === overlay.duration) return
    overlay.duration = duration
    overlay.marker.setLabel({
      text: formatStayDuration(duration),
      color: '#111827',
      fontSize: '12px',
      fontWeight: '700',
    })
  })
}

function updateActiveMarker(
  state: DeliverymanMapState,
  deliveryman: DeliveryPlaybackDeliveryman,
  count: number,
  color: string,
  now: number,
) {
  const { times, gapAfter } = state.timeline
  const inGap = gapAfter.has(count - 1)
  if (!count || (inGap && now > times[count - 1]!)) {
    if (state.activePoint) {
      state.activeMarker?.setMap(null)
      state.activePoint = null
      state.head?.setMap(null)
      state.head = null
    }
    return
  }
  const last = deliveryman.points[count - 1]!
  const next = deliveryman.points[count]
  const moving = next && !inGap && (last.latitude !== next.latitude || last.longitude !== next.longitude)
  const position = moving
    ? interpolate(last, next, now, times[count - 1]!, times[count]!)
    : { lat: last.latitude, lng: last.longitude }
  if (moving) {
    const path = [{ lat: last.latitude, lng: last.longitude }, position]
    if (state.head) state.head.setPath(path)
    else state.head = new google.maps.Polyline({ map, path, strokeColor: color, strokeWeight: 4 })
  } else if (state.head) {
    state.head.setMap(null)
    state.head = null
  }
  if (!state.activeMarker) {
    state.activeMarker = new google.maps.Marker({
      map,
      position,
      zIndex: 30,
      optimized: false,
      title: deliveryman.deliverymanName,
      label: {
        text: deliveryman.deliverymanName.charAt(0).toUpperCase(),
        color: '#fff',
        fontWeight: '700',
      },
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        fillColor: color,
        fillOpacity: 1,
        strokeColor: '#fff',
        strokeWeight: 3,
        scale: 14,
      },
    })
    state.activeMarker.addListener('click', () => {
      if (!state.activePoint) return
      infoWindow?.setContent(popup(deliveryman, state.activePoint))
      infoWindow?.open({ map, anchor: state.activeMarker! })
    })
  } else {
    if (!state.activePoint) state.activeMarker.setMap(map)
    if (moving || last !== state.activePoint) state.activeMarker.setPosition(position)
  }
  state.activePoint = last
  activePositions.set(deliveryman.deliverymanId, position)
}

function followActivePositions(force = false) {
  if (!map || !engine.followEnabled.value || !activePositions.size) return
  const now = performance.now()
  if (!force && now - lastCameraMoveAt < 400) return
  lastCameraMoveAt = now
  const visible = map.getBounds()
  if (activePositions.size === 1) {
    const position = activePositions.values().next().value!
    if (!force && visible) {
      const center = visible.getCenter()
      const edge = visible.getNorthEast()
      if (Math.abs(position.lat - center.lat()) < (edge.lat() - center.lat()) * .5 &&
          Math.abs(position.lng - center.lng()) < (edge.lng() - center.lng()) * .5) return
    }
    map.panTo(position)
    return
  }
  if (!force && visible && [...activePositions.values()].every(position => visible.contains(position))) return
  const bounds = new google.maps.LatLngBounds()
  activePositions.forEach(position => bounds.extend(position))
  moveCamera(() => map!.fitBounds(bounds, 80))
}

function render() {
  if (!map) return
  const now = engine.currentTimestamp.value
  activePositions.clear()
  props.data.deliverymen.forEach((deliveryman, index) => {
    if (hiddenIds.has(deliveryman.deliverymanId)) {
      const hidden = mapStates.get(deliveryman.deliverymanId)
      if (hidden) clearMapState(hidden)
      mapStates.delete(deliveryman.deliverymanId)
      return
    }
    const state = getMapState(deliveryman)
    const count = occurredPointCount(state.timeline.times, now)
    const color = colors[index % colors.length]!
    if (count !== state.renderedPointCount)
      syncHistoricalOverlays(state, deliveryman, count, color, now)
    updateStayCounters(state, now)
    updateActiveMarker(state, deliveryman, count, color, now)
  })
  followActivePositions()
}

function seekSlider(event: Event) {
  const value = Number((event.target as HTMLInputElement).value) / 1000
  engine.seekTo(start.value + engine.duration.value * value)
}

function toggleVisibility(id: number) {
  hiddenIds.has(id) ? hiddenIds.delete(id) : hiddenIds.add(id)
  showReviewOrders()
  render()
}

function enableFollow() {
  engine.followEnabled.value = true
  if (activePositions.size) followActivePositions(true)
  else centerOnRouteStart()
}

async function initialize() {
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY
  if (!key) {
    error.value = 'Google Maps no está configurado.'
    initializing.value = false
    return
  }
  try {
    const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID
    const { Map: GoogleMap } = await loadDeliveryMap()
    if (!mapContainer.value) return
    map = new GoogleMap(mapContainer.value, {
      center: { lat: 6.2442, lng: -75.5812 },
      zoom: 14,
      mapId: mapId || undefined,
      streetViewControl: false,
      mapTypeControl: false,
    })
    infoWindow = new google.maps.InfoWindow()
    listeners = [
      map.addListener('dragstart', () => { engine.followEnabled.value = false }),
      map.addListener('zoom_changed', () => {
        if (!cameraMovingProgrammatically) engine.followEnabled.value = false
      }),
    ]
    if (props.privateView || props.data.deliverymen.some(item => item.stays.some(stay => stay.isActive)))
      engine.goToEnd()
    showReviewOrders(true)
    if (!reviewMarkers.length) centerOnRouteStart()
    render()
  } catch {
    error.value = 'No fue posible cargar Google Maps.'
  } finally {
    initializing.value = false
  }
}

watch(engine.currentTimestamp, render)
watch(() => props.data, (_value, previous) => {
  const current = engine.currentTimestamp.value
  const wasAtLiveEdge = Math.abs(current - time(previous.to)) < 2_000
  clearObjects()
  engine.seekTo(wasAtLiveEdge ? time(props.data.to) : current)
  render()
})
watch(() => props.stayContext?.orders, () => {
  showReviewOrders()
  mapStates.forEach((state, id) => {
    const driver = props.data.deliverymen.find(d => d.deliverymanId === id)
    if (driver) syncStayOverlays(state, driver, engine.currentTimestamp.value)
  })
})
watch(evidenceIds, (current, previous) => {
  props.data.deliverymen.forEach((driver, i) => {
    const state = mapStates.get(driver.deliverymanId)
    if (!state) return
    for (let n = 0; n < state.nextMarker; n++) {
      const point = driver.points[n]!
      if (!state.pointMarkers.has(point.id) || current.has(point.id) === previous.has(point.id)) continue
      removePoint(state, point.id)
      addPoint(state, driver, point, colors[i % colors.length]!)
    }
  })
})

onMounted(initialize)
onUnmounted(() => {
  engine.pause()
  reviewMarkers.forEach(marker => marker.setMap(null))
  listeners.forEach(listener => listener.remove())
  clearObjects()
  infoWindow?.close()
  map = null
})
</script>
