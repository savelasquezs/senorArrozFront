import { mount, shallowMount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import OrdersList from '@/views/OrdersList.vue'
import OrdersTable from '@/components/orders/OrdersTable.vue'
import ReservationsTable from '@/components/reservations/ReservationsTable.vue'
import type { OrderListItem } from '@/types/order'
import BaseInput from '@/components/ui/BaseInput.vue'
import EditCustomerModal from '@/components/orders/EditCustomerModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import BankPaymentMatches from '@/components/orders/BankPaymentMatches.vue'
import UnassignedBankAlerts from '@/components/orders/UnassignedBankAlerts.vue'
import BankReconciliationProgressDialog from '@/components/orders/BankReconciliationProgressDialog.vue'

const mocks = vi.hoisted(() => ({
    receiptUpdate: vi.fn(), receiptRemove: vi.fn(),
    listBankPayments: vi.fn(), unverifyByDate: vi.fn(), reconciliationBanks: vi.fn(),
    outlookStatus: vi.fn(),
    requestReconciliationRun: vi.fn(), getReconciliationRun: vi.fn(),
    getReconciliation: vi.fn(), confirmReconciliation: vi.fn(), getUnassignedAlerts: vi.fn(),
    search: vi.fn(), deliverymen: vi.fn(), branches: vi.fn(), options: vi.fn(), payment: vi.fn(), toast: vi.fn(), replace: vi.fn(),
    changes: {
        changed: null as null | ((event: any) => void),
        reconciled: null as null | ((orderId: number) => void),
        resume: null as null | (() => void),
    },
    banksLoaded: vi.fn().mockResolvedValue(undefined),
    appsLoaded: vi.fn().mockResolvedValue(undefined),
    getReservationConfirmations: vi.fn(), sendReservationConfirmation: vi.fn(), verifyReservationByPhone: vi.fn(),
}))
const state = reactive({ role: 'Cashier', branchId: 1, query: {} as Record<string, string> })
const localBanks = [{ id: 101, name: 'Banco Origen', branchId: 1, active: true }]
const localApps = [{ id: 301, name: 'App Origen', branchId: 1, active: true }]
vi.mock('vue-router', () => ({
    useRoute: () => ({ get query() { return state.query } }),
    useRouter: () => ({ replace: mocks.replace, resolve: () => ({ href: '/whatsapp' }) }),
}))
vi.mock('@/store/auth', () => ({ useAuthStore: () => ({
    get userRole() { return state.role },
    get branchId() { return state.branchId },
    get isSuperadmin() { return state.role === 'Superadmin' },
}) }))
vi.mock('@/store/branchContext', () => ({ useBranchContextStore: () => ({ selectedBranchId: 1 }) }))
vi.mock('@/store/banks', () => ({ useBanksStore: () => ({ options: localBanks, list: null, ensureListLoaded: mocks.banksLoaded }) }))
vi.mock('@/store/apps', () => ({ useAppsStore: () => ({ options: localApps, list: null, ensureListLoaded: mocks.appsLoaded }) }))
vi.mock('@/services/MainAPI/orderApi', () => ({ orderApi: { searchOrders: mocks.search, getDeliverymanOptions: mocks.deliverymen } }))
vi.mock('@/services/MainAPI/orderManagementApi', () => ({ orderManagementApi: { remoteBranches: mocks.branches, options: mocks.options } }))
vi.mock('@/services/MainAPI/reservationDepositApi', () => ({ reservationDepositApi: { updateAmount: mocks.receiptUpdate, remove: mocks.receiptRemove } }))
vi.mock('@/services/MainAPI/whatsappApi', () => ({ whatsappApi: {
    getReservationConfirmations: mocks.getReservationConfirmations,
    sendReservationConfirmation: mocks.sendReservationConfirmation,
    verifyReservationByPhone: mocks.verifyReservationByPhone,
} }))
vi.mock('@/services/MainAPI/bankPaymentApi', () => ({ bankPaymentApi: {
    createBankPayment: mocks.payment,
    getBankPayments: mocks.listBankPayments,
    getReconciliationBanks: mocks.reconciliationBanks,
    getOutlookStatus: mocks.outlookStatus,
    requestReconciliationRun: mocks.requestReconciliationRun,
    getReconciliationRun: mocks.getReconciliationRun,
    getReconciliation: mocks.getReconciliation,
    confirmReconciliation: mocks.confirmReconciliation,
    getUnassignedAlerts: mocks.getUnassignedAlerts,
    unverifyBankPaymentsByDate: mocks.unverifyByDate,
} }))
vi.mock('@/composables/useSignalR', () => ({ useSignalR: () => ({
    on: (event: string, callback: (orderId: number) => void) => {
        if (event === 'BankReconciliationChanged') mocks.changes.reconciled = callback
    },
}) }))
vi.mock('@/composables/useToast', () => ({ useToast: () => ({ success: vi.fn(), error: mocks.toast }) }))
vi.mock('@/composables/useOrderPermissions', () => ({ useOrderPermissions: () => ({
    getNextAllowedStatus: vi.fn(), canChangeStatus: () => true, canVerifyPayments: () => true, canUnverifyPayments: () => true,
}) }))
vi.mock('@/composables/useOrderManagementUpdates', () => ({ useOrderManagementUpdates: (changed: any, resume: any) => {
    mocks.changes.changed = changed
    mocks.changes.resume = resume
    return { isPageVisible: ref(true), isOnline: ref(true) }
} }))
const local = { id: 10, branchId: 1, branchName: 'Santander', type: 'delivery', status: 'taken',
    managementVersion: 1, total: 30000, bankPayments: [], appPayments: [], createdAt: '2026-10-12T15:00:00Z' }
const remote = { ...local, id: 20, branchId: 2, branchName: 'Manrique', originBranchId: 1, managementVersion: 7 }
const paged = (items: any[]) => ({ items, totalCount: items.length })
let wrapper: VueWrapper
function mountView() {
    wrapper = shallowMount(OrdersList, { global: { stubs: {
        MainLayout: { template: '<div><slot /></div>' },
        BaseButton: { template: '<button><slot /></button>' },
        BaseAlert: { template: '<div><slot /></div>' },
        BaseDialog: { props: ['modelValue'], template: '<div v-if="modelValue"><slot /><slot name="footer" /></div>' },
    } } })
    return wrapper
}
async function clickTab(label: string) {
    const button = wrapper.findAll('button').find(b => b.text() === label)
    expect(button, `Tab ${label}`).toBeTruthy()
    await button!.trigger('click'); await flushPromises()
}
beforeEach(() => {
    vi.clearAllMocks()
    state.role = 'Cashier'; state.branchId = 1; state.query = {}
    mocks.branches.mockResolvedValue([{ id: 2, name: 'Manrique', sampleOrderId: 20 }])
    mocks.options.mockResolvedValue({ branchId: 2, branchName: 'Manrique', banks: [{ id: 202, name: 'Banco Destino', active: true }], apps: [], deliverymen: [], maxFreeDeliveryDiscount: 3000 })
    mocks.search.mockImplementation(async body => paged(body.remoteOnly ? [remote] : [local]))
    mocks.reconciliationBanks.mockResolvedValue([])
    mocks.outlookStatus.mockResolvedValue(null)
    mocks.getReconciliationRun.mockResolvedValue(null)
    mocks.deliverymen.mockResolvedValue([{ value: 17, label: 'Kevin' }])
    mocks.payment.mockResolvedValue({ id: 500, bankId: 202, orderId: 20, amount: 30000 })
    mocks.replace.mockImplementation(async ({ query }) => { state.query = query })
})
afterEach(() => { wrapper?.unmount(); vi.useRealTimers() })

describe('remote order workspaces', () => {
    it('uses payment catalogs for local shortcuts and filters before visiting administrative lists', async () => {
        mountView(); await flushPromises()
        expect(wrapper.findComponent(OrdersTable).props('quickBanks')).toEqual(localBanks)
        await wrapper.findAll('button').find(button => button.text() === 'Ver filtros avanzados')!.trigger('click')
        const selects = wrapper.findAllComponents(BaseSelect)
        expect(selects.find(select => select.attributes('placeholder') === 'Banco (pagos)')?.props('options'))
            .toContainEqual({ value: 101, label: 'Banco Origen' })
        expect(selects.find(select => select.attributes('placeholder') === 'App (pagos)')?.props('options'))
            .toContainEqual({ value: 301, label: 'App Origen' })
    })

    it('registers only the remaining balance through a local bank shortcut', async () => {
        const partiallyPaid = { ...local, bankPayments: [{ id: 8, bankId: 101, amount: 10000 }] }
        mocks.search.mockResolvedValue(paged([partiallyPaid]))
        mocks.payment.mockResolvedValue({ id: 501, bankId: 101, orderId: 10, amount: 20000 })
        mountView(); await flushPromises()
        wrapper.findComponent(OrdersTable).vm.$emit('quick-bank-transfer', partiallyPaid, 101)
        await flushPromises()
        expect(mocks.payment).toHaveBeenCalledWith({ orderId: 10, bankId: 101, amount: 20000 }, partiallyPaid)
        expect(wrapper.findComponent(OrdersTable).props('orders')[0].bankPayments).toHaveLength(2)
    })

    it('marks the selected local payment as verified when the bank assignment succeeds', async () => {
        const payment = { id: 8, bankId: 101, amount: 10000 }
        const order = { ...local, bankPayments: [payment] }
        mocks.search.mockResolvedValue(paged([order]))
        mocks.reconciliationBanks.mockResolvedValue([101])
        mountView(); await flushPromises()

        const table = wrapper.findComponent(OrdersTable)
        expect(table.props('reconciliationBanks')).toEqual([101])
        table.vm.$emit('bank-reconciliation-confirmed', payment.id)
        await flushPromises()

        expect(table.props('orders')[0].bankPayments[0].isVerified).toBe(true)
    })

    it('shows local rows while bank options are still pending', async () => {
        mocks.banksLoaded.mockReturnValueOnce(new Promise(() => {}))
        mountView(); await flushPromises()
        expect(mocks.search).toHaveBeenCalledOnce()
        expect(wrapper.findComponent(OrdersTable).props('orders')).toEqual([local])
    })

    it('aborts the table transport when its owner unmounts', async () => {
        mocks.search.mockReturnValueOnce(new Promise(() => {}))
        mountView(); await flushPromises()
        const signal = mocks.search.mock.calls[0]![1] as AbortSignal
        expect(signal.aborted).toBe(false)
        wrapper.unmount()
        expect(signal.aborted).toBe(true)
    })

    it('makes only one orders/search call per complete local and remote tab', async () => {
        const withDriver = (o: typeof local) => ({
            ...o, deliveryManId: 17, deliveryManName: 'Kevin',
        })
        mocks.search.mockImplementation(async body => paged(
            body.remoteOnly ? [withDriver(remote)] : [withDriver(local)],
        ))
        mountView(); await flushPromises()
        expect(mocks.search).toHaveBeenCalledTimes(1)
        expect(mocks.search.mock.calls[0]![0].type).toBeUndefined()
        await clickTab('Pedidos de Manrique')
        expect(mocks.search).toHaveBeenCalledTimes(2)
        expect(mocks.search.mock.calls[1]![0]).toMatchObject({ remoteOnly: true, branchId: 2 })
        await clickTab('Pedidos del día')
        expect(mocks.search).toHaveBeenCalledTimes(3)
    })

    it('uses projected deliverymen without downloading all order pages', async () => {
        mocks.search.mockImplementation(async body => body.type === 'delivery'
            ? paged([{ ...local, deliveryManId: 17, deliveryManName: 'Kevin' }])
            : { ...paged([local]), totalCount: 150 })
        mountView(); await flushPromises()
        expect(mocks.search).toHaveBeenCalledTimes(1)
        expect(mocks.deliverymen).toHaveBeenCalledOnce()
        expect(wrapper.findComponent(OrdersTable).props('orders')).toEqual([local])
    })

    it('coalesces identical in-flight deliverymen searches during an overlapping date refresh', async () => {
        let finishDeliverymen!: (value: any) => void
        mocks.search.mockResolvedValue({ ...paged([local]), totalCount: 150 })
        mocks.deliverymen.mockImplementation(() => new Promise(resolve => { finishDeliverymen = resolve }))
        mountView()
        await flushPromises()

        // The first page is incomplete; the dropdown requests a full deliverymen
        // search. A second refresh with the same date must join that HTTP request.
        expect(mocks.deliverymen).toHaveBeenCalledOnce()
        wrapper.findComponent(BaseSelect).vm.$emit('update:modelValue', 'today')
        await flushPromises()
        expect(mocks.deliverymen).toHaveBeenCalledOnce()

        finishDeliverymen([{ value: 17, label: 'Kevin' }])
        await flushPromises()
        expect(wrapper.findComponent(OrdersTable).props('orders')).toEqual([local])
    })

    it('shares catalog requests with MainLayout using the actual branch scope', async () => {
        mountView(); await flushPromises()
        expect(mocks.banksLoaded).toHaveBeenCalledWith(1)
        expect(mocks.appsLoaded).toHaveBeenCalledWith(1)
        expect(mocks.branches).toHaveBeenCalledTimes(1)
    })

    it('does not reload fresh order data just because a tab loses and regains focus', async () => {
        mountView(); await flushPromises()
        const searchesBefore = mocks.search.mock.calls.length
        const branchesBefore = mocks.branches.mock.calls.length
        vi.useFakeTimers()
        mocks.changes.resume!()
        await vi.advanceTimersByTimeAsync(850)
        expect(mocks.search.mock.calls.length).toBe(searchesBefore)
        expect(mocks.branches.mock.calls.length).toBe(branchesBefore)
    })

    it('keeps all order rows visible on a later background refresh', async () => {
        mountView(); await flushPromises()
        const before = mocks.search.mock.calls.length
        let resolveSearch!: (value: any) => void
        mocks.search.mockImplementation(() => new Promise(resolve => { resolveSearch = resolve }))
        vi.useFakeTimers()
        await vi.advanceTimersByTimeAsync(31_000)
        mocks.changes.resume!()
        await vi.advanceTimersByTimeAsync(650)
        expect(mocks.search).toHaveBeenCalledTimes(before + 1)
        expect(wrapper.findComponent(OrdersTable).props('loading')).toBe(false)
        expect(wrapper.findComponent(OrdersTable).props('orders')).toEqual([local])
        resolveSearch(paged([local]))
        await flushPromises()
        expect(mocks.branches).toHaveBeenCalledTimes(1)
    })

    it('ignores unrelated remote events while monitoring local orders', async () => {
        mountView(); await flushPromises()
        const before = mocks.search.mock.calls.length
        vi.useFakeTimers()
        mocks.changes.changed!({ orderId: 20, branchId: 2, originBranchId: 1, managementVersion: 2 })
        await vi.advanceTimersByTimeAsync(750)
        expect(mocks.search).toHaveBeenCalledTimes(before)
        expect(mocks.branches).toHaveBeenCalledTimes(1)
    })

    it('reuses the normal table and sends source-filtered destination queries without changing the session', async () => {
        mountView(); await flushPromises()
        expect(wrapper.findComponent(OrdersTable).props('orders')).toEqual([local])
        await clickTab('Pedidos de Manrique')
        const table = wrapper.findComponent(OrdersTable)
        expect(table.props('orders')).toEqual([remote])
        expect(table.props('quickBanks')).toEqual([{ id: 202, name: 'Banco Destino', active: true }])
        expect(table.props('detailQuery')).toEqual({ remoteBranchId: '2' })
        expect(mocks.search).toHaveBeenLastCalledWith(expect.objectContaining({ remoteOnly: true, branchId: 2 }), expect.any(AbortSignal))
        expect(mocks.options).toHaveBeenCalledWith(20)
        expect(state.branchId).toBe(1)
        expect(localBanks[0]!.id).toBe(101)
        await clickTab('Pedidos del día')
        expect(wrapper.findComponent(OrdersTable).props('orders')).toEqual([local])
        expect(mocks.search.mock.lastCall![0]).not.toHaveProperty('remoteOnly')
        expect(wrapper.findComponent(OrdersTable).props('quickBanks')[0].id).toBe(101)
    })
    it('supports returning directly from a remote order detail', async () => {
        state.query = { remoteBranchId: '2' }
        mountView(); await flushPromises()
        expect(wrapper.findComponent(OrdersTable).props('orders')).toEqual([remote])
        expect(mocks.search.mock.calls.every(([body]) => body.remoteOnly === true)).toBe(true)
    })
    it('does not turn an unknown remote tab into a misleading local list', async () => {
        state.query = { remoteBranchId: '99' }
        mountView(); await flushPromises()
        expect(wrapper.findComponent(OrdersTable).props('orders')).toEqual([])
        expect(mocks.search).not.toHaveBeenCalled()
        expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    })
    it('does not expose remote tabs to kitchen staff', async () => {
        state.role = 'Kitchen'
        mountView(); await flushPromises()
        expect(mocks.branches).not.toHaveBeenCalled()
        expect(wrapper.text()).not.toContain('Pedidos de Manrique')
    })
    it('passes the clicked order snapshot to remote quick payment writes', async () => {
        state.query = { remoteBranchId: '2' }
        mountView(); await flushPromises()
        wrapper.findComponent(OrdersTable).vm.$emit('quick-bank-transfer', remote, 202)
        await flushPromises()
        expect(mocks.payment).toHaveBeenCalledWith({ orderId: 20, bankId: 202, amount: 30000 }, remote)
        expect(remote.managementVersion).toBe(7)
    })
    it('does not auto-replace the version in an open editor on another branch update', async () => {
        mountView(); await flushPromises(); await clickTab('Pedidos de Manrique')
        wrapper.findComponent(OrdersTable).vm.$emit('edit-customer', remote)
        await flushPromises()
        vi.useFakeTimers()
        const previousReads = mocks.search.mock.calls.length
        mocks.changes.changed!({ orderId: 20, managementVersion: 8 })
        await vi.advanceTimersByTimeAsync(550)
        expect(mocks.search.mock.calls.length).toBe(previousReads)
        expect(wrapper.findComponent(EditCustomerModal).props('order').managementVersion).toBe(7)
        wrapper.findComponent(EditCustomerModal).vm.$emit('close')
        await vi.advanceTimersByTimeAsync(550)
        expect(mocks.search.mock.calls.length).toBeGreaterThan(previousReads)
    })
    it('does not let a late remote response overwrite the local tab', async () => {
        mountView(); await flushPromises()
        let finishRemote!: (value: any) => void
        mocks.search.mockImplementation(body => body.remoteOnly
            ? new Promise(resolve => { finishRemote = resolve })
            : Promise.resolve(paged([local])))
        const remoteButton = wrapper.findAll('button').find(b => b.text() === 'Pedidos de Manrique')!
        await remoteButton.trigger('click'); await flushPromises()
        await clickTab('Pedidos del día')
        finishRemote(paged([remote])); await flushPromises()
        expect(wrapper.findComponent(OrdersTable).props('orders')).toEqual([local])
    })
    it('requests active reservations from the server and preserves server totals across pages', async () => {
        const active = { ...local, id: 71, type: 'reservation', status: 'taken' }
        mocks.search.mockImplementation(async body => body.type === 'reservation'
            ? { items: [active], totalCount: 301, totalPages: 3, page: 1, pageSize: 150 }
            : paged([local]))
        mountView(); await flushPromises(); await clickTab('Reservas')
        expect(mocks.search).toHaveBeenLastCalledWith(expect.objectContaining({
            type: 'reservation', activeReservationsOnly: true, page: 1, pageSize: 150,
        }))
        expect(wrapper.findComponent(ReservationsTable).props('reservations')).toEqual([active])
        expect(wrapper.text()).toContain('de 301 reservas')
        expect(wrapper.text()).toContain('Página 1 de 3')
        const options = wrapper.findComponent(BaseSelect).props('options') as Array<{ value: string }>
        expect(options.some(option => option.value === 'reservation')).toBe(false)
    })

    it('shows pickup verification, lets the cashier record a call and respects the reply', async () => {
        const pickup = { ...local, type: 'reservation', reservedFor: '2026-12-08T17:30:00Z',
            customerPhone: '3001234567', addressId: null, reservationVerification: null } as OrderListItem
        wrapper = shallowMount(ReservationsTable, { props: { reservations: [pickup], canVerify: true } })
        expect(wrapper.text()).toContain('Recogida en sede')
        expect(wrapper.text()).toContain('Por verificar')
        await wrapper.findAll('button').find(b => b.text().includes('Marcar verificada por llamada'))!.trigger('click')
        expect(wrapper.emitted('verify-by-phone')![0]).toEqual([pickup])
        await wrapper.setProps({ reservations: [{ ...pickup, reservationVerification: {
            status: 'verifiedWhatsApp', respondedAt: '2026-12-08T15:00:00Z', revision: 1,
        } }] })
        expect(wrapper.text()).toContain('Verificada por WhatsApp')
        expect(wrapper.text()).not.toContain('Marcar verificada por llamada')
    })

    it('filters verification before pagination and refreshes after a cashier records a call', async () => {
        const reservation = { ...local, id: 71, type: 'reservation', status: 'taken', managementVersion: 4,
            reservationVerification: { status: 'changesRequested', respondedAt: null, revision: 2 } }
        mocks.search.mockImplementation(async body => paged([body.type === 'reservation' ? reservation : local]))
        mocks.verifyReservationByPhone.mockResolvedValue(undefined)
        mountView(); await flushPromises(); await clickTab('Reservas')
        const filter = wrapper.findAll('label').find(label => label.text() === 'Por verificar')!
        await filter.get('input').setValue(true); await flushPromises()
        expect(mocks.search).toHaveBeenLastCalledWith(expect.objectContaining({
            type: 'reservation', pendingReservationVerification: true, page: 1,
        }))
        wrapper.getComponent(ReservationsTable).vm.$emit('verify-by-phone', reservation)
        await flushPromises()
        expect(mocks.verifyReservationByPhone).toHaveBeenCalledWith(71, 4, 2)
        expect(mocks.search).toHaveBeenLastCalledWith(expect.objectContaining({ pendingReservationVerification: true }))
    })

    it('retains explicit All and Delivered status searches without the active filter', async () => {
        mountView(); await flushPromises(); await clickTab('Reservas')
        const status = wrapper.findComponent(BaseSelect)
        status.vm.$emit('update:modelValue', '__all__'); await flushPromises()
        expect(mocks.search.mock.lastCall![0]).toMatchObject({ type: 'reservation', activeReservationsOnly: false })
        expect(mocks.search.mock.lastCall![0].status).toBeUndefined()
        status.vm.$emit('update:modelValue', 'delivered'); await flushPromises()
        expect(mocks.search.mock.lastCall![0]).toMatchObject({
            type: 'reservation', activeReservationsOnly: false, status: 'delivered', page: 1,
        })
    })

    it('confirms every reservation returned by the daily batch and continues after an individual send fails', async () => {
        mocks.getReservationConfirmations.mockResolvedValue({ data: { date: '2026-12-08', orderIds: [71, 72, 73] } })
        mocks.sendReservationConfirmation.mockRejectedValueOnce(new Error('Resultado por verificar'))
            .mockResolvedValueOnce({ data: { status: 'sent' } })
            .mockResolvedValueOnce({ data: { status: 'alreadySent' } })
        mountView(); await flushPromises(); await clickTab('Reservas')
        await clickTab('Confirmar reservas')
        expect(mocks.sendReservationConfirmation.mock.calls).toEqual([
            [71, '2026-12-08'], [72, '2026-12-08'], [73, '2026-12-08'],
        ])
        expect(wrapper.get('[role="status"]').text()).toContain('Enviadas: 1. Ya enviadas: 1. Por revisar: 1.')
        expect(wrapper.get('[role="status"]').text()).toContain('#71 · Resultado por verificar')
    })

    it('searches across all reservation pages on the server with debounce', async () => {
        const serverMatch = { ...local, id: 42, type: 'reservation', status: 'taken', guestName: 'OTHER' }
        mocks.search.mockImplementation(async body => body.type === 'reservation'
            ? { items: [serverMatch], totalCount: 1 } : paged([local]))
        mountView(); await flushPromises(); await clickTab('Reservas')
        const before = mocks.search.mock.calls.length
        vi.useFakeTimers()
        const search = wrapper.findComponent(BaseInput)
        search.vm.$emit('update:modelValue', 'cliente de otra página')
        search.vm.$emit('input')
        await vi.advanceTimersByTimeAsync(330)
        await flushPromises()
        expect(mocks.search.mock.calls.length).toBe(before + 1)
        expect(mocks.search.mock.lastCall![0]).toMatchObject({
            type: 'reservation', searchTerm: 'cliente de otra página', page: 1,
        })
        // No se vuelve a filtrar localmente una página que ya filtró PostgreSQL.
        expect(wrapper.findComponent(ReservationsTable).props('reservations')).toEqual([serverMatch])
    })

    it('ignores an obsolete reservation response after changing status', async () => {
        let resolveOld!: (value: any) => void
        const updated = { ...local, id: 99, type: 'reservation', status: 'delivered' }
        const older = { ...local, id: 88, type: 'reservation', status: 'taken' }
        mocks.search.mockImplementation(body => {
            if (body.type !== 'reservation') return Promise.resolve(paged([local]))
            return body.status === 'delivered' ? Promise.resolve(paged([updated]))
                : new Promise(resolve => { resolveOld = resolve })
        })
        mountView(); await flushPromises(); await clickTab('Reservas')
        wrapper.findComponent(BaseSelect).vm.$emit('update:modelValue', 'delivered')
        await flushPromises()
        expect(wrapper.findComponent(ReservationsTable).props('reservations')).toEqual([updated])
        resolveOld(paged([older])); await flushPromises()
        expect(wrapper.findComponent(ReservationsTable).props('reservations')).toEqual([updated])
    })

})

describe('Outlook credential warning', () => {
    it.each([
        [false, 'La credencial de Outlook vence pronto'],
        [true, 'La credencial de Outlook venció'],
    ])('shows the warning in Orders for a Superadmin (expired: %s)', async (expired, message) => {
        state.role = 'Superadmin'
        mocks.outlookStatus.mockResolvedValue({
            connected: true,
            credentialWarning: { expiresAtUtc: '2027-06-02T18:00:00Z', expired },
        })

        mountView()
        await flushPromises()

        expect(wrapper.get('[role="alert"]').text()).toContain(message)
    })

    it('does not query the credential warning for a cashier', async () => {
        mountView()
        await flushPromises()

        expect(mocks.outlookStatus).not.toHaveBeenCalled()
    })

    it('offers to connect the pilot mailbox to a Superadmin', async () => {
        state.role = 'Superadmin'
        mocks.outlookStatus.mockResolvedValue({ connected: false, credentialWarning: null })
        mountView()
        await flushPromises()

        expect(wrapper.findAll('button').some(button => button.text() === 'Conectar Outlook')).toBe(true)
    })
})


describe('receipt correction refresh', () => {
    it.each(['edit', 'remove'] as const)('refreshes linked payments and cash after %s', async action => {
        const deposit = { id: 91, orderId: local.id, amount: 10000, isEffective: true, cashAppliedToOrder: true }
        const before = { ...local, status: 'ready', reservedFor: local.createdAt, totalDeposited: 10000,
            paidInStoreCash: true, paidInStoreCashAmount: 10000, reservationDeposits: [deposit] }
        const after = { ...before, managementVersion: 2,
            totalDeposited: action === 'edit' ? 5000 : 0,
            paidInStoreCash: action === 'edit', paidInStoreCashAmount: action === 'edit' ? 5000 : null,
            reservationDeposits: action === 'edit' ? [{ ...deposit, amount: 5000 }] : [] }
        mocks.search.mockResolvedValueOnce(paged([before])).mockResolvedValue(paged([after]))
        mocks.receiptUpdate.mockResolvedValue({ ...deposit, amount: 5000 })
        mocks.receiptRemove.mockResolvedValue(undefined)
        mountView(); await flushPromises()
        wrapper.findComponent(OrdersTable).vm.$emit(`${action}-reservation-deposit`, before, deposit)
        await flushPromises()
        if (action === 'edit') {
            const input = wrapper.findAllComponents(BaseInput).find(input => input.attributes('placeholder') === 'Monto')!
            input.vm.$emit('update:modelValue', 5000)
            await flushPromises()
        }
        const label = action === 'edit' ? 'Guardar' : 'Eliminar'
        await wrapper.findAll('button').find(button => button.text() === label)!.trigger('click')
        await flushPromises()
        if (action === 'edit') expect(mocks.receiptUpdate).toHaveBeenCalledWith(91, 5000, before)
        else expect(mocks.receiptRemove).toHaveBeenCalledWith(91, before)
        expect(wrapper.findComponent(OrdersTable).props('orders')).toEqual([after])
        expect(mocks.search).toHaveBeenCalledTimes(2)
    })
})


it('limits receipt edits by all existing cash, bank and app coverage without double counting', async () => {
    const deposit = { id: 91, orderId: local.id, amount: 10000, isEffective: false, appId: 301 }
    const mixed = { ...local, total: 50000, reservedFor: local.createdAt, totalDeposited: 10000,
        paidInStoreCash: true, paidInStoreCashAmount: 5000,
        reservationDeposits: [deposit], bankPayments: [{ id: 92, amount: 15000 }],
        appPayments: [{ id: 93, amount: 10000, sourceReservationDepositId: 91 }] }
    mocks.search.mockResolvedValue(paged([mixed]))
    mountView(); await flushPromises()
    wrapper.findComponent(OrdersTable).vm.$emit('edit-reservation-deposit', mixed, deposit)
    await flushPromises()
    const input = wrapper.findAllComponents(BaseInput).find(input => input.attributes('placeholder') === 'Monto')!
    expect(input.props('max')).toBe(30000)
    input.vm.$emit('update:modelValue', 30001)
    await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === 'Guardar')!.trigger('click')
    await flushPromises()
    expect(mocks.receiptUpdate).not.toHaveBeenCalled()
    expect(mocks.toast).toHaveBeenCalled()
})

