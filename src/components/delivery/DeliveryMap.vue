<template>
    <div class="w-full" :class="{ 'delivery-tracking-map': trackFocusedOrder }">
        <div class="flex flex-wrap items-center gap-2 mb-2">
            <BaseButton class="w-full sm:w-auto" size="sm" variant="outline" @click="openInGoogleMaps"
                :disabled="trackFocusedOrder ? !trackingHasDestination : orders.length === 0">
                Abrir en Google Maps
            </BaseButton>

            <!-- Indicadores de conductores -->
            <template v-if="!trackFocusedOrder && deliverymanLocations && totalDriverCount > 0">
                <button v-for="(loc, driverId) in deliverymanLocations" :key="driverId" type="button"
                    @click="focusDriver(loc)" :title="'Centrar mapa · ' + loc.updatedAt.toLocaleTimeString('es-CO')"
                    class="flex min-h-10 items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border hover:shadow-sm focus-visible:ring-2 focus-visible:ring-emerald-600"
                    :class="isFresh(loc)
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-gray-100 text-gray-500 border-gray-200'">
                    <span class="w-2 h-2 rounded-full"
                        :class="isFresh(loc)
                            ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'"></span>
                    <span class="font-semibold">{{ loc.name ?? `#${driverId}` }}</span>
                    <span>{{ lastUpdatedLabelFor(loc) }}</span>
                    <span v-if="loc.accuracyMeters != null">±{{ Math.ceil(loc.accuracyMeters) }} m</span>
                </button>
            </template>
        </div>

        <!-- Mapa + panel lateral (pedidos / productos del domiciliario seleccionado) -->
        <div class="relative w-full">
            <p v-if="mapLoadError" role="alert" class="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                No se pudo cargar el mapa. Cierra el seguimiento y vuelve a abrirlo para reintentar.
            </p>
            <div v-show="!mapLoadError" ref="mapContainer" class="delivery-map-canvas w-full rounded-lg border border-gray-200"
                :style="{ height: mapHeight }"></div>

            <aside v-if="selectedDriverId != null"
                class="delivery-map-panel absolute top-2 right-2 bottom-2 z-[1] flex w-[min(360px,calc(100%-1rem))] flex-col rounded-lg border border-gray-200 bg-white shadow-lg">
                <div class="flex shrink-0 items-start justify-between gap-2 border-b border-gray-100 px-3 py-2.5">
                    <div class="min-w-0">
                        <p class="text-xs font-medium uppercase tracking-wide text-gray-400">Ruta / pedidos</p>
                        <p class="truncate text-sm font-semibold text-gray-900">{{ panelDriverTitle }}</p>
                    </div>
                    <button type="button"
                        class="shrink-0 rounded-md p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                        aria-label="Cerrar panel" @click="closeDriverPanel">
                        <span class="text-lg leading-none">×</span>
                    </button>
                </div>
                <div class="min-h-0 flex-1 overflow-y-auto px-2 py-2">
                    <p v-if="panelOrders.length === 0" class="px-1 py-4 text-center text-sm text-gray-500">
                        No hay pedidos para mostrar con los filtros actuales.
                    </p>
                    <ul v-else class="space-y-2">
                        <li v-for="order in panelOrders" :key="order.id"
                            class="contextual-action-group rounded-md border border-gray-100 bg-gray-50/80 px-2.5 py-2.5">
                            <div class="flex items-start justify-between gap-2">
                                <div class="min-w-0 flex-1">
                                    <div class="flex items-center justify-between gap-2">
                                        <span class="font-mono text-sm font-semibold text-emerald-800">#{{ order.id }}</span>
                                        <span class="shrink-0 text-xs text-gray-600">{{ order.statusDisplayName }}</span>
                                    </div>
                                    <p class="mt-1 truncate text-sm font-medium text-gray-900"
                                        :title="orderCustomerName(order)">
                                        {{ orderCustomerName(order) }}
                                    </p>
                                    <p class="mt-0.5 text-xs leading-snug text-gray-600"
                                        :title="orderAddressText(order)">
                                        {{ orderAddressText(order) }}
                                    </p>
                                </div>
                                <button
                                    v-if="selectedDriverName"
                                    type="button"
                                    class="contextual-hover-action shrink-0 rounded p-1 text-gray-400 transition hover:bg-emerald-50 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                                    :aria-label="`Copiar mensaje sobre el pedido ${order.id}`"
                                    title="Copiar mensaje"
                                    @click.stop="copyDeliveryInquiry(order)">
                                    <ClipboardDocumentIcon class="h-4 w-4" />
                                </button>
                            </div>
                        </li>
                    </ul>
                </div>
            </aside>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, computed } from 'vue'
