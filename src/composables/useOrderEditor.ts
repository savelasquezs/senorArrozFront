import { getCurrentInstance, inject, provide, type InjectionKey, type Ref } from 'vue'
import { defineOrderDraftStore, useOrdersDraftsStore } from '@/store/ordersDrafts'
import type { CustomerAddressFormData, CustomerCreationDraft } from '@/types/customer'
import type { DraftOrder, Order } from '@/types/order'
import type { WhatsAppCustomerAddressPrefill } from '@/helpers/whatsappAddressComplement'

type EditorStore = ReturnType<typeof useOrdersDraftsStore>
interface OrderEditorContext {
  store: EditorStore
  draftId: string
  submit: (draft: DraftOrder) => Promise<Order>
}
const editorKey: InjectionKey<OrderEditorContext> = Symbol('order-editor')

export type OrderSidebarFormKind = 'address' | 'customer'
export interface OrderSidebarDrafts {
  addresses: Map<string, CustomerAddressFormData>
  customers: Map<string, CustomerCreationDraft>
}
export const orderSidebarFormKey: InjectionKey<{
  target: Readonly<Ref<HTMLElement | null>>
  orderId: Readonly<Ref<string | null>>
  disabled: Readonly<Ref<boolean>>
  open: Ref<OrderSidebarFormKind | null>
  saving: Ref<boolean>
  drafts: OrderSidebarDrafts
  customerAddressInfo?: Ref<string>
  neighborhoodAssistance?: Readonly<Ref<{ conversationId: number; branchId: number } | null>>
  customerAddressPrefill?: Ref<WhatsAppCustomerAddressPrefill | null>
  viewChat: () => void
}> = Symbol('order-sidebar-form')

export function createOrderSidebarDrafts(): OrderSidebarDrafts {
  return { addresses: new Map(), customers: new Map() }
}

export function useOrderEditorContext() {
  return getCurrentInstance() ? inject(editorKey, null) : null
}

export function useOrderEditorStore(): EditorStore {
  return useOrderEditorContext()?.store ?? useOrdersDraftsStore()
}

export function provideOrderEditor(draftId: string, submit: OrderEditorContext['submit']) {
  const store = defineOrderDraftStore(`order-editor:${draftId}`, false)()
  store.maxTabs = Number.MAX_SAFE_INTEGER
  provide(editorKey, { store, draftId, submit })
  return store
}