it('uses the selected Colombian day for pending transfers and bulk unverification', async () => {
    const payment = { bankId: 101, amount: 5000, isVerified: false }
    const previousDay = { ...payment, id: 1, createdAt: '2026-10-12T04:59:59Z' }
    const selectedDay = { ...payment, id: 2, createdAt: '2026-10-13T04:59:59Z' }
    const nextDay = { ...payment, id: 3, createdAt: '2026-10-13T05:00:00Z' }
    const promotedLater = { ...nextDay, id: 4, sourceReservationDepositId: 100 }
    const promotedFromYesterday = { ...selectedDay, id: 5, sourceReservationDepositId: 101 }
    mocks.search.mockResolvedValue(paged([{ ...local, type: 'reservation',
        bankPayments: [previousDay, selectedDay, nextDay, promotedLater, promotedFromYesterday],
        reservationDeposits: [
            { id: 100, receivedAt: '2026-10-13T04:59:59Z' },
            { id: 101, receivedAt: '2026-10-12T04:59:59Z' },
        ],
    }]))
    mocks.listBankPayments.mockResolvedValue({ totalCount: 2 })
    mocks.unverifyByDate.mockResolvedValue({ count: 2 })
    mocks.reconciliationBanks.mockResolvedValue([101])
    mountView(); await flushPromises()

    const click = async (label: string) => {
        await wrapper.findAll('button').find(button => button.text() === label)!.trigger('click')
        await flushPromises()
    }
    await click('Verificar transferencias')
    wrapper.findAllComponents(BaseSelect).find(select => select.props('label') === 'Banco')!
        .vm.$emit('update:modelValue', 101)
    wrapper.findAllComponents(BaseInput).find(input => input.props('type') === 'date')!
        .vm.$emit('update:modelValue', '2026-10-12')
    await flushPromises()
    await click('Revisar manualmente')

    const dates = { fromDate: '2026-10-12', toDate: '2026-10-12', bankId: 101 }
    expect(mocks.search).toHaveBeenLastCalledWith(
        expect.objectContaining({ ...dates, transferVerificationMode: true }), expect.any(AbortSignal),
    )
    expect(wrapper.findComponent(OrdersTable).props('orders')[0].bankPayments).toEqual([selectedDay, promotedLater])

    await click('Verificar transferencias')
    await click('Desverificar las verificadas')
    expect(mocks.listBankPayments).toHaveBeenCalledWith({ ...dates, verified: true, page: 1, pageSize: 1 })
    expect(wrapper.text()).toContain('12/10/2026')
    expect(mocks.unverifyByDate).not.toHaveBeenCalled()
    mocks.getReconciliationRun.mockClear()
    await click('Confirmar')
    expect(mocks.unverifyByDate).toHaveBeenCalledWith(101, '2026-10-12')
    expect(mocks.getReconciliationRun).toHaveBeenCalledWith(101, '2026-10-12', expect.any(AbortSignal))
})