import { setOptions, importLibrary } from '@googlemaps/js-api-loader'
import BaseButton from '@/components/ui/BaseButton.vue'
import type { DeliveryMapOrder } from '@/types/deliveryman'
import { RouteOptimizationService } from '@/services/domain/RouteOptimizationService'
import type { GeoLocation } from '@/composables/useGeolocation'
import { currentRouteIdForDriver } from '@/utils/deliveryMapRoutes'
import { buildDeliveryInquiryMessage, deliveryAddressText } from '@/utils/deliveryInquiryMessage'
import { useToast } from '@/composables/useToast'
import type { WhatsAppTheme } from '@/composables/useWhatsAppTheme'
import { ClipboardDocumentIcon } from '@heroicons/vue/24/outline'

// =========================
// 🔹 Props y eventos
// =========================
export interface DriverLocation {
    lat: number
    lng: number
    updatedAt: Date
    accuracyMeters?: number
    name?: string
    /** Ruta activa del domiciliario (API / SignalR); null si no aplica. */
    deliveryRouteId?: number | null
}

interface Props {
    orders: DeliveryMapOrder[]
    /** Mapa de ubicaciones GPS: clave = deliverymanId */
    deliverymanLocations?: Record<number, DriverLocation>
    /** Pedido que debe quedar centrado al abrir el mapa desde el listado. */
    focusOrderId?: number | null
    trackFocusedOrder?: boolean
    whatsappTheme?: WhatsAppTheme
}
const props = defineProps<Props>()
const emit = defineEmits<{
    'route-calculated': [waypointOrder: number[]]
    'focus-unavailable': [message: string]
    'focus-completed': [orderId: number]
}>()
const { success, error, warning } = useToast()

// =========================
// 🔹 Refs y variables
// =========================
const mapContainer = ref<HTMLDivElement | null>(null)
const mapLoadError = ref(false)
const trackingHasDestination = ref(false)
let map: google.maps.Map | null = null
let advancedMarker: typeof google.maps.marker.AdvancedMarkerElement | null = null
let markers: (google.maps.marker.AdvancedMarkerElement | google.maps.Marker)[] = []
const orderMarkers = new Map<number, google.maps.marker.AdvancedMarkerElement | google.maps.Marker>()
const orderInfoWindows = new Map<number, google.maps.InfoWindow>()
const driverMarkers = new Map<number, google.maps.marker.AdvancedMarkerElement | google.maps.Marker>()
/** Raíz DOM del pin (Advanced Marker) para actualizar texto sin recrear el marcador. */
const driverMarkerRoots = new Map<number, HTMLElement>()
let routePolyline: google.maps.Polyline | null = null
const extraCoordsByAddress = new Map<string, GeoLocation>()

const mapHeight = computed(() => props.trackFocusedOrder ? 'clamp(16rem, 57dvh, 36rem)' : '70vh')
const geocoder = ref<google.maps.Geocoder | null>(null)

// ─── Driver location display ──────────────────────────────────────────────────

const nowSeconds = ref(Math.floor(Date.now() / 1000))
let _clockInterval: ReturnType<typeof setInterval> | null = null

const totalDriverCount = computed(() =>
    props.deliverymanLocations ? Object.keys(props.deliverymanLocations).length : 0
)

function focusDriver(loc: DriverLocation) {
    if (!map) return
    map.panTo({ lat: loc.lat, lng: loc.lng })
    if ((map.getZoom() ?? 0) < 16) map.setZoom(16)
}

function isFresh(loc: DriverLocation) {
    return nowSeconds.value - Math.floor(loc.updatedAt.getTime() / 1000) < 30
}

function lastUpdatedLabelFor(loc: DriverLocation): string {
    void nowSeconds.value
    const diffSec = Math.floor((Date.now() - loc.updatedAt.getTime()) / 1000)
    if (diffSec < 5) return 'Ahora mismo'
    if (diffSec < 60) return `Hace ${diffSec}s`
    const diffMin = Math.floor(diffSec / 60)
    if (diffMin < 60) return `Hace ${diffMin} min`
    const diffH = Math.floor(diffMin / 60)
    if (diffH < 24) return `Hace ${diffH} h`
    const diffD = Math.floor(diffH / 24)
    return `Hace ${diffD} día(s)`
}

