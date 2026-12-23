import { config, flushPromises, mount } from '@vue/test-utils'
import { h, reactive } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import OrderSidebar from '../OrderSidebar.vue'
import DialogHost from '@/components/ui/DialogHost.vue'
import { __resetDialogsForTests } from '@/composables/useDialog'
import { orderBusinessHoursWarning } from '@/helpers/orderSchedule'
import BaseTimePicker from '@/components/ui/BaseTimePicker.vue'
import { electronicInvoicingApi as api } from '@/services/MainAPI/electronicInvoicingApi'
import { DateTimeService } from '@/services/domain/DateTimeService'
import { findCustomerOrdersOnSameBusinessDate } from '@/composables/useCustomerOrderDateConflict'

const harness = vi.hoisted(() => ({ store: {} as Record<string, any>, submit: vi.fn(), closeTab: vi.fn(), getBranch: vi.fn() }))
vi.mock('@/services/MainAPI/branchApi', () => ({ branchApi: { getBranchById: harness.getBranch } }))
vi.mock('@/composables/useOrderPersistence', () => ({ useOrderPersistence: () => ({ ordersStore: harness.store }) }))
vi.mock('@/composables/useOrderSubmission', () => ({ useOrderSubmission: () => ({ submitOrder: harness.submit }) }))
vi.mock('@/composables/useOrderTabs', () => ({ useOrderTabs: () => ({ createNewTab: vi.fn(), closeTab: harness.closeTab }) }))
vi.mock('@/composables/useOrderValidation', async () => { const { ref } = await import('vue'); return { useOrderValidation: () => ({ canSubmitOrder: ref(true), orderErrors: ref([]) }) } })
vi.mock('@/composables/useOrderBenefitResolver', async () => { const { ref } = await import('vue'); return { useOrderBenefitResolver: () => ({ activeDailyPromotion: ref(null), activeLoyaltyStep: ref(null), activeDiscountCode: ref(null), conflictExists: ref(false), copyMessage: ref(''), resolveBenefits: vi.fn(), applyDailyPromotion: vi.fn(), applyLoyaltyBenefit: vi.fn(), applyDiscountCode: vi.fn(), clearAppliedBenefit: vi.fn() }) } })
vi.mock('@/composables/useCustomerOrderDateConflict', () => ({ findCustomerOrdersOnSameBusinessDate: vi.fn().mockResolvedValue([]) }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/services/MainAPI/electronicInvoicingApi', () => ({ electronicInvoicingApi: { availability: vi.fn() } }))
const stubs = {
    OrderTabs: true, CustomerSection: true, BillingRecipientAccess: true, OrderFulfillmentBranchSelector: true,
    OrderItemList: true, PaymentSelector: true, CustomerDetailModal: true,
    BaseDialog: { props: ['modelValue', 'title'], template: '<div v-if="modelValue" role="dialog" :aria-label="title"><slot /><slot name="footer" /></div>' },
}
describe('OrderSidebar', () => {
    afterEach(() => { __resetDialogsForTests(); vi.useRealTimers() })
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] })
        vi.setSystemTime(new Date('2026-12-07T15:00:00Z')) // 10 a. m. en Medellín
        const pinia = createPinia(); setActivePinia(pinia); config.global.plugins = [pinia]; vi.clearAllMocks()
        harness.store = reactive(harness.store)
        Object.assign(harness.store, { updateOrderNotes: vi.fn(notes => { harness.store.currentOrder.notes = notes }), currentTabId: 'one', activeBranchId: 1, customers: [], saveToLocalStorage: vi.fn(), currentOrder: { tabId: 'one', branchId: 1, type: 'onsite', customerId: null, isLater: false, orderItems: [{ productId: 1, productName: 'Arroz', quantity: 1, unitPrice: 10000, subtotal: 10000, discount: 0 }], bankPayments: [], subtotal: 10000, total: 10000, discountTotal: 0, deliveryFee: 0, createdAt: new Date(), billingRecipient: { documentType: 3, identification: '123', name: 'Cliente', email: 'cliente@example.com' } } })
        Object.assign(harness.store, {
            updateIsLater: vi.fn(value => Object.assign(harness.store.currentOrder, {
                isLater: value, ...(value ? {} : { prepareAt: null, reservedFor: null }),
            })),
            updatePrepareAt: vi.fn(value => { harness.store.currentOrder.prepareAt = value }),
            updateReservedFor: vi.fn(value => { harness.store.currentOrder.reservedFor = value }),
        })
        harness.submit.mockResolvedValue(undefined)
        harness.getBranch.mockResolvedValue({ data: { name: 'Centro', businessHours: [] } })
    })
    const monday = { branchId: 1, dayOfWeek: 'Monday', isClosed: false, openTime: '10:00:00', closeTime: '18:00:00', displayOrder: 0 }
    const mountWithDialogs = () => mount({
        render: () => h('div', [h(OrderSidebar), h(DialogHost)]),
    }, { attachTo: document.body, global: { stubs: { ...stubs, BaseDialog: false, OrderScheduleFields: true } } })

    it('checks opening and closing in Bogotá and groups both times into one warning', () => {
        const check = (date: string) => orderBusinessHoursWarning({}, [monday], 'Centro', new Date(date))
        expect(check('2026-12-07T15:00:00Z')).toBeNull()
        expect(check('2026-12-07T22:59:59Z')).toBeNull()
        expect(check('2026-12-07T23:00:00Z')?.message).toContain('Hora actual · 18:00')
        expect(check('2026-12-08T04:59:00Z')?.message).toContain('lunes')
        const warning = orderBusinessHoursWarning({
            prepareAt: new Date('2026-12-07T14:00:00Z'), reservedFor: new Date('2026-12-07T23:00:00Z'),
        }, [monday], 'Centro')
        expect(warning?.message).toContain('Preparación · 09:00')
        expect(warning?.message).toContain('Entrega · 18:00')
        expect(warning?.message.match(/10:00 a 18:00/g)).toHaveLength(1)
    })

    it('requires an explicit decision before sending and preserves the draft on cancel', async ({ onTestFinished }) => {
        Object.assign(harness.store.currentOrder, { billingRecipient: null, notes: 'Sin cebolla' })
        harness.getBranch.mockResolvedValueOnce({ data: { name: 'Centro', businessHours: [{ ...monday, openTime: '11:00' }] } })
        const wrapper = mountWithDialogs()
        onTestFinished(() => wrapper.unmount())
        const send = wrapper.findAll('button').find(b => b.text().includes('Enviar Pedido'))!
        await send.trigger('click')
        await flushPromises()
        expect(document.body.textContent).toContain('Fuera del horario de atención')
        expect(document.body.textContent).toContain('Centro')
        const cancel = document.querySelector<HTMLButtonElement>('[data-dialog-cancel]')!
        expect(document.activeElement).toBe(cancel)
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        document.querySelector<HTMLElement>('[class~="bg-black/50"]')!.click()
        await flushPromises()
        expect(cancel.isConnected).toBe(true)
        expect(harness.submit).not.toHaveBeenCalled()
        cancel.click()
        await flushPromises()
        expect(harness.closeTab).not.toHaveBeenCalled()
        expect(harness.store.currentOrder.notes).toBe('Sin cebolla')
        await send.trigger('click')
        await flushPromises()
        document.querySelector<HTMLButtonElement>('[data-dialog-confirm]')!.click()
        await flushPromises()
        expect(harness.submit).toHaveBeenCalledTimes(1)
        expect(harness.closeTab).toHaveBeenCalledWith('one')
    })

    it('uses the scheduled day at the destination and discards confirmation if the branch changes', async ({ onTestFinished }) => {
        Object.assign(harness.store.currentOrder, {
            type: 'reservation', billingRecipient: null, branchId: 2, workspaceBranchId: 1,
            prepareAt: new Date('2026-12-08T15:00:00Z'), reservedFor: new Date('2026-12-08T16:00:00Z'),
        })
        harness.getBranch.mockResolvedValueOnce({ data: { name: 'Norte', businessHours: [
            { branchId: 2, dayOfWeek: 2, isClosed: true, openTime: null, closeTime: null },
        ] } })
        const wrapper = mountWithDialogs()
        onTestFinished(() => wrapper.unmount())
        await wrapper.findAll('button').find(b => b.text().includes('Enviar Pedido'))!.trigger('click')
        await flushPromises()
        expect(harness.getBranch).toHaveBeenCalledWith(2, true)
        expect(document.body.textContent).toContain('Sucursal cerrada')
        expect(document.body.textContent).toMatch(/Norte no atiende el martes,? 8 de diciembre/)
        harness.store.currentOrder.branchId = 1
        document.querySelector<HTMLButtonElement>('[data-dialog-confirm]')!.click()
        await flushPromises()
        expect(harness.submit).not.toHaveBeenCalled()
        expect(harness.closeTab).not.toHaveBeenCalled()
    })
    it('una falla fiscal permite Solo pedido sin solicitar factura', async () => {
        vi.mocked(api.availability).mockRejectedValue(new Error('Proveedor no disponible'))
        const wrapper = mount(OrderSidebar, { global: { stubs } })
        await wrapper.findAll('button').find(b => b.text().includes('Enviar Pedido'))!.trigger('click'); await flushPromises()
        expect(wrapper.text()).toContain('Puedes continuar con solo el pedido')
        expect(harness.submit).not.toHaveBeenCalled()
        expect(wrapper.findAll('button').find(b => b.text() === 'Enviar pedido y factura')!.attributes('disabled')).toBeDefined()
        await wrapper.findAll('button').find(b => b.text() === 'Solo pedido')!.trigger('click'); await flushPromises()
        expect(harness.submit).toHaveBeenCalledTimes(1)
        expect(harness.submit.mock.calls[0]![0].requestElectronicInvoice).toBe(false)
        expect(harness.closeTab).toHaveBeenCalledWith('one'); wrapper.unmount()
    })
    it('sin datos fiscales conserva el envío normal sin consultar disponibilidad', async () => {
        harness.store.currentOrder.billingRecipient = null
        const wrapper = mount(OrderSidebar, { global: { stubs } })
        await wrapper.findAll('button').find(b => b.text().includes('Enviar Pedido'))!.trigger('click'); await flushPromises()
        expect(api.availability).not.toHaveBeenCalled(); expect(harness.submit).toHaveBeenCalledTimes(1); wrapper.unmount()
    })
    it('keeps the total and send action outside the scroll with payments and hours directly available', () => {
        const wrapper = mount(OrderSidebar, { global: { stubs } })
        expect(wrapper.get('payment-selector-stub').element.closest('details')).toBeNull()
        expect(wrapper.get('[data-test="sidebar-payments"]').find('details').exists()).toBe(false)
        expect(wrapper.get('[data-test="sidebar-schedule"]').findAllComponents(BaseTimePicker)).toHaveLength(2)
        expect(wrapper.get('[data-test="sidebar-schedule"]').find('input[type="checkbox"]').exists()).toBe(false)
        const footer = wrapper.get('[data-test="sidebar-footer"]')
        expect(footer.text()).toContain('10.000')
        expect(footer.findAll('button').some(button => button.text().includes('Enviar Pedido'))).toBe(true)
        expect(wrapper.get('[data-test="sidebar-scroll"]').find('[data-test="sidebar-footer"]').exists()).toBe(false)
        wrapper.unmount()
    })

    it('blocks sending while a payment is being edited and resets the block for another draft', async () => {
        harness.store.currentOrder.billingRecipient = null
        const wrapper = mount(OrderSidebar, { global: { stubs } })
        const send = wrapper.findAll('button').find(button => button.text().includes('Enviar Pedido'))!
        wrapper.getComponent({ name: 'PaymentSelector' }).vm.$emit('editingChanged', true)
        await flushPromises()
        expect(send.attributes('disabled')).toBeDefined()
        expect(send.attributes('title')).toContain('Guarda o cancela')
        await send.trigger('click')
        expect(harness.submit).not.toHaveBeenCalled()

        harness.store.currentTabId = 'two'
        harness.store.currentOrder = { ...harness.store.currentOrder, tabId: 'two' }
        await flushPromises()
        expect(send.attributes('disabled')).toBeUndefined()
        wrapper.getComponent({ name: 'PaymentSelector' }).vm.$emit('editingChanged', true)
        await flushPromises()
        expect(send.attributes('disabled')).toBeDefined()
        wrapper.getComponent({ name: 'PaymentSelector' }).vm.$emit('editingChanged', false)
        await flushPromises()
        expect(send.attributes('disabled')).toBeUndefined()
        await send.trigger('click'); await flushPromises()
        expect(harness.submit).toHaveBeenCalledTimes(1)
        wrapper.unmount()
    })

    it('cancels note edits and closes the draft when switching order tabs', async () => {
        harness.store.currentOrder.notes = 'Original'
        const wrapper = mount(OrderSidebar, { global: { stubs } })
        await wrapper.get('[aria-label="Editar notas del pedido"]').trigger('click')
        await wrapper.get('textarea').setValue('Borrador sin guardar')
        await wrapper.findAll('button').find(button => button.text() === 'Cancelar')!.trigger('click')
        expect(harness.store.updateOrderNotes).not.toHaveBeenCalled()
        await wrapper.get('[aria-label="Editar notas del pedido"]').trigger('click')
        expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('Original')
        harness.store.currentTabId = 'two'
        harness.store.currentOrder = { ...harness.store.currentOrder, tabId: 'two', notes: 'Otro pedido' }
        await flushPromises()
        expect(wrapper.find('textarea').exists()).toBe(false)
        expect(harness.store.currentOrder.notes).toBe('Otro pedido')
        wrapper.unmount()
    })

    it('keeps reservation date and hour fields available without altering the saved schedule', () => {
        const prepareAt = new Date('2026-11-05T16:00:00Z')
        const reservedFor = new Date('2026-11-05T17:00:00Z')
        Object.assign(harness.store.currentOrder, { type: 'reservation', prepareAt, reservedFor })
        const wrapper = mount(OrderSidebar, { global: { stubs: { ...stubs, OrderScheduleFields: true } } })
        const schedule = wrapper.get('[data-test="sidebar-schedule"]')
        expect(harness.store.currentOrder.prepareAt).toEqual(prepareAt)
        expect(harness.store.currentOrder.reservedFor).toEqual(reservedFor)
        expect(schedule.findComponent({ name: 'OrderScheduleFields' }).exists()).toBe(true)
        wrapper.unmount()
    })

    it('programs on preparation selection, suggests one hour and submits a manually adjusted delivery', async () => {
        harness.store.currentOrder.billingRecipient = null
        const wrapper = mount(OrderSidebar, { global: { stubs } })
        const [prepare, delivery] = wrapper.findAllComponents(BaseTimePicker)
        prepare!.vm.$emit('update:modelValue', '12:15')
        await flushPromises()
        expect(harness.store.currentOrder.isLater).toBe(true)
        expect(DateTimeService.dateToLocalHour(harness.store.currentOrder.prepareAt)).toEqual({ hours: 12, minutes: 15, seconds: 0 })
        expect(DateTimeService.dateToLocalHour(harness.store.currentOrder.reservedFor)).toEqual({ hours: 13, minutes: 15, seconds: 0 })
        delivery!.vm.$emit('update:modelValue', '13:45')
        await flushPromises()
        await wrapper.findAll('button').find(button => button.text().includes('Enviar Pedido'))!.trigger('click')
        await flushPromises()
        expect(harness.submit).toHaveBeenCalledTimes(1)
        const sent = harness.submit.mock.calls[0]![0]
        expect(DateTimeService.dateToLocalHour(sent.prepareAt)).toEqual({ hours: 12, minutes: 15, seconds: 0 })
        expect(DateTimeService.dateToLocalHour(sent.reservedFor)).toEqual({ hours: 13, minutes: 45, seconds: 0 })
        wrapper.unmount()
    })

    it('explains an incomplete schedule and returns to an immediate order when cleared', async () => {
        harness.store.currentOrder.billingRecipient = null
        const wrapper = mount(OrderSidebar, { global: { stubs } })
        wrapper.findAllComponents(BaseTimePicker)[1]!.vm.$emit('update:modelValue', '13:00')
        await flushPromises()
        expect(harness.store.currentOrder.isLater).toBe(true)
        expect(wrapper.get('[data-test="sidebar-schedule"] [role="alert"]').text()).toContain('preparación')
        const send = wrapper.findAll('button').find(button => button.text().includes('Enviar Pedido'))!
        expect(send.attributes('disabled')).toBeDefined()
        await send.trigger('click')
        expect(harness.submit).not.toHaveBeenCalled()
        await wrapper.get('[aria-label="Quitar programación"]').trigger('click')
        expect(harness.store.currentOrder).toMatchObject({ isLater: false, prepareAt: null, reservedFor: null })
        expect(wrapper.get('[data-test="sidebar-schedule"]').find('[role="alert"]').exists()).toBe(false)
        expect(send.attributes('disabled')).toBeUndefined()
        await send.trigger('click'); await flushPromises()
        expect(harness.submit.mock.calls[0]![0]).toMatchObject({ isLater: false, prepareAt: null, reservedFor: null })
        wrapper.unmount()
    })

    it('keeps the draft and focuses its schedule when a cashier enters 5 a. m. at 3 p. m.', async () => {
        vi.setSystemTime(new Date('2026-12-07T20:00:00Z'))
        harness.store.currentOrder.billingRecipient = null
        const wrapper = mount(OrderSidebar, { attachTo: document.body, global: { stubs } })
        const schedule = wrapper.get('[data-test="sidebar-schedule"]')
        const [prepare, delivery] = schedule.findAllComponents(BaseTimePicker)
        delivery!.vm.$emit('update:modelValue', '05:00')
        await flushPromises()
        const send = wrapper.findAll('button').find(button => button.text().includes('Enviar Pedido'))!
        expect(send.attributes('disabled')).toBeUndefined()
        await send.trigger('click')
        const modal = wrapper.get('[role="dialog"]')
        expect(modal.attributes('aria-label')).toBe('La fecha y hora que seleccionaste ya pasó')
        expect(modal.text()).toContain('La hora de entrega ya pasó.')
        expect(harness.submit).not.toHaveBeenCalled()
        expect(harness.closeTab).not.toHaveBeenCalled()
        await modal.get('button').trigger('click')
        expect(document.activeElement).toBe(schedule.get('input').element)
        expect(delivery!.props('modelValue')).toBe('05:00')
        prepare!.vm.$emit('update:modelValue', '16:00')
        await flushPromises()
        await send.trigger('click')
        await flushPromises()
        expect(harness.submit).toHaveBeenCalledTimes(1)
        expect(harness.submit.mock.calls[0]![0].reservedFor.toISOString()).toBe('2026-12-07T22:00:00.000Z')
        wrapper.unmount()
    })

    it.each(['fiscal', 'duplicado'])('rechecks the original schedule after the %s dialog crosses midnight', async kind => {
        vi.setSystemTime(new Date('2026-12-08T04:50:00Z')) // 23:50 del 7 en Medellín
        const prepareAt = new Date('2026-12-08T04:51:00Z')
        const reservedFor = new Date('2026-12-08T04:59:00Z')
        Object.assign(harness.store.currentOrder, { prepareAt, reservedFor, isLater: true })
        if (kind === 'fiscal') {
            vi.mocked(api.availability).mockResolvedValueOnce({ isSuccess: true, message: '', data: { enabled: true }, errors: [] })
        } else {
            Object.assign(harness.store.currentOrder, { customerId: 10, billingRecipient: null })
            vi.mocked(findCustomerOrdersOnSameBusinessDate).mockResolvedValueOnce([{ id: 9, compareDate: prepareAt }])
        }
        const wrapper = mount(OrderSidebar, { global: { stubs } })
        await wrapper.findAll('button').find(button => button.text().includes('Enviar Pedido'))!.trigger('click')
        await flushPromises()
        const confirmation = wrapper.get('[role="dialog"]').findAll('button')
            .find(button => button.text() === (kind === 'fiscal' ? 'Solo pedido' : 'Continuar'))!
        vi.setSystemTime(new Date('2026-12-08T05:00:00Z'))
        await confirmation.trigger('click')
        await flushPromises()
        expect(wrapper.get('[role="dialog"]').attributes('aria-label')).toBe('La fecha y hora que seleccionaste ya pasó')
        expect(harness.submit).not.toHaveBeenCalled()
        expect(harness.store.currentOrder.reservedFor).toEqual(reservedFor)
        wrapper.unmount()
    })

    it('shows the correction dialog when the server rejects a schedule that still looks valid on the device', async () => {
        harness.store.currentOrder.billingRecipient = null
        harness.submit.mockRejectedValueOnce(new Error('La hora de preparación ya pasó.'))
        const wrapper = mount(OrderSidebar, { global: { stubs } })
        wrapper.findAllComponents(BaseTimePicker)[0]!.vm.$emit('update:modelValue', '10:05')
        await flushPromises()
        await wrapper.findAll('button').find(button => button.text().includes('Enviar Pedido'))!.trigger('click')
        await flushPromises()
        expect(wrapper.get('[role="dialog"]').text()).toContain('Corregir horario')
        expect(harness.closeTab).not.toHaveBeenCalled()
        wrapper.unmount()
    })

    it('restores each draft schedule when changing tabs and keeps cleared hours empty on return', async () => {
        const wrapper = mount(OrderSidebar, { global: { stubs } })
        wrapper.findAllComponents(BaseTimePicker)[0]!.vm.$emit('update:modelValue', '12:30')
        await flushPromises()
        const first = harness.store.currentOrder
        const second = { ...first, tabId: 'two', isLater: false, prepareAt: null, reservedFor: null }
        harness.store.currentTabId = 'two'; harness.store.currentOrder = second
        await flushPromises()
        expect(wrapper.findAllComponents(BaseTimePicker).map(picker => picker.props('modelValue'))).toEqual(['', ''])
        harness.store.currentTabId = 'one'; harness.store.currentOrder = first
        await flushPromises()
        expect(wrapper.findAllComponents(BaseTimePicker).map(picker => picker.props('modelValue'))).toEqual([
            '12:30', '13:30',
        ])
        await wrapper.get('[aria-label="Quitar programación"]').trigger('click')
        harness.store.currentTabId = 'two'; harness.store.currentOrder = second
        await flushPromises()
        harness.store.currentTabId = 'one'; harness.store.currentOrder = first
        await flushPromises()
        expect(wrapper.findAllComponents(BaseTimePicker).map(picker => picker.props('modelValue'))).toEqual(['', ''])
        expect(first.isLater).toBe(false)
        wrapper.unmount()
    })

    it('requires an explicit delivery hour when the one-hour suggestion would leave today', async () => {
        const wrapper = mount(OrderSidebar, { global: { stubs } })
        wrapper.findAllComponents(BaseTimePicker)[0]!.vm.$emit('update:modelValue', '23:30')
        await flushPromises()
        expect(harness.store.currentOrder.prepareAt.getTime()).not.toBeNaN()
        expect(harness.store.currentOrder.reservedFor).toBeNull()
        expect(wrapper.get('[data-test="sidebar-schedule"] [role="alert"]').text()).toContain('entrega')
        expect(wrapper.findAll('button').find(button => button.text().includes('Enviar Pedido'))!.attributes('disabled')).toBeDefined()
        wrapper.unmount()
    })

})