it('programs pending transfers by Colombian date and displays the persisted run summary', async () => {
    mocks.reconciliationBanks.mockResolvedValue([101])
    const run = { bankId: 101, date: '2026-10-12', scanned: true, ready: 2, pending: 1, review: 3,
        reading: 0, verified: 1, paymentIds: { ready: [1, 2], pending: [3], review: [4, 5, 6], verified: [7] } }
    mocks.requestReconciliationRun.mockResolvedValue(run)
    mocks.getReconciliationRun.mockResolvedValue(run)
    mountView()
    await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === 'Verificar transferencias')!.trigger('click')
    wrapper.findAllComponents(BaseSelect).find(select => select.props('label') === 'Banco')!
        .vm.$emit('update:modelValue', 101)
    wrapper.findAllComponents(BaseInput).find(input => input.props('type') === 'date')!
        .vm.$emit('update:modelValue', run.date)
    await flushPromises()
    await wrapper.findAll('button').find(button => button.text() === 'Procesar pendientes')!.trigger('click')
    await flushPromises()
    expect(mocks.requestReconciliationRun).toHaveBeenCalledWith(101, run.date)
    expect(wrapper.text()).not.toContain('listos para confirmar')
    expect(wrapper.text()).not.toContain('en revisión')
    await wrapper.findAll('button').find(button => button.text() === '6 pendientes')!.trigger('click')
    await flushPromises()
    expect(mocks.search).toHaveBeenLastCalledWith(
        expect.objectContaining({ transferPaymentIds: [1, 2, 3, 4, 5, 6], page: 1 }), expect.any(AbortSignal),
    )
    await wrapper.findAll('button').find(button => button.text() === '1 verificados')!.trigger('click')
    await flushPromises()
    expect(mocks.search).toHaveBeenLastCalledWith(
        expect.objectContaining({ transferPaymentIds: [7], page: 1 }), expect.any(AbortSignal),
    )
})