function ordersOnTheWayForDriver(driverId: number): DeliveryMapOrder[] {
    return props.orders.filter(
        (o) =>
            o.type === 'delivery' &&
            o.deliveryManId === driverId &&
            o.status === 'on_the_way'
    )
}

/** Tooltip nativo estable (sin “hace X s”; la frescura va en los chips superiores). */
function driverMarkerStableTitle(driverId: number, loc: DriverLocation): string {
    const name = loc.name ?? `Domiciliario #${driverId}`
    const onWay = ordersOnTheWayForDriver(driverId)
    const n = onWay.length
    if (n === 0) return `${name} — 0 en ruta`
    const base = `${name} — ${n} en ruta`
    const ids = onWay.map((o) => o.id)
    const idList = ids.map((id) => `#${id}`).join(', ')
    const withIds = `${base} (${idList})`
    if (withIds.length > 80 || ids.length > 5) return `${base} · clic para ver lista`
    return withIds
}

function onTheWayCountForDriver(driverId: number): number {
    return ordersOnTheWayForDriver(driverId).length
}

// ─── Panel lateral (clic en pin) ───────────────────────────────────────────

const selectedDriverId = ref<number | null>(null)

const panelDriverTitle = computed(() => {
    const id = selectedDriverId.value
    if (id == null) return ''
    const loc = props.deliverymanLocations?.[id]
    return loc?.name ?? `Domiciliario #${id}`
})

const selectedDriverName = computed(() => panelDriverTitle.value.trim())

const panelOrders = computed((): DeliveryMapOrder[] => {
    const id = selectedDriverId.value
    if (id == null || !props.deliverymanLocations) return []
    const loc = props.deliverymanLocations[id]
    const forDriver = props.orders.filter(
        (o) => o.type === 'delivery' && o.deliveryManId === id
    )
    const rid = currentRouteIdForDriver(forDriver, id, loc)
    if (rid != null) {
        return forDriver.filter((o) => o.deliveryRouteId === rid).sort((a, b) => b.id - a.id)
    }
    return forDriver.filter((o) => o.status === 'on_the_way').sort((a, b) => b.id - a.id)
})

function closeDriverPanel() {
    selectedDriverId.value = null
}

function orderCustomerName(order: DeliveryMapOrder): string {
    return order.customerName?.trim() || order.guestName?.trim() || 'Cliente sin nombre'
}

function orderAddressText(order: DeliveryMapOrder): string {
    return deliveryAddressText(order) || 'Dirección registrada'
}

async function copyDeliveryInquiry(order: DeliveryMapOrder) {
    const deliverymanName = selectedDriverName.value
    if (!deliverymanName) return
    const message = buildDeliveryInquiryMessage({
        deliverymanName,
        orderId: order.id,
        addressDescription: order.addressDescription,
        addressAdditionalInfo: order.addressAdditionalInfo,
    })
    try {
        await navigator.clipboard.writeText(message)
        success('Mensaje copiado', 2500, `Pedido #${order.id}`)
    } catch {
        error('No se pudo copiar', 'Permite el acceso al portapapeles o copia el mensaje manualmente.')
    }
}

// =========================
// 🔹 Marcadores de conductores (múltiples)
// =========================
let prevDriverLocationCount = 0

function fitMapToDriverLocations(locs: Record<number, DriverLocation>) {
    if (!map) return
    const entries = Object.entries(locs)
    if (entries.length === 0) return
    const bounds = new google.maps.LatLngBounds()
    for (const [, loc] of entries) {
        bounds.extend({ lat: loc.lat, lng: loc.lng })
    }
    if (entries.length === 1) {
        const loc = entries[0][1]
        map.setCenter({ lat: loc.lat, lng: loc.lng })
        map.setZoom(14)
        return
    }
    map.fitBounds(bounds, { top: 56, right: 56, bottom: 56, left: 56 })
}

