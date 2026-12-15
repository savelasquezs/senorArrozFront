import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, inject } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import WhatsAppOrderPanel from '../WhatsAppOrderPanel.vue'
import { orderSidebarFormKey, useOrderEditorStore } from '@/composables/useOrderEditor'
import { useOrderSubmission } from '@/composables/useOrderSubmission'
import { useOrderTabs } from '@/composables/useOrderTabs'
import { useOrdersDraftsStore } from '@/store/ordersDrafts'
import { useOrdersDataStore } from '@/store/ordersData'
import { useAuthStore } from '@/store/auth'
import { useWhatsAppAssistanceStore } from '@/store/whatsappAssistance'
import { createOrderDraft } from '@/helpers/orderDraft'
import type { CustomerAddress } from '@/types/customer'
import type { WhatsAppCommercialDraft, WhatsAppConversation } from '@/types/whatsapp'
import type { OrderDetailView } from '@/types/order'
import { UserRole } from '@/types/auth'

const api = vi.hoisted(() => ({
  getCommercialDraft: vi.fn(), startCommercialDraft: vi.fn(), saveCommercialDraft: vi.fn(),
  commercialDraftAction: vi.fn(), getCommercialOrders: vi.fn(), quoteCommercialDraft: vi.fn(),
}))
const details = vi.hoisted(() => ({ fetchDetail: vi.fn() }))
const customer = vi.hoisted(() => ({ getCustomerById: vi.fn(), getCustomerAddresses: vi.fn() }))
vi.mock('@/services/MainAPI/whatsappApi', () => ({ whatsappApi: api }))
vi.mock('@/services/MainAPI/customerApi', () => ({ customerApi: customer }))
vi.mock('@/store/banks', () => ({ useBanksStore: () => ({ ensureListLoaded: vi.fn(), options: [] }) }))
vi.mock('@/store/apps', () => ({ useAppsStore: () => ({ ensureListLoaded: vi.fn(), options: [] }) }))
vi.mock('@/store/branchPosSettings', () => ({ useBranchPosSettingsStore: () => ({ ensureForBranch: vi.fn(), maxFreeDeliveryDiscount: 0 }) }))
vi.mock('@/store/products', () => ({ useProductsStore: () => ({ ensureCatalogLoaded: vi.fn(), catalogProducts: [] }) }))
vi.mock('@/services/MainAPI/orderApi', () => ({ orderApi: details }))

const Editor = defineComponent({ setup(_, { slots }) {
  editor = useOrderEditorStore()
  const { submitOrder } = useOrderSubmission()
  const { updateOrderType } = useOrderTabs()
  const form = inject(orderSidebarFormKey)
  return () => h('div', [
    h('button', { onClick: () => updateOrderType('onsite') }, 'En el local'),
    h('button', { onClick: () => updateOrderType('delivery') }, 'Domicilio'),
    h('button', { onClick: () => { if (form) form.open.value = 'customer' } }, 'Crear cliente'),
    slots['pickup-notice']?.(),
    h('button', {
      onClick: () => editor.currentOrder && submitOrder(editor.currentOrder).catch(() => {}),
    }, 'Confirmar pedido'),
  ])
} })
const Dialog = { props: ['modelValue'], template: '<div v-if="modelValue" role="dialog"><slot /></div>' }

let pinia: ReturnType<typeof createPinia>
let editor: ReturnType<typeof useOrderEditorStore>
let shared: WhatsAppCommercialDraft
let wrapper: VueWrapper | undefined
let today: string
function session(): WhatsAppCommercialDraft {
  return {
    sessionId: 81, conversationId: 44, version: 3,
    attemptId: '00000000-0000-4000-8000-000000000081',
    status: 'active', commercialStatus: 'in_progress', editor: null, orderId: null,
    checkoutId: null, confirmationStatus: null, confirmationError: null, internalNotes: [],
    order: { branchId: 2, takenById: 7, type: 'delivery', status: 'taken', customerId: 12,
      addressId: 31, deliveryFee: 6000, orderDetails: [{ productId: 88, quantity: 2, unitPrice: 10000, notes: 'Sin cebolla' }] },
  }
}
beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.resetAllMocks()
  today = new Date().toISOString()
  shared = session()
  api.getCommercialDraft.mockImplementation(async () => ({ data: shared }))
  api.saveCommercialDraft.mockResolvedValue({ data: { ...shared, version: 4 } })
  api.getCommercialOrders.mockResolvedValue({ data: [] })
  details.fetchDetail.mockImplementation(async (id: number) => ({ id }))
  api.commercialDraftAction.mockImplementation(async (_id, action) => {
    shared = { ...shared, status: 'completed', orderId: 501, orderDate: today, confirmationStatus: action === 'retry-message' ? 'sent' : null }
    return { data: shared }
  })
  customer.getCustomerById.mockResolvedValue({ data: { id: 12, name: 'Cliente', addresses: [] } })
  customer.getCustomerAddresses.mockResolvedValue({ data: [] })
  useAuthStore().user = { id: 7, name: 'Caja', role: UserRole.CASHIER, branchId: 1, branchName: 'Origen',
    email: '', phone: '', active: true }
})
afterEach(() => { wrapper?.unmount(); wrapper = undefined })