it('blocks the batch modal until the server and the orders refresh have finished', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const date = '2026-10-12'
    const run = { bankId: 101, date, scanned: false, confirming: true, completedStages: 1, ready: 0,
        pending: 2, review: 0, reading: 0, verified: 0,
        paymentIds: { ready: [], pending: [8, 9], review: [], verified: [] } }
    mocks.reconciliationBanks.mockResolvedValue([101])
    let acceptRun!: (value: typeof run) => void
    mocks.requestReconciliationRun.mockReturnValue(new Promise(resolve => { acceptRun = resolve }))
    mocks.getReconciliationRun.mockResolvedValue(run)
    mountView()
    await flushPromises()
    await clickTab('Verificar transferencias')
    wrapper.findAllComponents(BaseSelect).find(select => select.props('label') === 'Banco')!
        .vm.$emit('update:modelValue', 101)
    wrapper.findAllComponents(BaseInput).find(input => input.props('type') === 'date')!
        .vm.$emit('update:modelValue', date)
    await flushPromises()
    await clickTab('Procesar pendientes')
    const progress = wrapper.findComponent(BankReconciliationProgressDialog)
    expect(progress.props('completedStages')).toBe(0)
    progress.vm.$emit('close')
    await flushPromises()
    expect(progress.exists()).toBe(true)

    acceptRun(run)
    await flushPromises()
    expect(progress.props('completedStages')).toBe(1)
    mocks.getReconciliationRun.mockResolvedValue({ ...run, scanned: true, completedStages: 2, reading: 1 })
    await vi.advanceTimersByTimeAsync(1500)
    expect(progress.props('completedStages')).toBe(2)
    expect(progress.props('reading')).toBe(1)

    let completeSearch!: (value: ReturnType<typeof paged>) => void
    mocks.search.mockImplementationOnce(() => new Promise(resolve => { completeSearch = resolve }))
    mocks.getReconciliationRun.mockResolvedValue({ ...run, scanned: true, confirming: false, completedStages: 6,
        verified: 1, pending: 1, paymentIds: { ...run.paymentIds, pending: [9], verified: [8] } })
    await vi.advanceTimersByTimeAsync(1500)
    expect(progress.props('completedStages')).toBe(6)
    progress.vm.$emit('close')
    await flushPromises()
    expect(progress.exists()).toBe(true)
    completeSearch(paged([local]))
    await flushPromises()
    expect(progress.props('completedStages')).toBe(7)
    expect(progress.props('result')).toEqual({ verified: 1, pending: 1 })
    progress.vm.$emit('close')
    await flushPromises()
    expect(wrapper.findComponent(BankReconciliationProgressDialog).exists()).toBe(false)
})

