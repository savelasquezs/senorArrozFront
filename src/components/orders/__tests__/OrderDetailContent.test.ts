import { flushPromises, shallowMount } from '@vue/test-utils'
import { reactive } from 'vue'
import { routerKey } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Order, OrderDetailView } from '@/types/order'
import OrderDetailContent from '../OrderDetailContent.vue'
import { useOrderManagementUpdates } from '@/composables/useOrderManagementUpdates'
import { orderApi } from '@/services/MainAPI/orderApi'
import { branchApi } from '@/services/MainAPI/branchApi'

const deps = vi.hoisted(() => ({ store: {} as Record<string, any>, update: vi.fn(), options: vi.fn(), push: vi.fn(), catalog: [] as any[], role: 'Admin' }))
vi.mock('@/store/ordersData', () => ({ useOrdersDataStore: () => deps.store }))
vi.mock('@/store/auth', () => ({ useAuthStore: () => ({ get userRole() { return deps.role }, get isAdmin() { return deps.role === 'Admin' }, get isCashier() { return deps.role === 'Cashier' }, branchId: 1 }) }))
vi.mock('@/store/products', () => ({ useProductsStore: () => ({ currentProducts: [], get catalogProducts() { return deps.catalog }, ensureCatalogLoaded: vi.fn().mockResolvedValue(undefined) }) }))
vi.mock('@/store/branchContext', () => ({ useBranchContextStore: () => ({ selectedBranchId: 1 }) }))
vi.mock('@/services/MainAPI/orderManagementApi', () => ({ orderManagementApi: { options: deps.options } }))
vi.mock('@/composables/useOrderManagementUpdates', () => ({ useOrderManagementUpdates: vi.fn() }))
vi.mock('@/composables/useToast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))

function fixture(overrides = {}): OrderDetailView {
    return {
        id: 81, branchId: 1, branchName: 'Santander', type: 'reservation', typeDisplayName: 'Reserva',
        status: 'taken', statusTimes: {}, takenByName: 'Caja', guestName: 'Cliente de prueba',
        customerId: null, addressId: 12, addressDescription: 'Dirección de prueba',
        createdAt: '2026-10-22T15:00:00Z', updatedAt: '2026-10-22T15:00:00Z',
        reservedFor: '2026-10-24T19:00:00Z', prepareAt: '2026-10-24T18:00:00Z', managementVersion: 1,
        deliveryFee: 20000, total: 105400, subtotal: 85400, discountTotal: 0,
        bankPayments: [], appPayments: [], reservationDeposits: [{ id: 11, amount: 10000 }],
        orderDetails: [{ id: 1, productId: 1, productName: 'Arroz familiar', quantity: 1, unitPrice: 85400, discount: 0, subtotal: 85400 }],
        ...overrides,
    } as unknown as OrderDetailView
}

function mountDetail(flatOrder: OrderDetailView = deps.store.current) {
    return shallowMount(OrderDetailContent, {
        props: { flatOrder },
        global: {
            provide: { [routerKey as symbol]: { push: deps.push } },
            stubs: { OrderNoteDialog: false, OrderDetailProductsList: false, OrderDeliveryFeeEditor: false,
                TransferOrderBranchDialog: false, OrderProgressBar: false, BaseButton: false, BaseInput: false, BaseDialog: false, teleport: true },
        },
    })
}

describe('OrderDetailContent presentation and reservation delivery fee', () => {
    beforeEach(() => {
        deps.role = 'Admin'
        deps.catalog = []
        deps.options.mockResolvedValue({ banks: [], apps: [], deliverymen: [], maxFreeDeliveryDiscount: 0 })
        deps.update.mockReset().mockImplementation(async (_id, payload) => {
            deps.store.current = { ...deps.store.current, ...payload, total: payload.deliveryFee === undefined ? deps.store.current.total : 85400 + payload.deliveryFee }
            return deps.store.current
        })
        deps.store = reactive({
            current: fixture(), update: deps.update,
            setCurrent: (latest: OrderDetailView) => { deps.store.current = latest },
            updateCurrent: (patch: Partial<OrderDetailView>) => { Object.assign(deps.store.current, patch) },
        })
        vi.spyOn(orderApi, 'fetchDetail').mockResolvedValue(fixture())
    })
    afterEach(() => vi.restoreAllMocks())

    it('lets a cashier transfer an active order using the tenant branch options', async () => {
        deps.role = 'Cashier'
        const branches = vi.spyOn(branchApi, 'getBranchOptions').mockResolvedValue({
            isSuccess: true, message: '', errors: [], data: [{ id: 1, name: 'Santander' }, { id: 2, name: 'Castilla' }],
        })
        const transfer = vi.spyOn(orderApi, 'transferBranch').mockResolvedValue(fixture({ branchId: 2 }) as unknown as Order)
        const wrapper = mountDetail()
        await wrapper.findAll('button').find(button => button.text() === 'Cambiar sucursal')!.trigger('click')
        await flushPromises()
        expect(branches).toHaveBeenCalledOnce()
        await wrapper.get('#transfer-target-branch').setValue('2')
        const confirm = wrapper.findAll('button').find(button => button.text() === 'Confirmar traslado')!
        expect(confirm.attributes('disabled')).toBeUndefined()
        await confirm.trigger('click')
        await flushPromises()
        expect(transfer).toHaveBeenCalledWith(81, 2, expect.objectContaining({ managementVersion: 1 }), [])
        expect(deps.push).toHaveBeenCalledWith({ name: 'OrdersList' })
        wrapper.unmount()
    })

    it('enables earlier steps for a cashier until delivery', async () => {
        deps.role = 'Cashier'
        deps.store.current = fixture({ status: 'on_the_way', deliveryManId: 44, deliveryRouteId: 7,
            allowedStatusTransitions: ['taken', 'in_preparation', 'ready', 'delivered'] })
        const statusApi = vi.spyOn(orderApi, 'updateStatus').mockResolvedValue(
            fixture({ status: 'in_preparation', deliveryManId: null, deliveryRouteId: null,
                allowedStatusTransitions: ['taken', 'ready'] }) as unknown as Order)
        const wrapper = mountDetail()
        const statusButtons = () => wrapper.findAll('[aria-label="Estados del pedido"] button')
        await statusButtons().find(button => button.text().includes('En preparación'))!.trigger('click')
        await flushPromises()
        expect(statusApi).toHaveBeenCalledWith(81, 'in_preparation', undefined, expect.objectContaining({ managementVersion: 1 }))
        expect(deps.store.current).toMatchObject({ status: 'in_preparation', deliveryManId: null, deliveryRouteId: null })
        expect(statusButtons().filter(button => !button.element.hasAttribute('disabled')).map(button => button.text()))
            .toEqual([expect.stringContaining('Tomado'), expect.stringContaining('Listo')])
        deps.store.current = fixture({ status: 'delivered', allowedStatusTransitions: [] })
        await flushPromises()
        expect(statusButtons().every(button => button.element.hasAttribute('disabled'))).toBe(true)
        expect(wrapper.findAll('button').some(button => button.text() === 'Cambiar sucursal')).toBe(false)
        wrapper.unmount()
    })

    it('only renders the order requested by the container', async () => {
        const requested = fixture()
        deps.store.current = fixture({ id: 82 })
        const wrapper = mountDetail(requested)
        await flushPromises()
        expect(wrapper.find('[aria-label="Resumen del pedido"]').exists()).toBe(false)
        deps.store.current = requested
        await flushPromises()
        expect(wrapper.get('h1').text()).toBe('#81')
        deps.store.current = fixture({ id: 82 })
        await flushPromises()
        expect(wrapper.find('[aria-label="Resumen del pedido"]').exists()).toBe(false)
        wrapper.unmount()
    })

    it.each(['Admin', 'Cashier'])('%s adds a gift from the shared catalog to an order that has never received one', async role => {
        deps.role = role
        deps.catalog = [{ id: 90, name: 'Papas', price: 2000, active: true, categoryName: 'Regalos', branchId: 2 }]
        const wrapper = mountDetail()
        await flushPromises()
        if (role === 'Cashier') {
            const choices = wrapper.get('select[aria-label="Tipo de beneficio"]').text()
            expect(choices).not.toContain('Descuento porcentual')
            expect(wrapper.find('option[value="FreeDelivery"]').exists()).toBe(false)
        }
        await wrapper.get('select[aria-label="Tipo de beneficio"]').setValue('GiftProduct')
        await wrapper.get('input[placeholder="Motivo obligatorio del beneficio"]').setValue('Cortesia')
        const select = wrapper.findAll('select').find(select => select.find('option[value="90"]').exists())!
        await select.setValue('90')
        await wrapper.findAll('button').find(button => button.text() === 'Regalar producto')!.trigger('click')
        await flushPromises()
        expect(deps.update).toHaveBeenCalledWith(81, expect.objectContaining({
            appliedBenefitType: 'Manual', appliedBenefitRewardType: 'GiftProduct',
            manualBenefitGiftProductId: 90, manualBenefitReason: 'Cortesia',
            orderDetails: expect.arrayContaining([expect.objectContaining({ productId: 90, quantity: 1, unitPrice: 0 })]),
        }))
        expect(deps.store.current.total).toBe(105400)
        wrapper.unmount()
    })

    it('rejects a second free line for a gift already present in the order', async () => {
        deps.catalog = [{ id: 90, name: 'Papas', price: 2000, active: true, categoryName: 'Regalos', branchId: 2 }]
        deps.store.current.orderDetails.push({ id: 2, productId: 90, productName: 'Papas', quantity: 1, unitPrice: 0, discount: 0, subtotal: 0 })
        const wrapper = mountDetail()
        await flushPromises()
        await wrapper.get('select[aria-label="Tipo de beneficio"]').setValue('GiftProduct')
        await wrapper.get('input[placeholder="Motivo obligatorio del beneficio"]').setValue('Cortesia')
        await wrapper.findAll('select').find(select => select.find('option[value="90"]').exists())!.setValue('90')
        await wrapper.findAll('button').find(button => button.text() === 'Regalar producto')!.trigger('click')
        await flushPromises()
        expect(wrapper.text()).toContain('Este producto ya figura gratis')
        expect(deps.update).not.toHaveBeenCalled()
        wrapper.unmount()
    })

    it('preserves an open notes draft when returning to an unchanged order', async () => {
        deps.store.current = fixture({ notes: 'Nota original' })
        const wrapper = mountDetail()
        await flushPromises()
        await wrapper.get('[aria-label="Editar notas del pedido"]').trigger('click')
        await wrapper.get('textarea').setValue('Borrador sin guardar')
        vi.mocked(useOrderManagementUpdates).mock.lastCall![1]()
        await flushPromises()
        expect(wrapper.find('[role="status"]').exists()).toBe(false)
        expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('Borrador sin guardar')
        expect(deps.store.current.notes).toBe('Nota original')
        wrapper.unmount()
    })

    it.each(['Admin', 'Cashier'])('refreshes a clean %s order in place after SignalR or an order conflict', async role => {
        deps.role = role
        const wrapper = mountDetail()
        await flushPromises()
        const notes = () => wrapper.get('section[aria-label="Información del pedido"]').text()
        const [changed, , conflict] = vi.mocked(useOrderManagementUpdates).mock.lastCall!
        vi.mocked(orderApi.fetchDetail).mockResolvedValue(fixture({ managementVersion: 2, notes: 'Nota actualizada' }))
        changed({ orderId: 81, branchId: 1, managementVersion: 2 })
        await flushPromises()
        expect(notes()).toContain('Nota actualizada')
        expect(wrapper.find('[role="status"]').exists()).toBe(false)
        vi.mocked(orderApi.fetchDetail).mockResolvedValue(fixture({ managementVersion: 3, notes: 'Nota posterior' }))
        conflict(81)
        await flushPromises()
        expect(notes()).toContain('Nota posterior')
        expect(wrapper.find('[role="status"]').exists()).toBe(false)
        expect(orderApi.fetchDetail).toHaveBeenCalledTimes(2)
        wrapper.unmount()
    })

    it('preserves the draft for a confirmed external change until explicit discard and refresh', async () => {
        deps.store.current = fixture({ notes: 'Nota original' })
        deps.store.fetchById = vi.fn(async () => {
            deps.store.current = fixture({ notes: 'Nota remota', managementVersion: 2 })
        })
        const wrapper = mountDetail()
        await flushPromises()
        await wrapper.get('[aria-label="Editar notas del pedido"]').trigger('click')
        await wrapper.get('textarea').setValue('Borrador sin guardar')
        const changed = vi.mocked(useOrderManagementUpdates).mock.lastCall![0]
        changed({ orderId: 82, branchId: 1, managementVersion: 2 })
        await flushPromises()
        expect(wrapper.find('[role="status"]').exists()).toBe(false)
        changed({ orderId: 81, branchId: 1, managementVersion: 2 })
        await flushPromises()
        expect(wrapper.get('[role="status"]').text()).toContain('Este pedido cambió')
        expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('Borrador sin guardar')
        expect(wrapper.findAll('button').find(button => button.text() === 'Guardar notas')!.attributes('disabled')).toBeDefined()
        expect(deps.store.fetchById).not.toHaveBeenCalled()
        await wrapper.findAll('button').find(button => button.text() === 'Descartar cambios y actualizar')!.trigger('click')
        await flushPromises()
        expect(wrapper.find('[role="status"]').exists()).toBe(false)
        expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
        await wrapper.get('[aria-label="Editar notas del pedido"]').trigger('click')
        expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('Nota remota')
        wrapper.unmount()
    })

    it('automatically applies an update after closing the protected notes draft', async () => {
        const wrapper = mountDetail()
        await flushPromises()
        await wrapper.get('[aria-label="Editar notas del pedido"]').trigger('click')
        await wrapper.get('textarea').setValue('Nota local')
        vi.mocked(orderApi.fetchDetail).mockResolvedValue(fixture({ notes: 'Nota de otra caja', managementVersion: 2 }))
        vi.mocked(useOrderManagementUpdates).mock.lastCall![0]({ orderId: 81, branchId: 1, managementVersion: 2 })
        await flushPromises()
        expect(orderApi.fetchDetail).not.toHaveBeenCalled()
        await wrapper.get('[role="dialog"]').findAll('button').find(button => button.text() === 'Cancelar')!.trigger('click')
        await flushPromises()
        expect(wrapper.get('section[aria-label="Información del pedido"]').text()).toContain('Nota de otra caja')
        expect(wrapper.find('[role="status"]').exists()).toBe(false)
        expect(deps.update).not.toHaveBeenCalled()
        wrapper.unmount()
    })

    it('keeps product quantities in progress while confirming an external change', async () => {
        const wrapper = mountDetail()
        await flushPromises()
        const panel = wrapper.get('section[aria-label="Productos del pedido"]')
        await panel.findAll('button').find(button => button.text() === 'Editar Productos')!.trigger('click')
        await panel.get('input[type="number"]').setValue(3)
        vi.mocked(orderApi.fetchDetail).mockResolvedValue(fixture({ managementVersion: 2 }))
        vi.mocked(useOrderManagementUpdates).mock.lastCall![1]()
        await flushPromises()
        expect(wrapper.get('[role="status"]').text()).toContain('Este pedido cambió')
        expect((panel.get('input[type="number"]').element as HTMLInputElement).value).toBe('3')
        expect(deps.update).not.toHaveBeenCalled()
        wrapper.unmount()
    })

    it('shows reservation information, products and payments together with section links', async () => {
        const wrapper = mountDetail()
        await flushPromises()
        expect(wrapper.find('[role="tablist"]').exists()).toBe(false)
        expect(wrapper.findComponent({ name: 'OrderDetailProductsList' }).exists()).toBe(true)
        for (const name of ['Información del pedido', 'Productos del pedido', 'Pagos del pedido']) {
            expect(wrapper.get(`section[aria-label="${name}"]`).isVisible()).toBe(true)
        }
        const links = wrapper.findAll('nav[aria-label="Secciones del pedido"] a')
        expect(links.map(link => link.text())).toEqual(['Información', 'Productos', 'Pagos'])
        for (const link of links) expect(wrapper.find(`[id="${link.attributes('href')!.slice(1)}"]`).exists()).toBe(true)
        expect(wrapper.get('section[aria-label="Programación y atención"]').text()).toContain('2026')
        expect(wrapper.get('section[aria-label="Pagos del pedido"] details').attributes('open')).toBeUndefined()
        expect(deps.update).not.toHaveBeenCalled()
        wrapper.unmount()
    })

    it.each([12, null])('shows the assigned courier on a taken reservation with address %s', async addressId => {
        deps.role = 'Cashier'
        deps.store.current = fixture({ addressId, deliveryManId: 4, deliveryManName: 'Domiciliario de prueba' })
        const wrapper = mountDetail()
        await flushPromises()

        const info = wrapper.get('section[aria-label="Información del pedido"]')
        expect(info.text()).toContain('Domiciliario de prueba')
        expect(deps.update).not.toHaveBeenCalled()
        wrapper.unmount()
    })

    it('shows whether a delivery reservation has a courier and hides the field for pickup without one', async () => {
        deps.store.current = fixture({ deliveryManId: null, deliveryManName: null })
        const wrapper = mountDetail()
        const info = () => wrapper.get('section[aria-label="Información del pedido"]')
        expect(info().text()).toContain('Sin asignar')

        deps.store.current = fixture({ addressId: null, deliveryManId: null, deliveryManName: null })
        await flushPromises()
        expect(info().text()).not.toContain('Domiciliario')
        wrapper.unmount()
    })

    it('saves only deliveryFee from Products and preserves the reservation, schedule and deposits', async () => {
        const wrapper = mountDetail()
        await flushPromises()
        const panel = wrapper.get('section[aria-label="Productos del pedido"]')
        await panel.get('[aria-label="Editar tarifa de domicilio"]').trigger('click')
        await panel.get('input').setValue(3500)
        await wrapper.get('nav a[href$="-payments"]').trigger('click')
        await wrapper.get('nav a[href$="-products"]').trigger('click')
        expect((panel.get('input').element as HTMLInputElement).value).toBe('3500')
        await panel.get('input').trigger('keydown', { key: 'Enter' })
        await flushPromises()
        expect(deps.update).toHaveBeenCalledExactlyOnceWith(81, { deliveryFee: 3500 })
        expect(deps.store.current.type).toBe('reservation')
        expect(deps.store.current.reservedFor).toBe('2026-10-24T19:00:00Z')
        expect(deps.store.current.prepareAt).toBe('2026-10-24T18:00:00Z')
        expect(deps.store.current.reservationDeposits).toEqual([{ id: 11, amount: 10000 }])
        expect(wrapper.text()).toContain('88.900')
        wrapper.unmount()
    })

    it('does not offer a fee editor for a reservation without delivery', async () => {
        deps.store.current = fixture({ addressId: null, deliveryFee: null })
        const wrapper = mountDetail()
        await flushPromises()
        expect(wrapper.find('[aria-label="Editar tarifa de domicilio"]').exists()).toBe(false)
        wrapper.unmount()
    })

    it('preserves product edits while navigating sections and disables the single fee editor', async () => {
        const wrapper = mountDetail()
        await flushPromises()
        const panel = wrapper.get('section[aria-label="Productos del pedido"]')
        await panel.findAll('button').find(b => b.text() === 'Editar Productos')!.trigger('click')
        await panel.get('input[type="number"]').setValue(2)
        await wrapper.get('nav a[href$="-info"]').trigger('click')
        expect(wrapper.findAll('[aria-label="Editar tarifa de domicilio"]')).toHaveLength(1)
        expect(panel.get('[aria-label="Editar tarifa de domicilio"]').attributes('disabled')).toBeDefined()
        await wrapper.get('nav a[href$="-products"]').trigger('click')
        expect((panel.get('input[type="number"]').element as HTMLInputElement).value).toBe('2')
        expect(deps.update).not.toHaveBeenCalled()
        wrapper.unmount()
    })

    it('edits long notes in a modal and discards cancelled edits without saving on blur', async () => {
        deps.store.current = fixture({ notes: 'Nota original' })
        const wrapper = mountDetail()
        await flushPromises()
        await wrapper.get('[aria-label="Editar notas del pedido"]').trigger('click')
        const input = wrapper.get('textarea')
        await input.setValue('Indicaciones largas\n' + 'Separar y rotular los productos. '.repeat(25))
        await input.trigger('blur')
        expect(deps.update).not.toHaveBeenCalled()
        await wrapper.findAll('button').find(button => button.text() === 'Cancelar')!.trigger('click')
        expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
        await wrapper.get('[aria-label="Editar notas del pedido"]').trigger('click')
        expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('Nota original')
        wrapper.unmount()
    })

    it.each(['Nota larga\nConservar todos los saltos de línea.', ''])('saves notes explicitly including an empty value: %s', async notes => {
        deps.store.current = fixture({ notes: 'Nota original' })
        const wrapper = mountDetail()
        await flushPromises()
        await wrapper.get('[aria-label="Editar notas del pedido"]').trigger('click')
        await wrapper.get('textarea').setValue(notes)
        await wrapper.findAll('button').find(button => button.text() === 'Guardar notas')!.trigger('click')
        await flushPromises()
        expect(deps.update).toHaveBeenCalledExactlyOnceWith(81, { notes })
        expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
        expect(deps.store.current.notes).toBe(notes)
        wrapper.unmount()
    })

    it('keeps the note draft visible after a save failure so it can be retried', async () => {
        deps.update.mockRejectedValueOnce(new Error('No se pudo guardar'))
        const wrapper = mountDetail()
        await flushPromises()
        await wrapper.get('[aria-label="Editar notas del pedido"]').trigger('click')
        await wrapper.get('textarea').setValue('Conservar este borrador')
        await wrapper.findAll('button').find(button => button.text() === 'Guardar notas')!.trigger('click')
        await flushPromises()
        expect(wrapper.get('[role="dialog"]').text()).toContain('No se pudo guardar')
        expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('Conservar este borrador')
        wrapper.unmount()
    })

    it.each(['Separar esta porción', ''])('saves only the selected product note without changing amounts: %s', async notes => {
        const original = fixture()
        original.orderDetails[0]!.notes = 'Original'
        deps.store.current = original
        const wrapper = mountDetail()
        await flushPromises()
        await wrapper.get('[aria-label="Editar nota de Arroz familiar"]').trigger('click')
        await wrapper.get('textarea').setValue(notes)
        await wrapper.findAll('button').find(button => button.text() === 'Guardar notas')!.trigger('click')
        await flushPromises()
        expect(deps.update).toHaveBeenCalledExactlyOnceWith(81, {
            orderDetails: [{ id: 1, productId: 1, quantity: 1, unitPrice: 85400, discount: 0, notes }],
        })
        expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
        wrapper.unmount()
    })

    it('keeps a failed product note draft available for retry', async () => {
        deps.update.mockRejectedValueOnce(new Error('No se pudo guardar'))
        const wrapper = mountDetail()
        await flushPromises()
        await wrapper.get('[aria-label="Editar nota de Arroz familiar"]').trigger('click')
        await wrapper.get('textarea').setValue('Separar y rotular')
        await wrapper.findAll('button').find(button => button.text() === 'Guardar notas')!.trigger('click')
        await flushPromises()
        expect(wrapper.get('[role="dialog"]').text()).toContain('No se pudo guardar')
        expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('Separar y rotular')
        wrapper.unmount()
    })

    it('uses the same modal for schedule edits and keeps the kitchen confirmation before saving', async () => {
        const wrapper = mountDetail()
        await flushPromises()
        expect(wrapper.findComponent({ name: 'OrderScheduleFields' }).exists()).toBe(false)
        await wrapper.get('[aria-label="Editar horarios del pedido"]').trigger('click')
        expect(wrapper.get('[role="dialog"]').text()).toContain('Programación del pedido')
        const fields = wrapper.getComponent({ name: 'OrderScheduleFields' })
        fields.vm.$emit('change', { prepareAt: new Date('2026-10-25T18:00:00Z'), reservedFor: new Date('2026-10-25T19:00:00Z') })
        await wrapper.findAll('button').find(button => button.text() === 'Guardar horarios')!.trigger('click')
        expect(deps.update).not.toHaveBeenCalled()
        expect(wrapper.text()).toContain('Este pedido está en cocina')
        await wrapper.findAll('button').find(button => button.text() === 'Continuar')!.trigger('click')
        await flushPromises()
        expect(deps.update).toHaveBeenCalledExactlyOnceWith(81, { prepareAt: '2026-10-25T18:00:00.000Z', reservedFor: '2026-10-25T19:00:00.000Z' })
        expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
        wrapper.unmount()
    })

    it('restores the persisted schedule when reopening after cancelling', async () => {
        const wrapper = mountDetail()
        await flushPromises()
        await wrapper.get('[aria-label="Editar horarios del pedido"]').trigger('click')
        wrapper.getComponent({ name: 'OrderScheduleFields' }).vm.$emit('change', { prepareAt: new Date('2026-10-25T18:00:00Z'), reservedFor: new Date('2026-10-25T19:00:00Z') })
        await wrapper.findAll('button').find(button => button.text() === 'Cancelar')!.trigger('click')
        await wrapper.get('[aria-label="Editar horarios del pedido"]').trigger('click')
        expect(wrapper.getComponent({ name: 'OrderScheduleFields' }).props('prepareAt')?.toISOString()).toBe('2026-10-24T18:00:00.000Z')
        expect(deps.update).not.toHaveBeenCalled()
        wrapper.unmount()
    })


    it('suppresses repeated store cash events and allows a retry after rejection', async () => {
        deps.store.current = fixture({ paidInStoreCash: false, reservationDeposits: [] })
        let reject!: (reason: Error) => void
        const pending = new Promise<Order>((_resolve, rejectPromise) => { reject = rejectPromise })
        const api = vi.spyOn(orderApi, 'setPaidInStoreCash')
            .mockReturnValueOnce(pending)
            .mockResolvedValueOnce(fixture({ paidInStoreCash: true, paidInStoreCashAmount: 105400 }) as unknown as Order)
        const wrapper = mountDetail()
        await flushPromises()
        const panel = wrapper.getComponent({ name: 'PaidInStoreCashPanel' })
        panel.vm.$emit('update:paidInStoreCash', true)
        panel.vm.$emit('update:paidInStoreCash', true)
        await flushPromises()
        expect(api).toHaveBeenCalledTimes(1)
        expect(panel.props('disabled')).toBe(true)
        reject(new Error('Network failure'))
        await flushPromises()
        expect(panel.props('disabled')).toBe(false)
        panel.vm.$emit('update:paidInStoreCash', true)
        await flushPromises()
        expect(api).toHaveBeenCalledTimes(2)
        expect(deps.store.current.paidInStoreCash).toBe(true)
        wrapper.unmount()
    })

    it('blocks removal and other cash actions while an amount edit is pending', async () => {
        deps.store.current = fixture({ paidInStoreCash: true, paidInStoreCashAmount: 5000, reservationDeposits: [] })
        let resolve!: (value: Order) => void
        const pending = new Promise<Order>(resolvePromise => { resolve = resolvePromise })
        const api = vi.spyOn(orderApi, 'setPaidInStoreCash').mockReturnValue(pending)
        const wrapper = mountDetail()
        await flushPromises()
        const panel = wrapper.getComponent({ name: 'PaidInStoreCashPanel' })
        panel.vm.$emit('edit-paid-in-store-cash')
        await flushPromises()
        const save = wrapper.get('[role="dialog"]').findAll('button').find(button => button.text() === 'Guardar')!
        await save.trigger('click')
        panel.vm.$emit('remove-paid-in-store-cash')
        panel.vm.$emit('update:paidInStoreCash', false)
        await flushPromises()
        expect(api).toHaveBeenCalledTimes(1)
        expect(api).toHaveBeenCalledWith(81, true, 5000, expect.objectContaining({ id: 81 }))
        expect(panel.props('disabled')).toBe(true)
        expect(wrapper.text()).not.toContain('Se quitará el registro de efectivo cobrado en sucursal')
        resolve(fixture({ paidInStoreCash: true, paidInStoreCashAmount: 5000 }) as unknown as Order)
        await flushPromises()
        expect(panel.props('disabled')).toBe(false)
        wrapper.unmount()
    })

    it('offers a direct tracking button only while a delivery is on the way', async () => {
        deps.store.current = fixture({ type: 'delivery', status: 'on_the_way' })
        const wrapper = mountDetail()
        await flushPromises()
        const header = wrapper.get('section[aria-label="Resumen del pedido"]')
        const tracking = header.get('button[aria-haspopup="dialog"]')
        expect(tracking.text()).toBe('Ver ubicación')
        expect(tracking.element.closest('details')).toBeNull()
        await tracking.trigger('click')
        expect(wrapper.findComponent({ name: 'OrderTrackingDialog' }).exists()).toBe(true)
        expect(deps.update).not.toHaveBeenCalled()
        deps.store.current = fixture({ type: 'delivery', status: 'delivered' })
        await flushPromises()
        expect(header.findAll('button').some(button => button.text() === 'Ver ubicación')).toBe(false)
        expect(wrapper.find('[aria-label="Editar horarios del pedido"]').exists()).toBe(false)
        wrapper.unmount()
    })
})