async function panel(overrides: Partial<WhatsAppConversation> = {}) {
  const mounted = mount(WhatsAppOrderPanel, {
    props: {
      conversation: { id: 44, branchId: 9, isCentralChannel: true, operationalBranchId: 2,
        attentionMode: 'human', assignedUserId: 7, attentionRevision: 6, ...overrides } as WhatsAppConversation,
    },
    global: { plugins: [pinia], stubs: { OrderSidebar: Editor, BaseDialog: Dialog, OrderDetailContent: true,
      WhatsAppOrderQuickActions: { props: ['orderId', 'active'], emits: ['manage'],
        template: '<button @click="$emit(\'manage\')">Gestionar pedido #{{ orderId }}</button>' },
    } },
  })
  wrapper = mounted
  await flushPromises()
  return mounted
}
async function click(label: string) {
  const button = wrapper?.findAll('button').find(item => item.text() === label)
  expect(button).toBeDefined()
  await button!.trigger('click')
  await flushPromises()
}

it('confirms the shared order in one click and preserves the POS draft', async () => {
  const pos = useOrdersDraftsStore()
  pos.draftOrders.set('pos', createOrderDraft('pos', 'POS', 1))
  pos.currentTabId = 'pos'
  await panel()
  expect(editor.currentOrder).toMatchObject({ branchId: 2, workspaceBranchId: 1, addressId: 31, deliveryFee: 6000, total: 26000 })
  await click('Confirmar pedido')
  expect(api.commercialDraftAction).toHaveBeenCalledWith(44, 'confirm', {
    sessionId: 81, expectedVersion: 3, attentionVersion: 6,
  })
  expect(wrapper!.find('[role="dialog"]').exists()).toBe(false)
  expect(wrapper!.text()).toContain('Pedido tomado · #501')
  expect(wrapper!.text()).not.toContain('Confirmación por WhatsApp')
  expect(pos.currentTabId).toBe('pos')
})

it.each([
  { label: 'la línea asistida con despacho delegado', receiverDispatches: true, chatBranchId: 9, branchLineId: 40, visible: true },
  { label: 'la línea asistida en modo solo atención', receiverDispatches: false, chatBranchId: 9, branchLineId: 40, visible: false },
  { label: 'otra línea de la misma sede', receiverDispatches: true, chatBranchId: 9, branchLineId: 41, visible: false },
  { label: 'un chat propio con procedencia marcada', receiverDispatches: true, chatBranchId: 2, branchLineId: 41, visible: false },
])('muestra el aviso de recogida según el acuerdo para $label', async ({ receiverDispatches, chatBranchId, branchLineId, visible }) => {
  useWhatsAppAssistanceStore().data = {
    branchId: 2, lines: [], branches: [], defaultSurcharge: 4000,
    requests: [{
      id: 31, sourceBranchId: 9, sourceName: 'Manrique', receivingBranchId: 2, receiverName: 'Santander',
      branchLineId: 40, coexistenceEnabled: true, receiverDispatches, deliverySurcharge: 4000,
      status: 'active', updatedAt: today,
    }],
  }
  if (chatBranchId === 2) shared.order.whatsAppAssistanceSourceBranchId = 9
  const view = await panel({ branchId: chatBranchId, branchLineId, isCentralChannel: false })
  const notice = () => view.findAll('[role="alert"]').find(alert => alert.text().includes('debe recoger en'))
  expect(notice()).toBeUndefined()

  await click('En el local')
  expect(editor.currentOrder?.type).toBe('onsite')
  if (visible) expect(notice()?.text()).toContain('debe recoger en Santander, la sede que despacha por Manrique')
  else expect(notice()).toBeUndefined()
  expect(view.text()).not.toContain('Domicilio ajustado')

  await click('Domicilio')
  expect(notice()).toBeUndefined()
})