watch(
    () => props.deliverymanLocations,
    (locs, previous) => {
        if (!map) return
        const sid = selectedDriverId.value
        if (sid != null && (!locs || !locs[sid])) closeDriverPanel()
        const n = locs ? Object.keys(locs).length : 0
        updateDriverMarkers(locs, previous === locs ? undefined : previous)
        if (props.trackFocusedOrder) {
            void tryFocusOrder()
        } else if (props.orders.length === 0 && n > 0 && prevDriverLocationCount === 0) {
            fitMapToDriverLocations(locs!)
        }
        prevDriverLocationCount = n
    },
    { deep: true }
)

watch(
    () => props.orders,
    () => {
        if (!map) return
        updateDriverMarkers(props.deliverymanLocations)
    },
    { deep: true }
)

function syncDriverPinDom(root: HTMLElement, driverId: number, loc: DriverLocation) {
    const title = driverMarkerStableTitle(driverId, loc)
    root.title = title
    const isConnected = isFresh(loc)
    const fill = isConnected ? '#7c3aed' : '#9ca3af'
    const icon = root.querySelector('.dm-marker-icon') as HTMLElement | null
    if (icon) icon.style.background = fill
    const label = root.querySelector('.dm-marker-label') as HTMLElement | null
    if (label) {
        const displayName = (loc.name ?? `#${driverId}`).trim()
        label.textContent = displayName.length > 18 ? displayName.slice(0, 17) + '…' : displayName
        label.title = loc.name ?? `Domiciliario #${driverId}`
    }
    const badge = root.querySelector('.dm-marker-badge') as HTMLElement | null
    const n = onTheWayCountForDriver(driverId)
    if (badge) {
        if (n > 0) {
            badge.textContent = String(n)
            badge.style.display = 'block'
        } else {
            badge.style.display = 'none'
        }
    }
}

function createDriverPinRoot(driverId: number, loc: DriverLocation): HTMLElement {
    const title = driverMarkerStableTitle(driverId, loc)
    const isConnected = isFresh(loc)
    const fill = isConnected ? '#7c3aed' : '#9ca3af'

    const root = document.createElement('div')
    root.className = 'dm-marker-root'
    root.title = title
    root.style.cssText =
        'display:flex;flex-direction:column;align-items:center;cursor:pointer;user-select:none;'

    const wrap = document.createElement('div')
    wrap.style.cssText = 'position:relative;'

    const icon = document.createElement('div')
    icon.className = 'dm-marker-icon'
    icon.style.cssText = `width:36px;height:36px;background:${fill};border-radius:50%;display:flex;align-items:center;justify-content:center;border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,.35);font-size:18px;line-height:1;`
    icon.textContent = '🏍️'

    const badge = document.createElement('div')
    badge.className = 'dm-marker-badge'
    badge.style.cssText =
        'position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;padding:0 5px;font-size:10px;font-weight:700;line-height:18px;text-align:center;color:#fff;background:#059669;border-radius:9999px;border:2px solid #fff;display:none;box-shadow:0 1px 3px rgba(0,0,0,.25);'

    const label = document.createElement('div')
    label.className = 'dm-marker-label'
    const displayName = (loc.name ?? `#${driverId}`).trim()
    label.textContent = displayName.length > 18 ? displayName.slice(0, 17) + '…' : displayName
    label.title = loc.name ?? `Domiciliario #${driverId}`
    label.style.cssText =
        'margin-top:2px;max-width:112px;padding:1px 6px;font-size:10px;font-weight:600;line-height:1.2;color:var(--wa-text,#111827);background:var(--wa-panel,rgba(255,255,255,.95));border-radius:4px;box-shadow:0 1px 3px rgba(0,0,0,.2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;'

    wrap.appendChild(icon)
    wrap.appendChild(badge)
    root.appendChild(wrap)
    root.appendChild(label)

    const n = onTheWayCountForDriver(driverId)
    if (n > 0) {
        badge.textContent = String(n)
        badge.style.display = 'block'
    }

    root.addEventListener('click', (e) => {
        e.stopPropagation()
        selectedDriverId.value = driverId
    })

    return root
}

