import { flushPromises, mount } from '@vue/test-utils'
import { expect, it, vi, beforeEach } from 'vitest'
import Panel from '../WhatsAppDeliveryRoutesPanel.vue'

const api = vi.hoisted(() => ({ getConversationDeliveryRoutes: vi.fn() }))
const updates = vi.hoisted(() => ({ changed: () => {} }))
vi.mock('@/services/MainAPI/whatsappApi', () => ({ whatsappApi: api }))
vi.mock('@/composables/useOrderManagementUpdates', () => ({
  useOrderManagementUpdates: (changed: () => void) => { updates.changed = changed },
}))
const QuickActions = {
  props: ['orderId', 'initialStatus', 'routeId'],
  emits: ['manage', 'contact-customer'],
  template: '<button @click="$emit(\'manage\')">{{ orderId }}</button>',
}
const render = () => mount(Panel, {
  props: { conversationId: 11, expectedDeliverymanId: 20 },
  global: { stubs: { WhatsAppOrderQuickActions: QuickActions } },
})
beforeEach(() => vi.clearAllMocks())

it('shows every route with active deliveries first and delivered orders newest first across routes', async () => {
  api.getConversationDeliveryRoutes.mockResolvedValue({ data: [
    { id: 1, at: '2026-12-18T15:00:00Z', orders: [
      { orderId: 51, status: 'delivered', at: '2026-12-18T17:00:00Z' },
      { orderId: 52, status: 'on_the_way', at: '2026-12-18T15:00:00Z' },
    ] },
    { id: 2, at: '2026-12-18T16:00:00Z', orders: [
      { orderId: 53, status: 'delivered', at: '2026-12-18T16:30:00Z' },
    ] },
    { id: 3, at: '2026-12-18T18:00:00Z', orders: [
      { orderId: 54, status: 'ready' },
    ] },
  ] })
  const view = render()
  await flushPromises()
  const actions = view.findAllComponents(QuickActions)
  expect(actions.map(item => item.props('orderId'))).toEqual([52, 54, 51, 53])
  expect(view.text()).toContain('Pedidos del día')
  await actions[0]!.trigger('click')
  expect(view.emitted('manage')).toEqual([[52]])
  view.unmount()
})

it('refreshes for new assignments and when a shared phone changes driver', async () => {
  api.getConversationDeliveryRoutes.mockResolvedValue({ data: [] })
  const view = render()
  await flushPromises()
  expect(view.text()).toContain('No hay pedidos asignados hoy.')
  updates.changed()
  await flushPromises()
  expect(api.getConversationDeliveryRoutes).toHaveBeenCalledTimes(2)
  await view.setProps({ expectedDeliverymanId: 21 })
  await flushPromises()
  expect(api.getConversationDeliveryRoutes).toHaveBeenLastCalledWith(11, expect.any(AbortSignal), 21)
  view.unmount()
})