it('recovers an already persisted order after a confirmation timeout', async () => {
  await panel()
  api.commercialDraftAction.mockImplementationOnce(async () => {
    shared = { ...shared, status: 'completed', orderId: 501, orderDate: today }
    throw new Error('timeout')
  })
  await click('Confirmar pedido')
  expect(api.commercialDraftAction).toHaveBeenCalledTimes(1)
  expect(wrapper!.text()).toContain('Pedido tomado · #501')
})

it.each([false, true])('keeps the source address and price when delegated dispatch uses the local line %s', async ownLine => {
  const address: CustomerAddress = {
    id: 31, customerId: 12, address: 'Dirección asistida', neighborhoodId: 29,
    isPrimary: true, deliveryFee: 5000, createdAt: today, updatedAt: today,
    branchServices: [{ branchId: 9, deliveryFee: 5000, isCovered: true }],
  }
  customer.getCustomerById.mockResolvedValue({ data: { id: 12, name: 'Cliente', addresses: [address] } })
  useWhatsAppAssistanceStore().data = {
    branchId: 2, lines: [], branches: [], defaultSurcharge: 4000,
    requests: [{
      id: 31, sourceBranchId: 9, sourceName: 'Manrique', receivingBranchId: 2, receiverName: 'Santander',
      branchLineId: 40, coexistenceEnabled: true, receiverDispatches: true, deliverySurcharge: 4000,
      status: 'active', updatedAt: today,
    }],
  }
  shared.order.branchId = ownLine ? 2 : 9
  api.saveCommercialDraft.mockImplementation(async (_id, payload) => {
    shared = { ...shared, order: payload.order, editor: payload.editor, version: shared.version + 1 }
    return { data: shared }
  })
  api.quoteCommercialDraft.mockResolvedValue({ data: { fingerprint: 'approved', errors: [], total: 25000 } })
  const view = await panel({ branchId: ownLine ? 2 : 9, branchLineId: ownLine ? 41 : 40, isCentralChannel: false })
  if (ownLine) {
    await click('Crear cliente')
    const branchSelector = view.get('label').get('select')
    expect(branchSelector.isVisible()).toBe(true)
    expect(branchSelector.get('option[value="9"]').text()).toBe('Manrique')
    await branchSelector.setValue('9')
    await flushPromises()
    expect(editor.currentOrder?.whatsAppAssistanceTariffBranchId).toBe(9)
    editor.updateAddress(address)
  } else {
    await click('Actualizar sede de despacho')
  }

  expect(editor.currentOrder).toMatchObject({ branchId: 2, addressId: 31, deliveryFee: 5000, total: 25000 })
  expect(view.text()).toMatch(/Domicilio ajustado.*9.000.*Descuento sobre productos.*4.000/)
  await click('Confirmar pedido')
  expect(shared.order).toMatchObject({ branchId: 2, addressId: 31, deliveryFee: 5000 })
  expect(shared.order.whatsAppAssistanceSourceBranchId).toBe(ownLine ? 9 : undefined)
  expect(api.commercialDraftAction).toHaveBeenCalledWith(44, 'confirm', expect.objectContaining({ reviewedFingerprint: 'approved' }))
})

it('blocks the editor for an observer', async () => {
  await panel({ assignedUserId: 8 })
  expect(wrapper!.get('fieldset').attributes('disabled')).toBeDefined()
  expect(api.commercialDraftAction).not.toHaveBeenCalled()
})