function updateDriverMarkers(locs: Record<number, DriverLocation> | undefined, previous?: Record<number, DriverLocation>) {
    if (!map) return
    const currentIds = new Set(Object.keys(locs ?? {}).map(Number))

    for (const [id, marker] of driverMarkers) {
        if (!currentIds.has(id)) {
            google.maps.event.clearInstanceListeners(marker as any)
            if (typeof (marker as any).setMap === 'function') (marker as any).setMap(null)
            else (marker as any).map = null
            driverMarkers.delete(id)
            driverMarkerRoots.delete(id)
        }
    }

    if (!locs) return

    for (const [idStr, loc] of Object.entries(locs)) {
        const id = Number(idStr)
        if (previous?.[id] === loc && driverMarkers.has(id)) continue
        const position = { lat: loc.lat, lng: loc.lng }
        const stableTitle = driverMarkerStableTitle(id, loc)

        const existing = driverMarkers.get(id)
        if (existing) {
            if ('setPosition' in existing) existing.setPosition(position)
            else existing.position = position
            const m = existing as any
            if (m.title !== undefined) m.title = stableTitle
            const root = driverMarkerRoots.get(id)
            if (root) syncDriverPinDom(root, id, loc)
            else {
                const el = m.content
                if (el instanceof HTMLElement) {
                    if (el.querySelector('.dm-marker-icon')) syncDriverPinDom(el, id, loc)
                    else {
                        el.title = stableTitle
                    }
                }
            }
            continue
        }

        let marker: google.maps.marker.AdvancedMarkerElement | google.maps.Marker
        if (advancedMarker) {
            const root = createDriverPinRoot(id, loc)
            driverMarkerRoots.set(id, root)
            marker = new advancedMarker({
                position,
                map,
                title: stableTitle,
                content: root,
            })
            google.maps.event.addListener(marker as any, 'click', () => {
                selectedDriverId.value = id
            })
        } else {
            marker = new google.maps.Marker({
                position,
                map,
                title: stableTitle,
                icon: {
                    url: 'https://maps.google.com/mapfiles/ms/icons/purple-dot.png',
                    scaledSize: new google.maps.Size(40, 40),
                },
            })
            google.maps.event.addListener(marker, 'click', () => {
                selectedDriverId.value = id
            })
        }
        driverMarkers.set(id, marker)
    }
}

// =========================
// 🔹 Inicialización
// =========================
onMounted(async () => {
    // Reloj solo para chips "hace X s" (no actualiza title de pins cada segundo).
    _clockInterval = setInterval(() => {
        const before = nowSeconds.value
        nowSeconds.value = Math.floor(Date.now() / 1000)
        for (const [id, root] of driverMarkerRoots) {
            const loc = props.deliverymanLocations?.[id]
            if (loc && before < Math.floor(loc.updatedAt.getTime() / 1000) + 30 && !isFresh(loc)) {
                syncDriverPinDom(root, id, loc)
            }
        }
    }, 1000)
    const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY
    const mapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID

    try {
        setOptions({ key: apiKey, ...(mapId && { mapIds: [mapId] }) })
        const [{ Map }, , { AdvancedMarkerElement }, { Geocoder }] = await Promise.all([
            importLibrary('maps'), importLibrary('geometry'), importLibrary('marker'), importLibrary('geocoding'),
        ])
        if (!mapContainer.value) return

        map = new Map(mapContainer.value, {
            center: { lat: 6.2442, lng: -75.5812 },
            zoom: 13,
            mapTypeControl: false,
            fullscreenControl: false,
            streetViewControl: false,
            ...(mapId && { mapId }),
            ...(props.whatsappTheme && { colorScheme: props.whatsappTheme === 'dark' ? 'DARK' : 'LIGHT' }),
            ...(props.trackFocusedOrder && { maxZoom: 18 }),
        })
        advancedMarker = mapId ? AdvancedMarkerElement : null
        geocoder.value = new Geocoder()
        if (!props.trackFocusedOrder) RouteOptimizationService.initialize(map)
    } catch {
        mapLoadError.value = true
        return
    }
    loadMarkers()

    // Si ya hay ubicaciones al montar, colocar marcadores y encuadrar (vista solo domiciliarios)
    if (props.deliverymanLocations && Object.keys(props.deliverymanLocations).length > 0) {
        prevDriverLocationCount = 0
        updateDriverMarkers(props.deliverymanLocations)
        if (props.orders.length === 0) {
            fitMapToDriverLocations(props.deliverymanLocations)
            prevDriverLocationCount = Object.keys(props.deliverymanLocations).length
        }
    }
})