it('keeps the progress dialog open on Escape until the result is available', async () => {
    wrapper = mount(BankReconciliationProgressDialog, {
        attachTo: document.body,
        global: { stubs: { teleport: true } },
        props: { bankName: 'Banco Origen', date: '2026-10-12', completedStages: 3, reading: 0,
            waitingForOutlook: false, statusUnavailable: false, refreshFailed: false, result: null },
    })
    await flushPromises()
    const dialog = wrapper.get('[role="dialog"]')
    expect(document.body.style.overflow).toBe('hidden')
    expect(dialog.element.contains(document.activeElement)).toBe(true)
    expect(wrapper.findAll('.reconciliation-check')).toHaveLength(3)
    expect(dialog.get('[aria-current="step"]').text()).toContain('Cotejando coincidencias individuales')
    const escape = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
    document.dispatchEvent(escape)
    expect(escape.defaultPrevented).toBe(true)
    expect(wrapper.emitted('close')).toBeUndefined()

    await wrapper.setProps({ completedStages: 7, result: { verified: 17, pending: 3 } })
    await flushPromises()
    expect(wrapper.findAll('li .reconciliation-check')).toHaveLength(7)
    await clickTab('Ver resultados')
    expect(wrapper.emitted('close')).toHaveLength(1)
})