it('opens another order from today and discards only the active attempt when explicitly confirmed', async () => {
  api.getCommercialOrders.mockResolvedValue({ data: [{ orderId: 501, orderDate: today, status: 'delivered' }] })
  api.commercialDraftAction.mockResolvedValue({ data: { ...shared, status: 'cancelled', commercialStatus: 'no_sale', version: 4 } })
  const view = await panel()
  await click('Pedido #501')
  expect(details.fetchDetail).toHaveBeenCalledExactlyOnceWith(501)
  expect(useOrdersDataStore().current?.id).toBe(501)
  expect(editor.currentOrder?.orderItems[0]?.quantity).toBe(2)
  expect(api.commercialDraftAction).not.toHaveBeenCalled()

  await click('Descartar borrador')
  await view.findAll('[role="dialog"] button').find(button => button.text() === 'Descartar borrador')!.trigger('click')
  await flushPromises()
  expect(api.commercialDraftAction).toHaveBeenCalledExactlyOnceWith(44, 'cancel', {
    sessionId: 81, expectedVersion: 3, attentionVersion: 6, note: undefined,
  })
  expect(view.find('fieldset').exists()).toBe(false)
  expect(view.text()).toContain('Pedido #501')
})

it('opens a legacy first draft automatically only for the person attending', async () => {
  api.getCommercialDraft.mockResolvedValue({ data: null })
  api.startCommercialDraft.mockResolvedValue({ data: { ...session(), order: { ...session().order, orderDetails: [] } } })
  const view = await panel({ assignedUserId: null })
  expect(api.startCommercialDraft).not.toHaveBeenCalled()
  expect(view.text()).not.toContain('Iniciar pedido')
  await view.setProps({ conversation: { ...view.props().conversation, assignedUserId: 7, attentionRevision: 7 } })
  await flushPromises()
  expect(api.startCommercialDraft).toHaveBeenCalledExactlyOnceWith(44, { sessionId: 0, expectedVersion: 0, attentionVersion: 7 })
  expect(editor.currentOrder?.orderItems).toEqual([])
  expect(view.get('fieldset').attributes('disabled')).toBeUndefined()
})

it('loads the latest saved draft when taking over and locks it when reassigned', async () => {
  const view = await panel({ assignedUserId: 8 })
  shared = { ...shared, version: 4, order: { ...shared.order, orderDetails: [{ productId: 88, quantity: 3, unitPrice: 10000 }] } }
  await view.setProps({ conversation: { ...view.props().conversation, assignedUserId: 7, attentionRevision: 7 } })
  await flushPromises()
  expect(api.startCommercialDraft).not.toHaveBeenCalled()
  expect(editor.currentOrder?.orderItems[0]?.quantity).toBe(3)
  expect(view.get('fieldset').attributes('disabled')).toBeUndefined()
  await view.setProps({ conversation: { ...view.props().conversation, assignedUserId: 8, attentionRevision: 8 } })
  expect(view.get('fieldset').attributes('disabled')).toBeDefined()
})

it('warns before starting a new attempt after a confirmed order from today', async () => {
  shared = { ...shared, status: 'completed', orderId: 501, orderDate: today }
  api.startCommercialDraft.mockResolvedValue({ data: { ...session(), sessionId: 82,
    order: { ...session().order, orderDetails: [] } } })
  await panel()
  await click('Nuevo pedido')
  expect(wrapper!.get('[role="dialog"]').text()).toContain('El cliente ya tiene el pedido #501 de hoy.')
  await click('Iniciar nuevo pedido')
  expect(api.startCommercialDraft).toHaveBeenCalledWith(44, { sessionId: 81, expectedVersion: 3, attentionVersion: 6 })
  expect(editor.currentOrder?.orderItems).toEqual([])
})

it('omits previous and future orders and shows the order from POS for today', async () => {
  const old = '2020-11-18T12:00:00Z'
  shared = { ...shared, status: 'completed', orderId: 501, orderDate: old }
  api.startCommercialDraft.mockResolvedValue({ data: { ...session(), sessionId: 82,
    order: { ...session().order, orderDetails: [] } } })
  api.getCommercialOrders.mockResolvedValue({ data: [
    { orderId: 601, orderDate: today, status: 'taken' },
    { orderId: 501, orderDate: old, status: 'delivered' },
    { orderId: 701, orderDate: '2080-11-18T12:00:00Z', status: 'taken' },
  ] })
  const view = await panel({ customerId: 12 })
  expect(api.startCommercialDraft).toHaveBeenCalledExactlyOnceWith(44, {
    sessionId: 81, expectedVersion: 3, attentionVersion: 6,
  })
  expect(editor.currentOrder?.orderItems).toEqual([])
  expect(view.get('[aria-label="Pedidos de hoy"]').text()).toContain('Pedido #601')
  expect(view.text()).not.toContain('#501')
  expect(view.text()).not.toContain('#701')
  expect(view.find('[role="dialog"]').exists()).toBe(false)
  await click('Pedido #601')
  expect(details.fetchDetail).toHaveBeenCalledExactlyOnceWith(601)
})

