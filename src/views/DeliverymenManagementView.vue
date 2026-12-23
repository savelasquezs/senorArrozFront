<template>
    <div class="contents">
        <div class="p-6 space-y-6">
            <!-- Header -->
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 class="text-2xl font-bold text-gray-900">Gestión de Domiciliarios</h1>
                    <p class="text-sm text-gray-500 mt-1">Control de efectivo y abonos del día</p>
                </div>
                
                <!-- Filtro de fecha -->
                <div class="flex flex-wrap items-center gap-3">
                    <BaseDatePicker
                        v-model="selectedDate"
                        variant="compact"
                        @change="handleDateChange"
                        class="w-48"
                    />
                    <BaseButton @click="loadData" variant="outline" size="sm" :loading="loading">
                        <ArrowPathIcon class="w-4 h-4" />
                    </BaseButton>
                    <BaseButton variant="primary" size="sm" @click="showExpenseForm = true">
                        <PlusIcon class="w-4 h-4 mr-1" /> Nuevo gasto
                    </BaseButton>
                </div>
            </div>

            <!-- Layout 50/50 -->
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <!-- Izquierda: Cards de domiciliarios -->
                <div>
                    <h2 class="text-lg font-semibold text-gray-900 mb-4">
                        Con pedidos adjudicados ({{ deliverymenStats.length }})
                    </h2>
                    
                    <div v-if="loading" class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                        <div v-for="i in 6" :key="i" class="bg-gray-100 animate-pulse rounded-lg h-28"></div>
                    </div>

                    <div
                        v-else-if="deliverymenStats.length > 0"
                        class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2"
                    >
                        <DeliverymanCard
                            v-for="stat in deliverymenStats"
                            :key="stat.deliverymanId"
                            :stats="stat"
                            @view-detail="handleViewDetail"
                            @orders-click="handleOrdersClick"
                            @base-amount-changed="handleBaseAmountChanged"
                            @unlock-day="handleUnlockDay"
                        />
                    </div>

                    <div v-else class="bg-gray-50 rounded-lg p-12 text-center">
                        <TruckIcon class="w-16 h-16 text-gray-300 mx-auto mb-4" />
                        <p class="text-gray-500">No hay domiciliarios con al menos un pedido adjudicado para esta fecha</p>
                    </div>
                </div>

                <!-- Derecha: Tabla de abonos -->
                <div>
                    <AdvancesTable
                        :advances="advances"
                        @create-advance="openAdvanceForm()"
                        @edit-advance="openAdvanceForm"
                        @delete-advance="handleDeleteAdvance"
                    />
                </div>
            </div>
            <!-- Mapa GPS: chunk y APIs solo tras "Ver ubicaciones" -->
            <div ref="liveMapSection" class="mt-6">
                <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-3">
                    <h2 class="text-lg font-semibold text-gray-900 flex items-center gap-2">
                        <span class="w-2.5 h-2.5 rounded-full"
                            :class="liveMapActivated && hasFreshDriverLocation ? 'bg-emerald-500 animate-pulse' : 'bg-gray-300'">
                        </span>
                        {{ isSelectedDateToday ? 'Ubicación en tiempo real' : 'Última ubicación del día' }}
                    </h2>
                    <template v-if="!liveMapActivated">
                        <BaseButton size="sm" variant="outline" @click="activateLiveMap" :loading="liveMapBootstrapping"
                            :disabled="loading || !resolvedBranchId">
                            Ver ubicaciones
                        </BaseButton>
                    </template>
                    <span v-else-if="isSelectedDateToday && !liveMapBootstrapping" class="text-xs"
                        :class="hasFreshDriverLocation ? 'text-gray-600' : 'text-amber-700'">
                        {{ !Object.keys(driverLocations).length ? 'Sin ubicaciones de jornadas abiertas'
                            : hasFreshDriverLocation ? 'GPS cada 15 s · Precisión en metros' : 'Sin muestras recientes · Última ubicación conocida' }}
                    </span>
                </div>

                <div v-if="!liveMapActivated"
                    class="rounded-xl border border-dashed border-gray-200 bg-gray-50/80 px-4 py-8 text-center text-sm text-gray-500">
                    <p class="max-w-md mx-auto">
                        El mapa y las consultas de ubicación no se cargan hasta que pulses <strong>Ver ubicaciones</strong>.
                        Así la página abre más rápido.
                    </p>
                </div>

                <div v-else class="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
                    <div v-if="liveMapBootstrapping" class="flex items-center justify-center gap-2 py-16 text-sm text-gray-500">
                        <ArrowPathIcon class="w-5 h-5 animate-spin" />
                        Cargando mapa y ubicaciones…
                    </div>
                    <DeliveryMapAsync
                        v-else
                        :orders="mapOrders"
                        :deliveryman-locations="driverLocations"
                        :focus-order-id="focusOrderId"
                        @focus-completed="handleInitialFocusCompleted"
                        @focus-unavailable="handleInitialFocusUnavailable"
                    />
                </div>
            </div>
        </div>

        <!-- Modales -->
        <AdvanceForm
            :is-open="showAdvanceForm"
            :deliverymen="deliverymenStats"
            :editing-advance="editingAdvance"
            :loading="submitting"
            @close="closeAdvanceForm"
            @submit="handleSubmitAdvance"
        />

        <DeliverymanDetailModal
            :is-open="showDetailModal"
            :detail="selectedDeliverymanDetail"
            :loading="loadingDetail"
            :liquidation-allowed-for-selected-date="isSelectedDateToday"
            @close="closeDetailModal"
            @open-liquidation="openLiquidationWizard"
        />

        <LiquidationWizardModal
            v-model="showLiquidationWizard"
            :detail="selectedDeliverymanDetail"
            :selected-date="selectedDate"
            :bank-options="bankOptions"
            @detail-refresh-requested="refreshSelectedDeliverymanData"
            @success="handleSettleSuccess"
        />

        <LiquidationConfirmModal
            v-if="liquidatedDeliveryman"
            :is-open="showLiquidationModal"
            :deliveryman-name="liquidatedDeliveryman.name"
            :amount="liquidatedDeliveryman.amount"
            :delivery-fees="liquidatedDeliveryman.deliveryFees"
            :loading-delivery-fees="liquidatedDeliveryman.loadingDeliveryFees"
            @close="closeLiquidationModal"
            @create-expense="openSuggestedExpense"
        />

        <ExpenseFormModal
            v-if="showExpenseForm"
            :is-open="showExpenseForm"
            :preset-deliveryman-id="suggestedExpense ? liquidatedDeliveryman?.id : null"
            :preset-line="suggestedExpense"
            :skip-auto-advance="suggestedExpense != null"
            @close="closeExpenseForm"
            @submit="handleExpenseCreated"
        />

        <DeliverymanOrdersModal
            :is-open="showOrdersModal"
            :deliveryman-id="ordersModalDeliveryman?.id ?? null"
            :deliveryman-name="ordersModalDeliveryman?.name || ''"
            :selected-date="selectedDate"
            @close="closeOrdersModal"
        />
    </div>