onUnmounted(() => {
    if (_clockInterval) clearInterval(_clockInterval)
    clearMarkers()
    for (const marker of driverMarkers.values()) {
        google.maps.event.clearInstanceListeners(marker as any)
        if (typeof (marker as any).setMap === 'function') (marker as any).setMap(null)
        else (marker as any).map = null
    }
    driverMarkers.clear()
    driverMarkerRoots.clear()
    routePolyline?.setMap(null)
    map = null
})

// =========================
// 🔹 Observadores
// =========================
watch(() => props.orders, () => loadMarkers(), { deep: true })
watch(
    () => props.focusOrderId,
    () => {
        focusRequestVersion += 1
        focusedOrderId = null
        focusedTrackingPoints = ''
        focusWarningOrderId = null
        trackingHasDestination.value = false
        if (props.focusOrderId == null) return
        void tryFocusOrder()
    },
)

// =========================
// 🔹 Funciones de mapa
// =========================
const getOrderCoords = (order: DeliveryMapOrder): GeoLocation | null => {
    if (typeof order.latitude === 'number' && Math.abs(order.latitude) <= 90
        && typeof order.longitude === 'number' && Math.abs(order.longitude) <= 180) {
        return { lat: order.latitude, lng: order.longitude }
    }
    return order.addressDescription ? extraCoordsByAddress.get(order.addressDescription) ?? null : null
}

const clearMarkers = () => {
    for (const infoWindow of orderInfoWindows.values()) infoWindow.close()
    orderInfoWindows.clear()
    markers.forEach((m: any) => {
        google.maps.event.clearInstanceListeners(m)
        if (typeof m.setMap === 'function') m.setMap(null)
        else m.map = null
    })
    markers = []
    orderMarkers.clear()
}

const loadMarkers = () => {
    if (!map) return
    clearMarkers()

    props.orders
        .filter((o) => o.type === 'delivery')
        .forEach((order) => {
            const coords = getOrderCoords(order)
            if (coords) addOrderMarker(order, coords)
        })
    void tryFocusOrder()
}

function createOrderMarkerContent(order: DeliveryMapOrder): HTMLElement {
    const root = document.createElement('div')
    root.className = 'order-marker-root'
    root.style.cssText = 'display:flex;flex-direction:column;align-items:center;cursor:pointer;user-select:none;'

    const pin = document.createElement('div')
    pin.style.cssText = 'width:25px;height:25px;display:flex;align-items:center;justify-content:center;border-radius:9999px;border:2px solid white;background:#059669;color:white;font-size:10px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,.35);'
    pin.textContent = String(order.id)

    const label = document.createElement('div')
    label.className = 'order-marker-label'
    label.style.cssText = 'margin-top:2px;max-width:180px;padding:2px 7px;border-radius:4px;background:var(--wa-panel,rgba(255,255,255,.96));color:var(--wa-text,#111827);font-size:10px;font-weight:600;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 1px 4px rgba(0,0,0,.25);'
    label.textContent = `#${order.id} · ${orderCustomerName(order)}`
    label.title = label.textContent

    root.append(pin, label)
    return root
}

function createOrderInfoContent(order: DeliveryMapOrder, coords: GeoLocation): HTMLElement {
    const root = document.createElement('div')
    root.className = 'p-2'

    const title = document.createElement('strong')
    title.textContent = `Pedido #${order.id}`
    root.appendChild(title)

    const customer = document.createElement('p')
    customer.className = 'mt-1 text-sm font-medium text-gray-900'
    customer.textContent = `Cliente: ${orderCustomerName(order)}`
    root.appendChild(customer)

    const recipient = order.guestName?.trim()
    if (recipient && recipient !== order.customerName?.trim()) {
        const recipientLine = document.createElement('p')
        recipientLine.className = 'text-xs text-gray-600'
        recipientLine.textContent = `Recibe: ${recipient}`
        root.appendChild(recipientLine)
    }

    const address = document.createElement('p')
    address.className = 'mt-1 text-xs text-gray-600'
    address.textContent = orderAddressText(order)
    root.appendChild(address)

    const navigate = document.createElement('a')
    navigate.className = 'mt-2 inline-block text-emerald-600 underline'
    navigate.href = `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}`
    navigate.target = '_blank'
    navigate.rel = 'noopener'
    navigate.textContent = 'Navegar'
    root.appendChild(navigate)

    return root
}

