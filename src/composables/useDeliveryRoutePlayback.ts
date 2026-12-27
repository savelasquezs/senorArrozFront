import { computed, onUnmounted, ref } from 'vue'
import { importLibrary, setOptions } from '@googlemaps/js-api-loader'
import { TZDate } from '@date-fns/tz'
import type {
  DeliveryPlaybackDeliveryman,
  DeliveryPlaybackEvent,
  DeliveryStayOrder,
  DeliveryPlaybackPoint,
  DeliveryPlaybackStay,
  DeliveryTrackingIncidentDetail,
} from '@/services/MainAPI/deliveryTrackingIncidentsApi'

const COLOMBIA_TIMEZONE = 'America/Bogota'
const RECOVERY_EVENTS = new Set([
  'gps_enabled',
  'location_permission_recovered',
  'location_service_restarted',
  'internet_recovered',
  'tracking_started',
])
const INVALID_LOCATION_EVENTS = new Set([
  'gps_disabled',
  'location_permission_revoked',
  'tracking_stopped',
  'app_stopped',
])

let mapLibrary: Promise<google.maps.MapsLibrary> | undefined

export async function loadDeliveryMap() {
  if (!mapLibrary) {
    const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY
    const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID
    setOptions({ key, v: 'weekly', ...(mapId ? { mapIds: [mapId] } : {}) })
    mapLibrary = (importLibrary('maps') as Promise<google.maps.MapsLibrary>).catch(error => {
      mapLibrary = undefined
      throw error
    })
  }
  return mapLibrary
}

export function preloadDeliveryMap() {
  if (import.meta.env.VITE_GOOGLE_MAPS_API_KEY) void loadDeliveryMap().catch(() => {})
}

export function colombiaDateTimeLocalToIso(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value)
  if (!match) throw new Error('Fecha y hora inválida.')
  const local = TZDate.tz(
    COLOMBIA_TIMEZONE,
    Number(match[1]), Number(match[2]) - 1, Number(match[3]),
    Number(match[4]), Number(match[5]), Number(match[6] || 0),
  )
  return new Date(local.getTime()).toISOString()
}

export function isoToColombiaDateTimeLocal(value: string | number): string {
  const date = TZDate.tz(COLOMBIA_TIMEZONE, typeof value === 'number' ? value : new Date(value).getTime())
  const pad = (number: number) => String(number).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function isRecoveredPoint(point: DeliveryPlaybackPoint, incident: DeliveryTrackingIncidentDetail) {
  if (incident.incidentType !== 'location_disabled') return true
  return point.gpsEnabled === true
}

export function calculateIncidentPlaybackRange(
  incident: DeliveryTrackingIncidentDetail,
  events: DeliveryPlaybackEvent[] = [],
  points: DeliveryPlaybackPoint[] = [],
  now = Date.now(),
) {
  const startedAt = new Date(incident.startedAt).getTime()
  let referenceEnd = incident.endedAt ? new Date(incident.endedAt).getTime() : now
  let recoveryMissing = false
  if (incident.incidentType === 'location_disabled') {
    const eventRecovery = events
      .filter(event => RECOVERY_EVENTS.has(event.eventType) && new Date(event.recordedAt).getTime() >= startedAt)
      .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime())[0]
    const pointRecovery = points
      .filter(point => isRecoveredPoint(point, incident) && new Date(point.recordedAt).getTime() >= startedAt)
      .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime())[0]
    if (eventRecovery) referenceEnd = new Date(eventRecovery.recordedAt).getTime()
    else if (pointRecovery) referenceEnd = new Date(pointRecovery.recordedAt).getTime()
    else if (!incident.evidenceComplete) {
      referenceEnd = Math.min(now, startedAt + 24 * 60 * 60 * 1000)
      recoveryMissing = true
    }
  }
  return {
    from: startedAt - 5 * 60 * 1000,
    to: Math.min(incident.isActive ? now : referenceEnd + 5 * 60 * 1000, startedAt + 24 * 60 * 60 * 1000),
    recoveryAt: recoveryMissing ? null : referenceEnd,
    recoveryMissing,
  }
}