it('refreshes the pending filter once in the background after assignment and the realtime notification', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const date = '2026-10-12'
    const orderWithPending = { ...local, bankPayments: [
        { id: 8, bankId: 101, amount: 10000, isVerified: false, createdAt: `${date}T15:00:00Z` },
        { id: 9, bankId: 101, amount: 20000, isVerified: false, createdAt: `${date}T15:00:00Z` },
    ] }
    const run = { bankId: 101, date, scanned: true, ready: 0, pending: 2, review: 0, reading: 0,
        verified: 0, paymentIds: { ready: [], pending: [8, 9], review: [], verified: [] } }
    mocks.search.mockResolvedValue(paged([orderWithPending]))
    mocks.reconciliationBanks.mockResolvedValue([101])
    mocks.getReconciliationRun.mockResolvedValue(run)
    mountView()
    await flushPromises()
    await clickTab('Verificar transferencias')
    wrapper.findAllComponents(BaseSelect).find(select => select.props('label') === 'Banco')!
        .vm.$emit('update:modelValue', 101)
    wrapper.findAllComponents(BaseInput).find(input => input.props('type') === 'date')!
        .vm.$emit('update:modelValue', date)
    await flushPromises()
    await clickTab('Revisar manualmente')
    await clickTab('2 pendientes')
    const table = wrapper.findComponent(OrdersTable)
    expect(table.props('orders')[0].bankPayments.map(payment => payment.id)).toEqual([8, 9])

    mocks.search.mockClear()
    mocks.getReconciliationRun.mockClear()
    mocks.getReconciliationRun.mockResolvedValue({ ...run, pending: 1, verified: 1,
        paymentIds: { ...run.paymentIds, pending: [9], verified: [8] } })
    let completeSearch!: (result: ReturnType<typeof paged>) => void
    mocks.search.mockImplementationOnce(() => new Promise(resolve => { completeSearch = resolve }))
    mocks.changes.reconciled?.(local.id)
    table.vm.$emit('bank-reconciliation-confirmed', 8)
    await flushPromises()
    expect(table.props('orders')[0].bankPayments.map(payment => payment.id)).toEqual([9])
    await vi.advanceTimersByTimeAsync(400)

    expect(mocks.getReconciliationRun).toHaveBeenCalledOnce()
    expect(mocks.search).toHaveBeenCalledOnce()
    expect(mocks.search).toHaveBeenLastCalledWith(
        expect.objectContaining({ transferPaymentIds: [9] }), expect.any(AbortSignal),
    )
    expect(table.props('loading')).toBe(false)
    completeSearch(paged([{ ...orderWithPending, bankPayments: [orderWithPending.bankPayments[1]] }]))
    await flushPromises()
    expect(wrapper.text()).toContain('1 verificados')
    expect(wrapper.text()).toContain('1 pendientes')
})

