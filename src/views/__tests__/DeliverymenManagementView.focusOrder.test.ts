import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import DeliverymanCard from '@/components/deliverymen/DeliverymanCard.vue'
import DeliverymenManagementView from '@/views/DeliverymenManagementView.vue'

const apiMocks = vi.hoisted(() => ({
    fetchDetail: vi.fn(),
    fetchAssignedOrders: vi.fn(),
    getDailyOverview: vi.fn(),
    getDaySummary: vi.fn(),
    getLastLocation: vi.fn(),
    getMap: vi.fn(),
}))
const routerMocks = vi.hoisted(() => ({
    replace: vi.fn(),
    push: vi.fn(),
}))
const scrollIntoView = vi.hoisted(() => vi.fn())
const signalRMocks = vi.hoisted(() => ({
    on: vi.fn(),
    off: vi.fn(),
    reconnectNow: vi.fn(),
    connectionState: { __v_isRef: true, value: 'connected' },
}))

vi.mock('vue-router', () => ({
    useRoute: () => ({
        query: {
            orderId: '567',
            branchId: '999',
            date: '2026-07-23',
        },
    }),
    useRouter: () => routerMocks,
}))

vi.mock('@/store/auth', () => ({
    useAuthStore: () => ({
        userRole: 'Superadmin',
        user: { branchId: null },
    }),
}))

vi.mock('@/store/ordersDrafts', () => ({
    useOrdersDraftsStore: () => ({
        banks: [],
        loadBanks: vi.fn(),
    }),
}))

vi.mock('@/composables/useToast', () => ({
    useToast: () => ({
        success: vi.fn(),
        error: vi.fn(),
    }),
}))

vi.mock('@/composables/useSignalR', () => ({
    useSignalR: () => signalRMocks,
}))

vi.mock('@/services/MainAPI/orderApi', () => ({
    orderApi: {
        fetchDetail: apiMocks.fetchDetail,
        fetchAssignedOrders: apiMocks.fetchAssignedOrders,
    },
}))

vi.mock('@/services/MainAPI/deliverymanApi', () => ({
    deliverymanApi: {
        getDailyOverview: apiMocks.getDailyOverview,
        getDaySummary: apiMocks.getDaySummary,
        getLastLocation: apiMocks.getLastLocation,
        getMap: apiMocks.getMap,
    },
}))

const focusedOrder = {
    id: 567,
    branchId: 4,
    branchName: 'Castilla',
    takenById: 1,
    takenByName: 'Caja',
    customerId: 2,
    customerName: 'María',
    customerPhone: '3001234567',
    addressId: 3,
    addressDescription: 'Calle 10 # 20-30',
    addressAdditionalInfo: null,
    neighborhoodId: 1,
    neighborhoodName: 'Castilla',
    latitude: 6.24,
    longitude: -75.58,
    deliveryManId: 8,
    deliveryManName: 'Abelardo',
    deliveryRouteId: 30,
    guestName: null,
    type: 'delivery',
    typeDisplayName: 'Domicilio',
    deliveryFee: 5000,
    reservedFor: null,
    prepareAt: null,
    status: 'on_the_way',
    statusDisplayName: 'En camino',
    statusTimes: {},
    subtotal: 30000,
    total: 35000,
    discountTotal: 0,
    notes: null,
    cancelledReason: null,
    createdAt: '2026-07-24T15:00:00.000Z',
    updatedAt: '2026-07-24T15:00:00.000Z',
    bankPayments: [],
    appPayments: [],
    totalDeposited: 0,
    summaryLines: [],
    orderDetails: [],
}