</template>

<script setup lang="ts">
import { createLatestRead } from '@/helpers/latestRead'
import { createSerialRefresh } from '@/utils/serialRefresh'
import type { DeliveryMapOrder } from '@/types/deliveryman'
import { shallowRef, ref, onMounted, onUnmounted, computed, defineAsyncComponent, nextTick, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/store/auth'
import { useToast } from '@/composables/useToast'
import { useSignalR } from '@/composables/useSignalR'
import { useNetworkActivityManager } from '@/composables/useNetworkActivityManager'
import { ORDERS_SIGNALR_HUB_URL } from '@/config/signalr'
import { deliverymanApi, type DeliverymanLastLocationDto } from '@/services/MainAPI/deliverymanApi'
import { orderApi } from '@/services/MainAPI/orderApi'
import type { OrderListItem } from '@/types/order'
import type { ExpenseHeader, ExpenseLinePreset } from '@/types/expense'
import type { DeliverymanStats, DeliverymanAdvance, DeliverymanDetail, SettleDeliverymanDayResultDto } from '@/types/deliveryman'
import { useOrdersDraftsStore } from '@/store/ordersDrafts'
import BaseDatePicker from '@/components/ui/BaseDatePicker.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import DeliverymanCard from '@/components/deliverymen/DeliverymanCard.vue'
import AdvancesTable from '@/components/deliverymen/AdvancesTable.vue'
import AdvanceForm from '@/components/deliverymen/AdvanceForm.vue'
import DeliverymanDetailModal from '@/components/deliverymen/DeliverymanDetailModal.vue'
import LiquidationWizardModal from '@/components/deliverymen/LiquidationWizardModal.vue'
import LiquidationConfirmModal from '@/components/deliverymen/LiquidationConfirmModal.vue'
import DeliverymanOrdersModal from '@/components/deliverymen/DeliverymanOrdersModal.vue'
import type { DriverLocation } from '@/components/delivery/DeliveryMap.vue'
import { ArrowPathIcon, PlusIcon, TruckIcon } from '@heroicons/vue/24/outline'
import { defaultBusinessCalendar, todayYmd } from '@/utils/datetime'
import { ordersForCurrentDeliveryRoutes } from '@/utils/deliveryMapRoutes'

const DeliveryMapAsync = defineAsyncComponent(() => import('@/components/delivery/DeliveryMap.vue'))
const ExpenseFormModal = defineAsyncComponent(() => import('@/components/expenses/ExpenseFormModal.vue'))

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const { success, error } = useToast()
const { on, off, connectionState, reconnectNow } = useSignalR(ORDERS_SIGNALR_HUB_URL)
const { isPageVisible } = useNetworkActivityManager()

// Estado
function queryValue(value: unknown): string | null {
    return typeof value === 'string' ? value : Array.isArray(value) && typeof value[0] === 'string' ? value[0] : null
}

function positiveQueryInt(value: unknown): number | null {
    const parsed = Number(queryValue(value))
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}

function validYmdQuery(value: unknown): string | null {
    const candidate = queryValue(value)
    if (!candidate || !/^\d{4}-\d{2}-\d{2}$/.test(candidate)) return null
    const [year, month, day] = candidate.split('-').map(Number)
    const parsed = new Date(Date.UTC(year, month - 1, day))
    return parsed.getUTCFullYear() === year
        && parsed.getUTCMonth() === month - 1
        && parsed.getUTCDate() === day
        ? candidate
        : null
}

const requestedOrderId = positiveQueryInt(route.query.orderId)
const requestedBranchId = positiveQueryInt(route.query.branchId)
const requestedDate = validYmdQuery(route.query.date)

const selectedDate = ref(requestedDate ?? todayYmd())
const loading = ref(false)
const submitting = ref(false)
const loadingDetail = ref(false)

const deliverymenStatsRaw = ref<DeliverymanStats[]>([])
const advances = ref<DeliverymanAdvance[]>([])
const baseAmounts = ref<Map<number, number>>(new Map())

// Modales
const showAdvanceForm = ref(false)
const showDetailModal = ref(false)
const showOrdersModal = ref(false)
const showLiquidationModal = ref(false)
const showLiquidationWizard = ref(false)
const showExpenseForm = ref(false)
const ordersModalDeliveryman = ref<{ id: number; name: string } | null>(null)
const editingAdvance = ref<DeliverymanAdvance | null>(null)
const selectedDeliverymanDetail = ref<DeliverymanDetail | null>(null)
const liquidatedDeliveryman = ref<{
    id: number
    date: string
    name: string
    amount: number
    deliveryFees: number | null
    loadingDeliveryFees: boolean
} | null>(null)
const suggestedExpense = ref<ExpenseLinePreset | null>(null)

/** Mapa: montaje del componente (chunk) y APIs GPS/pedidos solo tras el clic del usuario. */
const liveMapActivated = ref(false)
const liveMapBootstrapping = ref(false)
const liveMapSection = ref<HTMLElement | null>(null)
const focusOrderId = ref<number | null>(requestedOrderId)
const focusedOrder = ref<OrderListItem | null>(null)

const ordersDraftsStore = useOrdersDraftsStore()

/** Solo el día calendario actual en Colombia puede liquidarse desde esta vista. */
const mapClock = ref(Date.now())
const isSelectedDateToday = computed(() => {
    void mapClock.value
    return selectedDate.value === todayYmd()
})

const bankOptions = computed(() =>
    ordersDraftsStore.banks
        .filter((b) => b.active)
        .map((b) => ({ value: b.id, label: b.name }))
)

// Computed: aplicar overrides de baseAmount locales
const deliverymenStats = computed((): DeliverymanStats[] => {
    return deliverymenStatsRaw.value.map(stat => {
        const overrideBase = baseAmounts.value.get(stat.deliverymanId)
        const baseAmount = overrideBase ?? stat.baseAmount
        const currentBalance = stat.totalCash + baseAmount - stat.totalAdvances
        return { ...stat, baseAmount, currentBalance }
    })
})

// ─── GPS Tracking en tiempo real ────────────────────────────────────────────

/**
 * Ubicaciones GPS indexadas por deliverymanId.
 * Se actualiza vía SignalR o polling como fallback.
 */
const driverLocations = shallowRef<Record<number, DriverLocation>>({})
const hasFreshDriverLocation = computed(() =>
    isSelectedDateToday.value && Object.values(driverLocations.value)
        .some((location) => mapClock.value - location.updatedAt.getTime() < 30_000)
)

/**
 * Pedidos del día cargados por domiciliario (OnTheWay + Delivered), antes de filtrar por ruta activa.
 * El mapa solo debe mostrar pedidos de la ruta actual de cada uno (ver `mapOrders`).
 */
const mapOrdersFetched = ref<DeliveryMapOrder[]>([])

const mapOrders = computed<DeliveryMapOrder[]>((previous) => {
    const currentRouteOrders = ordersForCurrentDeliveryRoutes(mapOrdersFetched.value, driverLocations.value)
    const focused = focusedOrder.value
    const next = focused?.type === 'delivery' && !currentRouteOrders.some(order => order.id === focused.id)
        ? [...currentRouteOrders, focused].sort((a, b) => b.id - a.id) : currentRouteOrders
    return previous?.length === next.length && previous.every((item, i) => item === next[i]) ? previous : next
})

const resolvedBranchId = computed((): number | undefined => {
    if (authStore.userRole === 'Superadmin') {
        return focusedOrder.value?.branchId ?? requestedBranchId ?? authStore.user?.branchId ?? undefined
    }
    return authStore.user?.branchId ?? undefined
})

let _watchdogInterval: ReturnType<typeof setInterval> | null = null
let _pollInFlight = false
let _orderRefreshTimer: ReturnType<typeof setTimeout> | null = null
const GPS_INTERVAL_MS = 15_000

function readLocation(loc: DeliverymanLastLocationDto, previous?: DriverLocation): DriverLocation | undefined {
    const at = Date.parse(loc.recordedAt)
    if (!Number.isFinite(at) || !Number.isFinite(loc.latitude) || !Number.isFinite(loc.longitude)
        || Math.abs(loc.latitude) > 90 || Math.abs(loc.longitude) > 180) return previous
    if (previous && previous.updatedAt.getTime() > at) return previous
    const accuracyMeters = loc.accuracyMeters != null && Number.isFinite(loc.accuracyMeters) && loc.accuracyMeters >= 0
        ? loc.accuracyMeters : undefined
    const name = loc.deliverymanName ?? previous?.name ??
        deliverymenStats.value.find(item => item.deliverymanId === loc.deliverymanId)?.deliverymanName
    const deliveryRouteId = loc.deliveryRouteId ?? null
    if (previous && previous.updatedAt.getTime() === at && previous.name === name &&
        previous.accuracyMeters === accuracyMeters && previous.deliveryRouteId === deliveryRouteId) return previous
    return { lat: loc.latitude, lng: loc.longitude, updatedAt: new Date(at), name, deliveryRouteId, accuracyMeters }
}

function mergeSnapshot(rows: DeliverymanLastLocationDto[], initial: Record<number, DriverLocation>) {
    const current = driverLocations.value
    const next: Record<number, DriverLocation> = {}
    for (const loc of rows) {
        const point = readLocation(loc, current[loc.deliverymanId])
        if (point) next[loc.deliverymanId] = point
    }
    // Preserve any SignalR updates received after this request began.
    for (const [id, point] of Object.entries(current)) {
        if (point !== initial[+id] && !next[+id]) next[+id] = point
    }
    if (Object.keys(current).length !== Object.keys(next).length ||
        Object.keys(next).some(id => current[+id] !== next[+id])) driverLocations.value = next
}

const mapRefresh = createSerialRefresh(async context => {
    const branchId = resolvedBranchId.value
    const date = selectedDate.value
    const stats = deliverymenStats.value
    if (!branchId || !liveMapActivated.value) { mapOrdersFetched.value = []; return }
    const ids = new Set(stats.map(stat => stat.deliverymanId))
    const initial = driverLocations.value
    const live = isSelectedDateToday.value
    const orders: DeliveryMapOrder[] = []
    let page = 1, pages = 1
    do {
        const result = await deliverymanApi.getMap({ branchId, date, page, pageSize: 200, live }, context.signal)
        if (!context.isCurrent() || branchId !== resolvedBranchId.value || date !== selectedDate.value) return
        if (page === 1) mergeSnapshot(result.locations, initial)
        orders.push(...result.orders.items.filter(order => order.deliveryManId != null && ids.has(order.deliveryManId)))
        pages = result.orders.totalPages
        if (page < pages && !result.orders.items.length) throw new Error('La página de pedidos del mapa está incompleta.')
        page++
    } while (page <= pages)
    if (context.isCurrent()) mapOrdersFetched.value = orders
})
const loadMapOrdersForDeliverymen = (_stats?: DeliverymanStats[]) => mapRefresh.request(true)

const locationsRefresh = createSerialRefresh(async context => {
    const branchId = resolvedBranchId.value
    const date = selectedDate.value
    if (!branchId || _pollInFlight || !navigator.onLine || !liveMapActivated.value ||
        !isPageVisible.value || !isSelectedDateToday.value) return
    const initial = driverLocations.value
    const result = await deliverymanApi.getMap({ branchId, date, live: true, locationsOnly: true }, context.signal)
    if (!context.isCurrent() || branchId !== resolvedBranchId.value || date !== selectedDate.value || !isPageVisible.value) return
    const routeChanged = result.locations.some(loc =>
        (initial[loc.deliverymanId]?.deliveryRouteId ?? null) !== (loc.deliveryRouteId ?? null) &&
        (!initial[loc.deliverymanId] || Date.parse(loc.recordedAt) >= initial[loc.deliverymanId]!.updatedAt.getTime()))
    mergeSnapshot(result.locations, initial)
    if (routeChanged) scheduleMapOrdersRefresh()
})

function refreshLiveMapFromApi() {
    return locationsRefresh.request().catch(err => console.error('Error al sincronizar ubicaciones:', err))
}

const startWatchdog = () => {
    if (_watchdogInterval || !isSelectedDateToday.value || !isPageVisible.value) return
    mapClock.value = Date.now()
    _watchdogInterval = setInterval(() => {
        mapClock.value = Date.now()
        if (!isSelectedDateToday.value) { stopPolling(); return }
        void refreshLiveMapFromApi()
    }, GPS_INTERVAL_MS)
}

async function activateLiveMap() {
    if (liveMapActivated.value || !resolvedBranchId.value) return
    liveMapActivated.value = true
    liveMapBootstrapping.value = true
    _pollInFlight = true
    try {
        const list = deliverymenStats.value
        await loadMapOrdersForDeliverymen(list)
    } catch (err: any) {
        error('Error al cargar ubicaciones', err.message)
    } finally {
        _pollInFlight = false
        liveMapBootstrapping.value = false
        startWatchdog()
    }
}

const stopPolling = () => {
    locationsRefresh.cancel()
    if (_watchdogInterval) { clearInterval(_watchdogInterval); _watchdogInterval = null }
    if (_orderRefreshTimer) { clearTimeout(_orderRefreshTimer); _orderRefreshTimer = null }
}

function scheduleMapOrdersRefresh() {
    if (!liveMapActivated.value || !isPageVisible.value || _orderRefreshTimer) return
    _orderRefreshTimer = setTimeout(() => {
        _orderRefreshTimer = null
        void loadMapOrdersForDeliverymen(deliverymenStats.value).catch(err => {
            console.error('Error al sincronizar pedidos del mapa:', err)
        })
    }, 500)
}

function handleDeliverymanLocationUpdate(data: DeliverymanLastLocationDto) {
    if (!isSelectedDateToday.value || !liveMapActivated.value || !isPageVisible.value || !data?.deliverymanId) return
    const previous = driverLocations.value[data.deliverymanId]
    if (data.branchId != null ? data.branchId !== resolvedBranchId.value :
        !previous && !deliverymenStats.value.some(s => s.deliverymanId === data.deliverymanId)) return
    const point = readLocation(data, previous)
    if (!point || point === previous) return
    mapClock.value = Date.now()
    driverLocations.value = { ...driverLocations.value, [data.deliverymanId]: point }
    if ((previous?.deliveryRouteId ?? null) !== point.deliveryRouteId) scheduleMapOrdersRefresh()
}

const mapOrderEvents = [
    'OrderAssigned',
    'OrderModified',
    'OrderStatusChanged',
    'OrderCancelled',
    'OrderTransferred',
    'DeliveryRoutingPlanChanged',
    'RouteProposalClaimed',
]

// ─── Carga de datos ──────────────────────────────────────────────────────────

// Cargar datos: getDailyOverview; mapa (ubicaciones + pedidos) solo si ya se activó
const overviewRead = createLatestRead()
const loadData = async () => {
    const request = overviewRead.begin()
    loading.value = true
    try {
        const overview = await deliverymanApi.getDailyOverview({
            date: selectedDate.value,
            branchId: resolvedBranchId.value
        }, request.signal)
        if (!request.isCurrent()) return
        loading.value = false
        deliverymenStatsRaw.value = overview.deliverymen
        advances.value = overview.advances
        if (liveMapActivated.value) {
            await loadMapOrdersForDeliverymen()
            startWatchdog()
        } else {
            driverLocations.value = {}
            mapOrdersFetched.value = []
            stopPolling()
        }
    } catch (err: any) {
        if (request.isCurrent()) error('Error al cargar datos', err.message)
    } finally {
        if (request.isCurrent()) loading.value = false
    }
}

async function loadFocusedOrder() {
    const orderId = focusOrderId.value
    if (orderId == null) return
    try {
        const order = await orderApi.fetchDetail(orderId)
        focusedOrder.value = order
        selectedDate.value = defaultBusinessCalendar.formatYmd(order.createdAt)
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'No se pudo consultar el pedido seleccionado.'
        error('No se pudo cargar la ubicación del pedido', message)
    }
}

async function initializeView() {
    if (focusOrderId.value != null) {
        liveMapActivated.value = true
        liveMapBootstrapping.value = true
        await loadFocusedOrder()
    }

    try {
        await loadData()
        if (focusOrderId.value != null) {
            await nextTick()
            liveMapSection.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
    } finally {
        liveMapBootstrapping.value = false
    }
}

watch([selectedDate, resolvedBranchId], () => {
    stopPolling()
    mapRefresh.cancel()
    driverLocations.value = {}
    mapOrdersFetched.value = []
}, { flush: 'sync' })

async function handleDateChange() {
    focusOrderId.value = null
    focusedOrder.value = null
    const query = { ...route.query }
    delete query.orderId
    delete query.branchId
    delete query.date
    await router.replace({ name: 'DeliverymenManagement', query })
    await loadData()
}

function handleInitialFocusCompleted(orderId: number) {
    if (focusOrderId.value === orderId) focusOrderId.value = null
}

function handleInitialFocusUnavailable() {
    focusOrderId.value = null
}

// Handler: abrir modal de detalle con getDaySummary (datos frescos)
const handleViewDetail = async (deliverymanId: number) => {
    loadingDetail.value = true
    showDetailModal.value = true
    try {
        const overrideBase = baseAmounts.value.get(deliverymanId)
        const detail = await deliverymanApi.getDaySummary(deliverymanId, {
            date: selectedDate.value,
            ...(overrideBase != null ? { baseAmount: overrideBase } : {}),
        })
        selectedDeliverymanDetail.value = detail
    } catch (err: any) {
        error('Error al cargar detalle', err.message)
        showDetailModal.value = false
    } finally {
        loadingDetail.value = false
    }
}

/** Actualiza el saldo del modal y la tabla principal de abonos tras crear un gasto. */
const refreshSelectedDeliverymanData = async () => {
    const d = selectedDeliverymanDetail.value
    const detailRefresh = d
        ? (async () => {
              try {
                  const overrideBase = baseAmounts.value.get(d.deliverymanId)
                  const detail = await deliverymanApi.getDaySummary(d.deliverymanId, {
                      date: selectedDate.value,
                      ...(overrideBase != null ? { baseAmount: overrideBase } : {}),
                  })
                  selectedDeliverymanDetail.value = detail
              } catch (err: any) {
                  error('No se pudo actualizar el resumen del domiciliario', err.message)
              }
          })()
        : Promise.resolve()

    await Promise.all([detailRefresh, loadData()])
}

const openLiquidationWizard = () => {
    if (!selectedDeliverymanDetail.value || !isSelectedDateToday.value) return
    showLiquidationWizard.value = true
}

const handleSettleSuccess = async (
    result: SettleDeliverymanDayResultDto,
    { mode, date }: { mode: 1 | 2; date: string },
) => {
    const d = selectedDeliverymanDetail.value
    if (!d) return
    liquidatedDeliveryman.value = {
        id: d.deliverymanId,
        date,
        name: d.deliverymanName,
        amount: result.surplusApplied,
        deliveryFees: null,
        loadingDeliveryFees: mode === 1,
    }
    const settlement = liquidatedDeliveryman.value
    showLiquidationModal.value = true
    closeDetailModal()
    const refresh = loadData()
    if (settlement.loadingDeliveryFees) {
        try {
            const summary = await deliverymanApi.getDaySummary(settlement.id, { date })
            const fees = summary.fullDayStats?.totalDeliveryFee
            if (fees == null || !Number.isFinite(fees) || fees < 0) {
                throw new Error('El resumen no incluye las tarifas del día.')
            }
            settlement.deliveryFees = fees
        } catch (err) {
            if (settlement === liquidatedDeliveryman.value) {
                error('No se pudo calcular el gasto sugerido', err instanceof Error ? err.message : undefined)
            }
        } finally {
            settlement.loadingDeliveryFees = false
        }
    }
    await refresh
}

const handleUnlockDay = async (deliverymanId: number) => {
    try {
        await deliverymanApi.unlockDay(deliverymanId, selectedDate.value)
        success('Día desbloqueado', 5000, 'Ya puedes operar de nuevo con este domiciliario.')
        await loadData()
    } catch (err: any) {
        error('Error al desbloquear', err.message)
    }
}

const handleBaseAmountChanged = (deliverymanId: number, amount: number) => {
    baseAmounts.value.set(deliverymanId, amount)
}

const handleOrdersClick = (deliverymanId: number) => {
    const stat = deliverymenStats.value.find(s => s.deliverymanId === deliverymanId)
    if (stat) {
        ordersModalDeliveryman.value = { id: deliverymanId, name: stat.deliverymanName }
        showOrdersModal.value = true
    }
}

const closeOrdersModal = () => {
    showOrdersModal.value = false
    ordersModalDeliveryman.value = null
}

// Handlers de abonos
const openAdvanceForm = (advance?: DeliverymanAdvance) => {
    editingAdvance.value = advance || null
    showAdvanceForm.value = true
}

const closeAdvanceForm = () => {
    showAdvanceForm.value = false
    editingAdvance.value = null
}

const handleSubmitAdvance = async (data: { deliverymanId: number; amount: number; notes?: string }) => {
    submitting.value = true
    try {
        if (editingAdvance.value) {
            // Actualizar
            await deliverymanApi.updateAdvance(data.deliverymanId, editingAdvance.value.id, {
                amount: data.amount,
                notes: data.notes
            })
            success('Abono actualizado', 5000)
        } else {
            // Crear
            await deliverymanApi.createAdvance(data.deliverymanId, data)
            success('Abono creado', 5000)
        }
        
        closeAdvanceForm()
        await loadData()
    } catch (err: any) {
        error('Error al guardar abono', err.message)
    } finally {
        submitting.value = false
    }
}

const handleDeleteAdvance = async (advance: DeliverymanAdvance) => {
    try {
        await deliverymanApi.deleteAdvance(advance.deliverymanId, advance.id)
        success('Abono eliminado', 5000)
        await loadData()
    } catch (err: any) {
        error('Error al eliminar abono', err.message)
    }
}

const closeDetailModal = () => {
    showDetailModal.value = false
    selectedDeliverymanDetail.value = null
}

const closeLiquidationModal = () => {
    showLiquidationModal.value = false
    liquidatedDeliveryman.value = null
}

const openSuggestedExpense = (total: number) => {
    const settlement = liquidatedDeliveryman.value
    if (!settlement || settlement.deliveryFees == null) return
    suggestedExpense.value = {
        name: 'Domiciliario adicional',
        total,
        notes: settlement.name,
        idempotencyKey: `domiciliario-adicional:${settlement.id}:${settlement.date}`,
    }
    showLiquidationModal.value = false
    showExpenseForm.value = true
}

const closeExpenseForm = () => {
    showExpenseForm.value = false
    if (suggestedExpense.value) showLiquidationModal.value = true
    suggestedExpense.value = null
}

const handleExpenseCreated = async (expense: ExpenseHeader) => {
    showExpenseForm.value = false
    suggestedExpense.value = null
    closeLiquidationModal()
    success('Gasto registrado', 5000, `Comprobante #${expense.id}`)
    await loadData()
}

onMounted(() => {
    if (authStore.userRole !== 'Admin' && authStore.userRole !== 'Cashier' && authStore.userRole !== 'Superadmin') {
        router.push('/')
        return
    }

    ordersDraftsStore.loadBanks()
    void initializeView()

    on('DeliverymanLocationUpdate', handleDeliverymanLocationUpdate)
    mapOrderEvents.forEach(eventName => on(eventName, scheduleMapOrdersRefresh))
})

onUnmounted(() => {
    overviewRead.invalidate()
    mapRefresh.dispose()
    locationsRefresh.dispose()
    stopPolling()
    off('DeliverymanLocationUpdate', handleDeliverymanLocationUpdate)
    mapOrderEvents.forEach(eventName => off(eventName, scheduleMapOrdersRefresh))
})

watch(connectionState, (state, previous) => {
    if (!liveMapActivated.value || state !== 'connected' || !previous || previous === 'connected') return
    void refreshLiveMapFromApi()
})

watch(isPageVisible, (visible, wasVisible) => {
    if (!liveMapActivated.value || !isSelectedDateToday.value) return
    if (!visible) { stopPolling(); return }
    if (wasVisible) return
    startWatchdog()
    reconnectNow()
    void loadMapOrdersForDeliverymen().catch(err => console.error('Error al recuperar el mapa:', err))
})
</script>