it('shows the linked reservation in the confirmed order summary and lists each order only once', async () => {
  const future = '2080-11-18T15:00:00Z'
  const overdue = '2020-11-18T15:00:00Z'
  shared = { ...shared, status: 'completed', orderId: 501, orderDate: future }
  api.getCommercialOrders.mockResolvedValue({ data: [
    { orderId: 501, orderDate: future, status: 'taken', isPendingReservation: true, reservedFor: future },
    { orderId: 601, orderDate: today, status: 'ready', isPendingReservation: true, reservedFor: today },
    { orderId: 702, orderDate: overdue, status: 'on_the_way', isPendingReservation: true, reservedFor: overdue },
    { orderId: 703, orderDate: overdue, status: 'cancelled', isPendingReservation: false, reservedFor: overdue },
  ] })
  const view = await panel()
  expect(api.startCommercialDraft).not.toHaveBeenCalled()
  expect(view.find('fieldset').exists()).toBe(false)
  expect(view.text()).toContain('Pedido tomado · #501')
  expect(view.text()).toMatch(/Entrega: .*10:00/)
  expect(view.get('[aria-label="Pedidos de hoy"]').text()).toContain('Pedido #601')
  const pending = view.get('[aria-label="Reservas pendientes"]')
  expect(pending.findAll('button').map(row => row.text())).toEqual([
    expect.stringMatching(/Pedido #702 · .*10:00/),
  ])
  expect(view.text()).not.toContain('#703')
  await click('Gestionar pedido #501')
  expect(details.fetchDetail).toHaveBeenCalledExactlyOnceWith(501)
})

it.each([false, true])('keeps a reservation from POS closed until Nuevo pedido (existing empty draft: %s)', async existing => {
  const future = '2080-11-18T15:00:00Z'
  const emptyDraft = { ...shared, order: { ...shared.order, addressId: null, deliveryFee: 0, orderDetails: [] } }
  api.getCommercialDraft.mockResolvedValue({ data: existing ? emptyDraft : null })
  api.getCommercialOrders.mockResolvedValue({ data: [
    { orderId: 601, orderDate: future, reservedFor: future, status: 'taken', isPendingReservation: true },
  ] })
  api.startCommercialDraft.mockResolvedValue({ data: emptyDraft })
  const view = await panel()
  expect(view.text()).toContain('Pedido tomado · #601')
  expect(view.find('fieldset').exists()).toBe(false)
  expect(view.text()).not.toContain('Descartar borrador')
  expect(api.startCommercialDraft).not.toHaveBeenCalled()
  await click('Nuevo pedido')
  expect(api.startCommercialDraft).toHaveBeenCalledExactlyOnceWith(44, {
    sessionId: existing ? 81 : 0, expectedVersion: existing ? 3 : 0, attentionVersion: 6,
  })
  expect(view.find('fieldset').exists()).toBe(true)
})

it('keeps an edited draft open alongside a reservation and returns to the reservation after discard', async () => {
  const future = '2080-11-18T15:00:00Z'
  api.getCommercialOrders.mockResolvedValue({ data: [
    { orderId: 601, orderDate: future, reservedFor: future, status: 'taken', isPendingReservation: true },
  ] })
  api.commercialDraftAction.mockResolvedValue({ data: { ...shared, status: 'abandoned', commercialStatus: 'no_sale', version: 4 } })
  const view = await panel()
  expect(view.find('fieldset').exists()).toBe(true)
  expect(view.text()).toContain('Pedido #601')
  await click('Descartar borrador')
  await view.findAll('[role="dialog"] button').find(button => button.text() === 'Descartar borrador')!.trigger('click')
  await flushPromises()
  expect(view.find('fieldset').exists()).toBe(false)
  expect(view.text()).toContain('Pedido tomado · #601')
})

it('hides an old order from an advisor who has not taken the chat', async () => {
  shared = { ...shared, status: 'completed', orderId: 501, orderDate: '2020-11-18T12:00:00Z' }
  const view = await panel({ assignedUserId: null })
  expect(view.text()).not.toContain('#501')
  expect(view.text()).not.toContain('Nuevo pedido')
  expect(api.startCommercialDraft).not.toHaveBeenCalled()
})

it('opens the confirmed order even after another order was loaded', async () => {
  shared = { ...shared, status: 'completed', orderId: 501, orderDate: today }
  const orders = useOrdersDataStore()
  orders.setCurrent({ id: 502 } as OrderDetailView)
  await panel()
  await click('Gestionar pedido #501')
  expect(details.fetchDetail).toHaveBeenCalledExactlyOnceWith(501)
  expect(orders.current?.id).toBe(501)
  expect(wrapper!.find('[role="dialog"]').exists()).toBe(true)
})

it('requires an explicit destination on an unrouted central conversation', async () => {
  shared.order.branchId = 0
  await panel({ operationalBranchId: null })
  expect(editor.currentOrder?.branchId).toBeNull()
})

it.each([1, 2])('saves an unrouted draft, then confirms the address and tariff for branch %i', async branchId => {
  shared.order = { ...shared.order, branchId: 0, addressId: undefined, deliveryFee: 0 }
  const addresses: CustomerAddress[] = [1, 2].map(branch => ({
    id: 30 + branch, customerId: 12, address: `Dirección ${branch}`, neighborhoodId: 20 + branch,
    isPrimary: branch === 1, deliveryFee: 1000, createdAt: today, updatedAt: today,
    branchServices: [{ branchId: branch, deliveryFee: 3000 * branch, isCovered: true }],
  }))
  customer.getCustomerById.mockResolvedValue({ data: { id: 12, name: 'Cliente', addresses } })
  api.saveCommercialDraft.mockImplementation(async (_id, payload) => {
    shared = { ...shared, order: payload.order, editor: payload.editor, version: shared.version + 1 }
    return { data: shared }
  })
  const view = await panel({ operationalBranchId: null })

  editor.updateGuestName('Quien recibe')
  await view.vm.saveBeforeFinishing()
  expect(shared.order).toMatchObject({ branchId: 0, guestName: 'Quien recibe' })
  await click('Confirmar pedido')
  expect(api.commercialDraftAction).not.toHaveBeenCalled()

  await editor.changeOperationalBranch(branchId)
  editor.updateAddress(addresses[branchId - 1])
  await click('Confirmar pedido')
  expect(shared.order).toMatchObject({ branchId, addressId: 30 + branchId, deliveryFee: 3000 * branchId })
  expect(api.commercialDraftAction).toHaveBeenCalledExactlyOnceWith(44, 'confirm', {
    sessionId: 81, expectedVersion: 5, attentionVersion: 6,
  })
  expect(useAuthStore().branchId).toBe(1)
})

it('restores the preparation branch when the older editor snapshot has no branch', async () => {
  shared.order.branchId = 1
  shared.editor = { ...createOrderDraft('legacy', 'WhatsApp', 1), branchId: null }
  await panel({ isCentralChannel: false, branchId: 1, operationalBranchId: null })
  expect(editor.currentOrder?.branchId).toBe(1)
})

it('retries an eligible message without recreating the confirmed order', async () => {
  shared = { ...shared, status: 'completed', orderId: 501, orderDate: today,
    confirmationStatus: 'failed', confirmationError: 'provider_rejected_retryable' }
  await panel()
  expect(wrapper!.text()).toContain('El pedido ya existe')
  await click('Reintentar mensaje')
  expect(api.commercialDraftAction).toHaveBeenCalledOnce()
  expect(api.commercialDraftAction).toHaveBeenCalledWith(44, 'retry-message',
    expect.objectContaining({ sessionId: 81, expectedVersion: 3 }))
})

it.each([{ addresses: [] }, { addresses: undefined }])('only fetches addresses when the customer response omitted them', async ({ addresses }) => {
  customer.getCustomerById.mockResolvedValue({ data: { id: 12, name: 'Cliente', addresses } })
  await panel()
  expect(customer.getCustomerAddresses).toHaveBeenCalledTimes(addresses === undefined ? 1 : 0)
})