describe('DeliverymenManagementView focused order navigation', () => {
    beforeEach(() => {
        apiMocks.getMap.mockReset().mockResolvedValue({ orders: { items: [focusedOrder], totalPages: 1 }, locations: [] })
        apiMocks.fetchDetail.mockReset().mockResolvedValue(focusedOrder)
        apiMocks.fetchAssignedOrders.mockReset().mockResolvedValue({
            items: [focusedOrder],
            totalCount: 1,
            page: 1,
            pageSize: 200,
            totalPages: 1,
        })
        apiMocks.getDailyOverview.mockReset().mockResolvedValue({
            deliverymen: [{
                deliverymanId: 8,
                deliverymanName: 'Abelardo',
                ordersCount: 1,
                averageDeliveryTime: 20,
                totalCash: 0,
                totalDeliveryFee: 5000,
                totalAdvances: 0,
                baseAmount: 0,
                currentBalance: 0,
            }],
            advances: [],
        })
        apiMocks.getDaySummary.mockReset().mockResolvedValue({
            deliverymanId: 8,
            deliverymanName: 'Abelardo',
            ordersCount: 1,
            averageDeliveryTime: 20,
            totalCash: 337000,
            totalDeliveryFee: 5000,
            totalAdvances: 0,
            baseAmount: 55000,
            currentBalance: 392000,
            orders: [],
        })
        apiMocks.getLastLocation.mockReset().mockResolvedValue({
            latitude: 6.23,
            longitude: -75.59,
            recordedAt: '2026-07-24T15:05:00.000Z',
            deliveryRouteId: 30,
        })
        routerMocks.replace.mockReset()
        routerMocks.push.mockReset()
        scrollIntoView.mockReset()
        Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
            configurable: true,
            value: scrollIntoView,
        })
    })

    it('muestra la jornada sin pedidos, procesa SignalR y recupera solo ubicaciones cada 15 s', async () => {
        vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
        vi.setSystemTime(new Date('2026-07-24T15:00:00Z'))
        signalRMocks.on.mockClear()
        const point = { deliverymanId: 20, deliverymanName: 'Ana', branchId: 4, latitude: 6.2, longitude: -75.6,
            recordedAt: '2026-07-24T15:00:00Z', accuracyMeters: 7, deliveryRouteId: null }
        const snapshot = { orders: { items: [], totalPages: 0 }, locations: [point] }
        apiMocks.getDailyOverview.mockResolvedValue({ deliverymen: [], advances: [] })
        apiMocks.getMap.mockResolvedValue(snapshot)
        const marker = {
            props: ['deliverymanLocations'],
            template: '<span data-test="live">{{ deliverymanLocations[20]?.lat }} · {{ deliverymanLocations[20]?.accuracyMeters }}</span>',
        }
        const wrapper = mount(DeliverymenManagementView, { global: { stubs: {
            MainLayout: { template: '<main><slot /></main>' }, BaseDatePicker: true, BaseButton: true,
            AdvancesTable: true, AdvanceForm: true, DeliverymanDetailModal: true, LiquidationWizardModal: true,
            LiquidationConfirmModal: true, DeliverymanOrdersModal: true, AsyncComponentWrapper: marker, DeliveryMap: marker,
        } } })
        try {
            await flushPromises()
            await vi.dynamicImportSettled()
            await flushPromises()
            const onGps = signalRMocks.on.mock.calls.find(([name]) => name === 'DeliverymanLocationUpdate')![1]
            expect(wrapper.get('[data-test="live"]').text()).toBe('6.2 · 7')
            await vi.advanceTimersByTimeAsync(14999)
            expect(apiMocks.getMap).toHaveBeenCalledTimes(1)
            onGps({ ...point, latitude: 6.3, accuracyMeters: 4, recordedAt: '2026-07-24T15:00:14Z' })
            onGps({ ...point, latitude: 6.5, branchId: 7, recordedAt: '2026-07-24T15:00:15Z' })
            onGps(point)
            await vi.advanceTimersByTimeAsync(1)
            await flushPromises()
            expect(apiMocks.getMap).toHaveBeenCalledTimes(2)
            expect(apiMocks.getMap).toHaveBeenLastCalledWith(expect.objectContaining({
                branchId: 4, locationsOnly: true, live: true,
            }), expect.any(AbortSignal))
            expect(wrapper.get('[data-test="live"]').text()).toBe('6.3 · 4')
            apiMocks.getMap.mockResolvedValue({ ...snapshot, locations: [] })
            await vi.advanceTimersByTimeAsync(15000)
            await flushPromises()
            expect(wrapper.text()).toContain('Sin ubicaciones de jornadas abiertas')
            expect(apiMocks.getDailyOverview).toHaveBeenCalledTimes(1)
            expect(apiMocks.getLastLocation).not.toHaveBeenCalled()
            const calls = apiMocks.getMap.mock.calls.length
            vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
            document.dispatchEvent(new Event('visibilitychange'))
            await vi.advanceTimersByTimeAsync(45000)
            expect(apiMocks.getMap).toHaveBeenCalledTimes(calls)
            vi.restoreAllMocks()
            document.dispatchEvent(new Event('visibilitychange'))
            await flushPromises()
            expect(apiMocks.getMap).toHaveBeenCalledTimes(calls + 1)
        } finally {
            vi.restoreAllMocks()
            wrapper.unmount()
            vi.useRealTimers()
        }
    })

    it('activa el mapa, valida sucursal y fecha con el pedido y propaga el foco', async () => {
        const wrapper = mount(DeliverymenManagementView, {
            global: {
                stubs: {
                    MainLayout: { template: '<main><slot /></main>' },
                    BaseDatePicker: { template: '<input />' },
                    BaseButton: { template: '<button><slot /></button>' },
                    DeliverymanCard: true,
                    AdvancesTable: true,
                    AdvanceForm: true,
                    DeliverymanDetailModal: true,
                    LiquidationWizardModal: true,
                    LiquidationConfirmModal: true,
                    DeliverymanOrdersModal: true,
                    AsyncComponentWrapper: {
                        props: ['orders', 'deliverymanLocations', 'focusOrderId'],
                        template: '<div data-test="delivery-map" :data-focus="focusOrderId" :data-orders="orders.length" />',
                    },
                    DeliveryMap: {
                        props: ['orders', 'deliverymanLocations', 'focusOrderId'],
                        emits: ['focus-completed'],
                        template: '<button data-test="delivery-map" :data-focus="focusOrderId" :data-orders="orders.length" @click="$emit(\'focus-completed\', focusOrderId)" />',
                    },
                },
            },
        })
        await flushPromises()
        await vi.dynamicImportSettled()
        await flushPromises()

        expect(apiMocks.fetchDetail).toHaveBeenCalledWith(567)
        expect(apiMocks.getDailyOverview).toHaveBeenCalledWith({
            date: '2026-07-24',
            branchId: 4,
        }, expect.any(AbortSignal))
        expect(apiMocks.getMap).toHaveBeenCalledWith(expect.objectContaining({ date: '2026-07-24', branchId: 4 }), expect.any(AbortSignal))
        expect(apiMocks.fetchAssignedOrders).not.toHaveBeenCalled()
        expect(apiMocks.getLastLocation).not.toHaveBeenCalled()
        const map = wrapper.get('[data-test="delivery-map"]')
        expect(map.attributes('data-focus')).toBe('567')
        expect(map.attributes('data-orders')).toBe('1')
        expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })

        await map.trigger('click')
        expect(wrapper.get('[data-test="delivery-map"]').attributes('data-focus')).toBeUndefined()

        wrapper.unmount()
    })

    it('refresca el detalle y la tabla de abonos después de crear un gasto', async () => {
        const wrapper = mount(DeliverymenManagementView, {
            global: {
                stubs: {
                    MainLayout: { template: '<main><slot /></main>' },
                    BaseDatePicker: { template: '<input />' },
                    BaseButton: { template: '<button><slot /></button>' },
                    DeliverymanCard: true,
                    AdvancesTable: true,
                    AdvanceForm: true,
                    DeliverymanDetailModal: true,
                    LiquidationWizardModal: true,
                    LiquidationConfirmModal: true,
                    DeliverymanOrdersModal: true,
                    AsyncComponentWrapper: true,
                    DeliveryMap: true,
                },
            },
        })
        await flushPromises()
        await vi.dynamicImportSettled()
        await flushPromises()

        wrapper.findComponent({ name: 'DeliverymanCard' }).vm.$emit('view-detail', 8)
        await flushPromises()

        const createdAdvance = {
            id: 91,
            deliverymanId: 8,
            deliverymanName: 'Abelardo',
            amount: 61800,
            paymentMethod: 2,
            expenseHeaderId: 730,
            notes: 'gasto #730 - Proveedor General',
            createdAt: '2026-07-24T16:00:00Z',
            createdBy: 1,
            createdByName: 'Caja',
            branchId: 4,
            branchName: 'Castilla',
            updatedAt: '2026-07-24T16:00:00Z',
        }
        apiMocks.getDailyOverview.mockResolvedValueOnce({
            deliverymen: [{
                deliverymanId: 8,
                deliverymanName: 'Abelardo',
                ordersCount: 1,
                averageDeliveryTime: 20,
                totalCash: 337000,
                totalDeliveryFee: 5000,
                totalAdvances: 61800,
                baseAmount: 55000,
                currentBalance: 330200,
            }],
            advances: [createdAdvance],
        })
        apiMocks.getDaySummary.mockResolvedValueOnce({
            deliverymanId: 8,
            deliverymanName: 'Abelardo',
            ordersCount: 1,
            averageDeliveryTime: 20,
            totalCash: 337000,
            totalDeliveryFee: 5000,
            totalAdvances: 61800,
            baseAmount: 55000,
            currentBalance: 330200,
            orders: [],
        })

        wrapper.findComponent({ name: 'LiquidationWizardModal' }).vm.$emit('detail-refresh-requested')
        await flushPromises()

        expect(apiMocks.getDailyOverview).toHaveBeenCalledTimes(2)
        expect(apiMocks.getDaySummary).toHaveBeenCalledTimes(2)
        expect(wrapper.findComponent({ name: 'AdvancesTable' }).props('advances')).toEqual([createdAdvance])

        wrapper.unmount()
    })

    it('abre un solo formulario libre y sugiere el pago del día exclusivamente al liquidar totalmente', async () => {
        const wrapper = mount(DeliverymenManagementView, {
            global: {
                stubs: {
                    BaseDatePicker: true,
                    BaseButton: { template: '<button><slot /></button>' },
                    BaseDialog: {
                        props: ['modelValue'],
                        template: '<section v-if="modelValue"><slot /><slot name="footer" /></section>',
                    },
                    AdvanceForm: true,
                    AdvancesTable: true,
                    DeliverymanCard: true,
                    DeliverymanDetailModal: true,
                    LiquidationWizardModal: true,
                    DeliverymanOrdersModal: true,
                    DeliveryMap: true,
                    ExpenseFormModal: {
                        name: 'ExpenseFormModal',
                        props: ['isOpen', 'presetDeliverymanId', 'presetLine', 'skipAutoAdvance'],
                        emits: ['close', 'submit'],
                        template: '<div />',
                    },
                },
            },
        })
        await flushPromises()

        const buttons = () => wrapper.findAll('button')
        const expenseForm = () => wrapper.findComponent({ name: 'ExpenseFormModal' })
        const newExpenseButtons = buttons().filter(button => button.text() === 'Nuevo gasto')
        expect(newExpenseButtons).toHaveLength(1)
        await newExpenseButtons[0]!.trigger('click')
        await vi.dynamicImportSettled()
        expect(expenseForm().props('presetLine')).toBeNull()
        expenseForm().vm.$emit('close')
        await flushPromises()

        const openDetail = async () => {
            wrapper.findComponent({ name: 'DeliverymanCard' }).vm.$emit('view-detail', 8)
            await flushPromises()
        }
        const wizard = wrapper.findComponent({ name: 'LiquidationWizardModal' })
        const result = { advances: [], surplusApplied: 392000 }
        const date = '2026-07-24'
        await openDetail()
        wizard.vm.$emit('success', result, { mode: 2, date })
        await flushPromises()
        expect(buttons().some(button => button.text() === 'Crear gasto sugerido')).toBe(false)
        expect(apiMocks.getDaySummary).toHaveBeenCalledTimes(1)
        await buttons().find(button => button.text() === 'Cerrar')!.trigger('click')

        await openDetail()
        apiMocks.getDaySummary.mockResolvedValueOnce({ fullDayStats: { totalDeliveryFee: 27000 }, totalDeliveryFee: 5000 })
        wizard.vm.$emit('success', result, { mode: 1, date })
        await flushPromises()
        expect(apiMocks.getDaySummary).toHaveBeenLastCalledWith(8, { date })
        const basic = wrapper.get('input[type="number"]')
        expect(basic.element.value).toBe('60000')
        await basic.setValue(70000)
        await buttons().find(button => button.text() === 'Crear gasto sugerido')!.trigger('click')
        await flushPromises()

        const preset = {
            name: 'Domiciliario adicional',
            total: 97000,
            notes: 'Abelardo',
            idempotencyKey: 'domiciliario-adicional:8:2026-07-24',
        }
        expect(expenseForm().props()).toMatchObject({ presetDeliverymanId: 8, presetLine: preset, skipAutoAdvance: true })
        expenseForm().vm.$emit('close')
        await flushPromises()
        await buttons().find(button => button.text() === 'Crear gasto sugerido')!.trigger('click')
        expect(expenseForm().props('presetLine')).toEqual(preset)

        expenseForm().vm.$emit('submit', { id: 730 })
        await flushPromises()
        expect(expenseForm().exists()).toBe(false)
        expect(buttons().some(button => button.text() === 'Crear gasto sugerido')).toBe(false)
        wrapper.unmount()
    })
})

it('muestra el aviso de entrega en lugar del saldo y oculta el cobro cuando el día ya está liquidado', async () => {
    const stats = {
        deliverymanId: 8,
        deliverymanName: 'Abelardo',
        ordersCount: 1,
        averageDeliveryTime: 20,
        totalCash: 337000,
        totalDeliveryFee: 5000,
        totalAdvances: 0,
        baseAmount: 55000,
        currentBalance: 392000,
        ordersOnTheWayCount: 2,
    }
    const wrapper = mount(DeliverymanCard, { props: { stats } })
    expect(wrapper.classes()).toContain('bg-red-50')
    expect(wrapper.text()).toContain('2 pedidos en camino')
    expect(wrapper.text()).not.toContain('Saldo a entregar')

    await wrapper.setProps({ stats: { ...stats, ordersOnTheWayCount: 0 } })
    expect(wrapper.text()).toContain('Saldo a entregar')
    await wrapper.setProps({ stats: { ...stats, ordersOnTheWayCount: 0, dayBlocked: true } })
    expect(wrapper.text()).toContain('Liquidado')
    expect(wrapper.text()).not.toContain('Saldo a entregar')
    wrapper.unmount()
})