it('loads only on hover and assigns a free payment of the same amount in one click', async () => {
    const payment = { id: 8, orderId: 10, bankId: 101, amount: 10000, isVerified: false } as import('@/types/order').OrderBankPaymentDetail
    const candidate = { id: 1, amount: 10000, available: true, date: '2026-10-12', time: '13:57' }
    mocks.getReconciliation.mockResolvedValue({ isVerified: false, candidates: [
        candidate, { ...candidate, id: 2, available: false }, { ...candidate, id: 3, amount: 12000 },
    ] })
    mocks.confirmReconciliation.mockResolvedValue(undefined)
    wrapper = mount(BankPaymentMatches, {
        props: { payment, refreshVersion: 0 }, global: { stubs: { teleport: true } },
    })
    expect(mocks.getReconciliation).not.toHaveBeenCalled()
    const trigger = wrapper.get('[aria-label="Buscar abonos del pedido #10"]')
    await trigger.trigger('click', { detail: 1 })
    expect(trigger.attributes('aria-expanded')).toBe('false')
    await trigger.trigger('pointerenter', { pointerType: 'mouse' })
    await flushPromises()
    expect(mocks.getReconciliation).toHaveBeenCalledWith(8, expect.any(AbortSignal))
    const actions = wrapper.findAll('button').filter(button => button.text().includes('Asignar y verificar'))
    expect(actions).toHaveLength(1)
    await actions[0]!.trigger('click')
    await flushPromises()
    expect(mocks.confirmReconciliation).toHaveBeenCalledWith(8, 1)
    expect(wrapper.emitted('confirmed')).toHaveLength(1)
    expect(trigger.attributes('aria-expanded')).toBe('false')
})