export function formatStayDuration(totalSeconds: number) {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safeSeconds / 3600)
  const minutes = Math.floor((safeSeconds % 3600) / 60)
  const seconds = safeSeconds % 60
  const minuteText = String(minutes).padStart(2, '0')
  const secondText = String(seconds).padStart(2, '0')
  return hours > 0
    ? `${String(hours).padStart(2, '0')}:${minuteText}:${secondText}`
    : `${minuteText}:${secondText}`
}

export const stayOrderStyles = {
  before: { color: '#1d4ed8', label: 'A' },
  during: { color: '#047857', label: 'D' },
  after: { color: '#7e22ce', label: 'P' },
  reference: { color: '#0e7490', label: 'R' },
  untimed: { color: '#475569', label: '?' },
}

export function drawStayOrders(map: google.maps.Map, info: google.maps.InfoWindow, orders: DeliveryStayOrder[], bounds: google.maps.LatLngBounds) {
  const groups = new Map<string, DeliveryStayOrder[]>()
  for (const order of orders) {
    if (order.latitude == null || order.longitude == null) continue
    const key = order.latitude + '/' + order.longitude
    const group = groups.get(key) ?? []
    group.push(order)
    groups.set(key, group)
  }
  return [...groups.values()].map(group => {
    const first = group[0]!
    const position = { lat: first.latitude!, lng: first.longitude! }
    const style = stayOrderStyles[first.role]
    const letters = [...new Set(group.map(o => stayOrderStyles[o.role].label))].join('/')
    bounds.extend(position)
    const marker = new google.maps.Marker({
      map, position, zIndex: 26,
      title: group.map(o => [o.label, o.address].filter(Boolean).join(' · ')).join('\n'),
      label: { text: letters, color: '#ffffff', fontWeight: '700', fontSize: '12px' },
      icon: { path: google.maps.SymbolPath.CIRCLE, fillColor: style.color, fillOpacity: 1,
        strokeWeight: 2, strokeColor: '#ffffff', scale: Math.max(13, letters.length * 4 + 4) },
    })
    marker.addListener('click', () => {
      info.setContent(group.map(stayOrderHtml).join('<br>'))
      info.open({ map, anchor: marker })
    })
    return marker
  })
}

export function stayOrderHtml(order: DeliveryStayOrder) {
  return '<b>' + escapeMapHtml(order.label) + '</b><br>' + escapeMapHtml(order.address || 'Dirección no registrada')
}

export function escapeMapHtml(value: unknown) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

export function isPointInsideStay(point: DeliveryPlaybackPoint, stay: DeliveryPlaybackStay) {
  if (point.workSessionId !== stay.workSessionId) return false
  const pointTime = new Date(point.recordedAt).getTime()
  const startTime = new Date(stay.startedAt).getTime()
  const endTime = Math.min(stay.endedAt ? new Date(stay.endedAt).getTime() : Infinity,
    startTime + Math.max(0, stay.durationSeconds) * 1000)
  // Late points have larger IDs despite older timestamps. IDs do not define time.
  return pointTime >= startTime && pointTime <= endTime
}

export function gapThreshold(points: DeliveryPlaybackPoint[]) {
  const intervals = points.slice(1).map((point, index) =>
    new Date(point.recordedAt).getTime() - new Date(points[index]!.recordedAt).getTime())
    .filter(value => value > 0).sort((a, b) => a - b)
  const median = intervals.length ? intervals[Math.floor(intervals.length / 2)]! : 0
  return Math.max(5 * 60_000, median * 3)
}