const addOrderMarker = (order: DeliveryMapOrder, coords: GeoLocation) => {
    if (!map || orderMarkers.has(order.id)) return

    const infoWindow = new google.maps.InfoWindow({
        content: createOrderInfoContent(order, coords),
    })
    const title = `Pedido #${order.id} — ${orderCustomerName(order)}`

    let marker: google.maps.marker.AdvancedMarkerElement | google.maps.Marker
    if (advancedMarker) {
        marker = new advancedMarker({
            position: coords,
            map,
            title,
            content: createOrderMarkerContent(order),
        })
        marker.addListener('click', () => infoWindow.open({ map, anchor: marker }))
    } else {
        marker = new google.maps.Marker({
            position: coords,
            map,
            title,
            label: {
                text: `#${order.id} · ${orderCustomerName(order)}`,
                color: props.whatsappTheme === 'dark' ? '#a3f2d0' : '#065f46',
                fontSize: '10px',
                fontWeight: '600',
            },
        })
        marker.addListener('click', () => infoWindow.open(map, marker))
    }

    markers.push(marker)
    orderMarkers.set(order.id, marker)
    orderInfoWindows.set(order.id, infoWindow)
}

const orderGeocodePromises = new Map<string, Promise<GeoLocation | null>>()

function resolveOrderCoords(order: DeliveryMapOrder): Promise<GeoLocation | null> {
    const existing = getOrderCoords(order)
    if (existing) return Promise.resolve(existing)
    const address = order.addressDescription
    const service = geocoder.value
    if (!address || !service) return Promise.resolve(null)
    const pending = orderGeocodePromises.get(address)
    if (pending) return pending

    const request = (async (): Promise<GeoLocation | null> => {
        try {
            const { results } = await service.geocode({ address })
            if (results.length > 0 && results[0].geometry?.location) {
                const loc = results[0].geometry.location
                const coords = { lat: loc.lat(), lng: loc.lng() }
                extraCoordsByAddress.set(address, coords)
                return coords
            }
        } catch (geocodeError) {
            console.warn('Error al geocodificar dirección:', geocodeError)
        }
        return null
    })().finally(() => {
        orderGeocodePromises.delete(address)
    })
    orderGeocodePromises.set(address, request)
    return request
}

let focusedOrderId: number | null = null
let focusWarningOrderId: number | null = null
let focusRequestVersion = 0
let focusedTrackingPoints = ''

function fitTrackedOrder(map: google.maps.Map, order: DeliveryMapOrder, destination: GeoLocation | null) {
    const driver = order.deliveryManId == null ? undefined : props.deliverymanLocations?.[order.deliveryManId]
    const points = JSON.stringify([order.id, destination, driver ? order.deliveryManId : null, driver?.deliveryRouteId])
    if (focusedTrackingPoints === points) return
    focusedTrackingPoints = points

    if (destination && driver && (destination.lat !== driver.lat || destination.lng !== driver.lng)) {
        const bounds = new google.maps.LatLngBounds()
        bounds.extend(destination)
        bounds.extend({ lat: driver.lat, lng: driver.lng })
        map.fitBounds(bounds, { top: 56, right: 56, bottom: 56, left: 56 })
    } else if (destination || driver) {
        map.setCenter(destination ?? { lat: driver!.lat, lng: driver!.lng })
        map.setZoom(destination ? 17 : 15)
    }
}

async function tryFocusOrder(): Promise<void> {
    const orderId = props.focusOrderId
    if (!map || orderId == null) return
    const order = props.orders.find((item) => item.id === orderId)
    if (!order) return

    const requestVersion = ++focusRequestVersion
    const coords = await resolveOrderCoords(order)
    if (!map || requestVersion !== focusRequestVersion || props.focusOrderId !== orderId) return
    if (props.trackFocusedOrder) {
        trackingHasDestination.value = coords !== null
        fitTrackedOrder(map, order, coords)
    }
    if (!coords) {
        if (focusWarningOrderId !== orderId) {
            const message = `El pedido #${orderId} no tiene una ubicación que pueda mostrarse.`
            focusWarningOrderId = orderId
            if (!props.trackFocusedOrder) warning('Ubicación no disponible', message)
            emit('focus-unavailable', message)
        }
        return
    }

    addOrderMarker(order, coords)
    if (props.trackFocusedOrder) {
        if (focusedOrderId !== orderId || focusWarningOrderId === orderId) emit('focus-completed', orderId)
        focusedOrderId = orderId
        focusWarningOrderId = null
        return
    }
    const marker = orderMarkers.get(orderId)
    const infoWindow = orderInfoWindows.get(orderId)
    if (!marker || !infoWindow) return

    const shouldMoveCamera = focusedOrderId !== orderId
    if (shouldMoveCamera) {
        map.setCenter(coords)
        map.setZoom(17)
    }
    infoWindow.open({ map, anchor: marker })
    focusedOrderId = orderId
    if (shouldMoveCamera) emit('focus-completed', orderId)
}