it('opens the list of unassigned deposits on hover within the selected bank and operation date', async () => {
    mocks.getUnassignedAlerts.mockResolvedValue({ page: 1, totalPages: 1, totalCount: 1,
        items: [{ id: 1, amount: 48000, time: '13:57', format: 'direct' }] })
    wrapper = mount(UnassignedBankAlerts, {
        props: { bankId: 101, bankName: 'Banco Origen', date: '2026-10-12', refreshVersion: 0 },
        global: { stubs: { teleport: true } },
    })
    expect(mocks.getUnassignedAlerts).not.toHaveBeenCalled()
    await wrapper.get('[aria-label="Transferencias sin asignar"]').trigger('pointerenter', { pointerType: 'mouse' })
    await flushPromises()
    expect(mocks.getUnassignedAlerts).toHaveBeenCalledWith(101, '2026-10-12', 1, expect.any(AbortSignal))
    expect(wrapper.get('time').text()).toBe('13:57')
    await wrapper.get('button[aria-pressed]').trigger('click')
    expect(wrapper.emitted('select')).toEqual([[{ id: 1, amount: 48000, time: '13:57', format: 'direct' }]])
    expect(wrapper.get('[aria-label="Transferencias sin asignar"]').attributes('aria-expanded')).toBe('false')
})

it('filters the verification workspace by exact amount and includes orders without a registered transfer', async () => {
    const date = '2026-10-12'
    const alert = { id: 7, amount: 30000, time: '13:57', format: 'direct' }
    mocks.reconciliationBanks.mockResolvedValue([101])
    mocks.search.mockImplementation(async body => paged(body.transferMatchAmount === alert.amount ? [local] : []))
    mountView()
    await flushPromises()
    await clickTab('Verificar transferencias')
    wrapper.findAllComponents(BaseSelect).find(select => select.props('label') === 'Banco')!
        .vm.$emit('update:modelValue', 101)
    wrapper.findAllComponents(BaseInput).find(input => input.props('type') === 'date')!
        .vm.$emit('update:modelValue', date)
    await flushPromises()
    await clickTab('Revisar manualmente')

    wrapper.getComponent(UnassignedBankAlerts).vm.$emit('select', alert)
    await flushPromises()
    expect(mocks.search).toHaveBeenLastCalledWith(expect.objectContaining({
        transferMatchAmount: 30000, transferVerificationMode: true, bankId: 101, fromDate: date, toDate: date,
    }), expect.any(AbortSignal))
    expect(wrapper.getComponent(OrdersTable).props('orders')).toEqual([local])
    expect(wrapper.text()).toContain('Salir de verificación')
    await wrapper.get('button[aria-label^="Quitar filtro de"]').trigger('click')
    await flushPromises()
    expect(mocks.search.mock.lastCall?.[0]).not.toHaveProperty('transferMatchAmount')
})