export function hasTechnicalGap(
  previous: DeliveryPlaybackPoint,
  point: DeliveryPlaybackPoint,
  events: DeliveryPlaybackEvent[],
  threshold: number,
) {
  const from = new Date(previous.recordedAt).getTime()
  const to = new Date(point.recordedAt).getTime()
  return to - from > threshold || events.some(event => {
    const time = new Date(event.recordedAt).getTime()
    return time >= from && time <= to && INVALID_LOCATION_EVENTS.has(event.eventType)
  })
}

export function indexPlayback(driver: DeliveryPlaybackDeliveryman) {
  const times = driver.points.map(point => Date.parse(point.recordedAt))
  const gaps = new Set(driver.coverage?.gaps.map(gap => Date.parse(gap.from)))
  const threshold = driver.coverage ? Infinity : gapThreshold(driver.points)
  const outages = driver.events.filter(event => INVALID_LOCATION_EVENTS.has(event.eventType))
    .map(event => Date.parse(event.recordedAt)).sort((a, b) => a - b)
  const gapAfter = new Set<number>()
  let event = 0
  for (let i = 0; i < times.length; i++) {
    const from = times[i]!
    const next = driver.points[i + 1]
    while (event < outages.length && outages[event]! < from) event++
    if (gaps.has(from) || (next && (driver.points[i]!.workSessionId !== next.workSessionId ||
      times[i + 1]! - from > threshold || (event < outages.length && outages[event]! <= times[i + 1]!))))
      gapAfter.add(i)
  }
  return { times, gapAfter }
}

export function useDeliveryRoutePlayback(start: () => number, end: () => number) {
  const isPlaying = ref(false)
  const currentTimestamp = ref(start())
  const displayTimestamp = ref(currentTimestamp.value)
  const playbackRate = ref(10)
  const followEnabled = ref(true)
  let frame: number | null = null
  let lastFrame = 0
  let lastDisplay = 0

  const duration = computed(() => Math.max(0, end() - start()))
  const progress = computed(() => duration.value ? (displayTimestamp.value - start()) / duration.value : 0)
  const stopFrame = () => {
    if (frame != null) cancelAnimationFrame(frame)
    frame = null
  }
  const pause = () => {
    isPlaying.value = false
    displayTimestamp.value = currentTimestamp.value
    stopFrame()
  }
  const tick = (time: number) => {
    if (!isPlaying.value) return
    if (!lastFrame) lastFrame = time
    currentTimestamp.value = Math.min(end(), currentTimestamp.value + (time - lastFrame) * playbackRate.value)
    lastFrame = time
    if (time - lastDisplay >= 100) {
      displayTimestamp.value = currentTimestamp.value
      lastDisplay = time
    }
    if (currentTimestamp.value >= end()) pause()
    else frame = requestAnimationFrame(tick)
  }
  const play = () => {
    if (currentTimestamp.value >= end()) seekTo(start())
    if (isPlaying.value) return
    isPlaying.value = true
    lastFrame = 0
    frame = requestAnimationFrame(tick)
  }
  const seekTo = (timestamp: number) => {
    currentTimestamp.value = Math.max(start(), Math.min(end(), timestamp))
    displayTimestamp.value = currentTimestamp.value
  }
  const seekBy = (milliseconds: number) => seekTo(currentTimestamp.value + milliseconds)
  const restart = () => { pause(); seekTo(start()) }
  const goToEnd = () => { pause(); seekTo(end()) }
  const togglePlayback = () => isPlaying.value ? pause() : play()
  const setPlaybackRate = (rate: number) => { playbackRate.value = rate }
  const reset = () => { pause(); seekTo(start()); followEnabled.value = true }
  onUnmounted(pause)

  return {
    isPlaying, currentTimestamp, displayTimestamp, playbackRate, followEnabled, duration, progress,
    play, pause, togglePlayback, seekTo, seekBy,
    stepForward: () => seekBy(10_000),
    stepBackward: () => seekBy(-10_000),
    restart, goToEnd, setPlaybackRate, reset,
  }
}