const geocodeOrder = async (order: DeliveryMapOrder): Promise<void> => {
    const coords = await resolveOrderCoords(order)
    if (!coords) return
    addOrderMarker(order, coords)
    await recalculateRoute()
}

// Geolocalización eliminada

const recalculateRoute = async (orderedIds?: number[]) => {
    if (!map || props.orders.length === 0) return

    const sourceOrders = orderedIds?.length
        ? orderedIds.map((id) => props.orders.find((o) => o.id === id)).filter(Boolean) as DeliveryMapOrder[]
        : props.orders

    const coordsList = sourceOrders
        .map((o) => ({ orderId: o.id, coords: getOrderCoords(o) }))
        .filter((x) => x.coords) as Array<{ orderId: number; coords: GeoLocation }>

    if (coordsList.length === 0) return

    const origin = coordsList[0].coords
    const waypoints = coordsList.slice(1).map((x) => ({
        lat: x.coords.lat,
        lng: x.coords.lng,
        orderId: x.orderId,
    }))

    const result = await RouteOptimizationService.optimizeRoute(origin, waypoints)
    if (!result) return

    if (routePolyline) routePolyline.setMap(null)
    routePolyline = new google.maps.Polyline({
        path: result.route.overview_path,
        geodesic: true,
        strokeColor: '#10b981',
        strokeOpacity: 1,
        strokeWeight: 4,
    })
    routePolyline.setMap(map)
    emit('route-calculated', result.optimizedOrder)
}

// =========================
// 🔹 Exponer funciones públicas
// =========================
const geocodeOrderById = (orderId: number) => {
    const order = props.orders.find((o) => o.id === orderId)
    if (order) geocodeOrder(order)
}

defineExpose({ recalculateRoute, geocodeOrderById })

// =========================
// 🔹 Abrir ruta en Google Maps
// =========================
const openInGoogleMaps = () => {
    // Obtener coords válidas en el orden actual
    const coordsList = props.orders
        .filter((o) => o.type === 'delivery')
        .map((o) => getOrderCoords(o))
        .filter(Boolean) as GeoLocation[]

    if (coordsList.length === 0) return

    // Origen vacío (usa ubicación actual del dispositivo en Google Maps)
    const destination = coordsList[coordsList.length - 1]
    const rawWaypoints = coordsList.slice(0, Math.max(coordsList.length - 1, 0))

    // Límite de Google: máximo 25 puntos totales (sin origin => destino + waypoints <= 25)
    const maxWaypoints = 24
    const waypoints = rawWaypoints.slice(0, maxWaypoints)

    const fmt = (p: GeoLocation) => `${p.lat},${p.lng}`
    const base = 'https://www.google.com/maps/dir/?api=1&travelmode=driving'
    const params = [
        `destination=${encodeURIComponent(fmt(destination))}`,
    ]
    if (waypoints.length > 0) {
        const wp = waypoints.map(fmt).join('|')
        params.push(`waypoints=${encodeURIComponent(wp)}`)
    }
    const url = `${base}&${params.join('&')}`
    window.open(url, '_blank')
}
</script>

<style scoped>
.delivery-tracking-map .delivery-map-canvas { background: var(--wa-canvas); }
.delivery-tracking-map :deep(.gm-style-iw-c),
.delivery-tracking-map :deep(.gm-style-iw-tc::after) { background: var(--wa-panel); color: var(--wa-text); }
.delivery-tracking-map :deep(.gm-style-iw-c .gm-ui-hover-effect > span) { background-color: var(--wa-text); }

.contextual-hover-action {
    opacity: 1;
}

@media (hover: hover) and (pointer: fine) {
    .contextual-hover-action {
        opacity: 0;
    }

    .contextual-action-group:hover .contextual-hover-action,
    .contextual-action-group:focus-within .contextual-hover-action {
        opacity: 1;
    }
}
</style>
