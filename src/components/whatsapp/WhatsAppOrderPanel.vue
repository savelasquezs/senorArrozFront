<template>
  <div class="flex h-full min-h-0 flex-col bg-white" data-test="whatsapp-order-panel">
    <Teleport v-if="controlsTarget && active" :to="controlsTarget">
      <label v-if="session?.status === 'active'" class="inline-flex items-center gap-1.5 text-xs text-gray-500">
        Estado
        <select v-model="commercialStatus" aria-label="Estado comercial" :disabled="!editable" class="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700">
          <option value="in_progress">En proceso</option><option value="waiting_customer">Esperando cliente</option>
        </select>
      </label>
      <BaseButton v-if="session" size="sm" variant="ghost" @click="showNotes = true">Notas internas</BaseButton>
    </Teleport>
    <Teleport v-if="resolvedSaveTarget && active" :to="resolvedSaveTarget">
      <p role="status" :title="saveStatusLabel" class="flex shrink-0 items-center gap-1 whitespace-nowrap px-1"
        :class="saveStatusColor">
        <component :is="saveStatusIcon" class="h-4 w-4 shrink-0" :class="{ 'animate-spin': syncing || saveState === 'saving' }" aria-hidden="true" />
        <span class="chat-save-label max-w-28 truncate">{{ saveStatusLabel }}</span>
      </p>
    </Teleport>
    <div v-if="error || saveState === 'conflict' || saveState === 'error'" v-show="!sidebarForm" class="shrink-0 space-y-2 border-b p-3 text-xs">
      <p v-if="error" role="alert" class="text-red-700">{{ error }}</p>
      <BaseButton v-if="unlinkedAddressCustomer" size="sm" variant="outline"
        @click="emit('link-address-customer', unlinkedAddressCustomer)">Vincular cliente al chat</BaseButton>
      <div v-if="saveState === 'conflict' || saveState === 'error'" class="flex gap-2">
        <BaseButton size="sm" variant="outline" @click="showReload = true">Recargar y revisar</BaseButton>
        <BaseButton v-if="saveState === 'error'" size="sm" variant="outline" @click="run(flush)">Reintentar guardado</BaseButton>
      </div>
    </div>
    <section v-for="section in orderSections" v-show="!sidebarForm" :key="section.title" :aria-label="section.title" class="shrink-0 border-b border-gray-200 px-3 py-2">
      <p class="text-xs font-semibold text-gray-700">{{ section.title }}</p>
      <ul class="flex max-h-24 flex-wrap gap-x-3 overflow-y-auto">
        <li v-for="entry in section.orders" :key="entry.orderId">
          <button type="button" class="rounded py-1 text-xs font-semibold text-emerald-800 hover:underline" @click="openOrder(entry.orderId)">
            Pedido #{{ entry.orderId }}<span v-if="entry.isPendingReservation && entry.reservedFor"> · {{ formatDateTimeCompact(entry.reservedFor) }}</span><span v-if="entry.status === 'cancelled'"> · Cancelado</span><span v-else-if="entry.status === 'awaiting_payment'"> · Pendiente de pago</span>
          </button>
        </li>
      </ul>
    </section>
    <div v-if="ordersError" v-show="!sidebarForm" class="shrink-0 border-b px-3 py-2 text-xs text-red-700">
      <p role="alert">{{ ordersError }}</p>
      <BaseButton size="xs" variant="ghost" @click="loadOrders">Reintentar</BaseButton>
    </div>
    <div v-if="session?.status === 'active'" v-show="!sidebarForm" class="flex shrink-0 justify-end border-b border-gray-200 px-2 py-1">
      <BaseButton size="xs" variant="ghost" :disabled="!editable || finishingAttention || !!session.checkoutId"
        @click="showCancel = true">Descartar borrador</BaseButton>
    </div>
    <BaseLoading v-if="loading || !session && syncing" text="Cargando pedido…" />
    <div v-else-if="!session || session.orderId && !hasOrderToday" class="space-y-3 p-4">
      <p v-if="!owned" class="text-sm text-gray-500">Toma la conversación para preparar el pedido.</p>
      <BaseButton v-else-if="error" size="sm" variant="outline" @click="run(() => load(true))">Reintentar carga</BaseButton>
      <BaseButton v-else-if="session" :disabled="syncing" @click="run(start)">Nuevo pedido</BaseButton>
    </div>
    <div v-else-if="session.status !== 'active'" class="space-y-3 overflow-y-auto p-4">
      <p class="font-semibold text-emerald-800">{{ session.orderId ? `Pedido tomado · #${session.orderId}` : session.checkoutId && session.commercialStatus !== 'no_sale' ? 'Pago en línea pendiente' : 'Sin venta / Cancelado' }}</p>
      <template v-if="session.orderId">
        <p v-if="sessionReservationDate" class="text-xs text-gray-600">Entrega: {{ formatDateTimeCompact(sessionReservationDate) }}</p>
        <p v-if="session.confirmationStatus" class="text-xs text-gray-600">Confirmación por WhatsApp: {{ session.confirmationStatus }}</p>
        <p v-if="session.confirmationError" class="text-xs text-amber-800">El pedido ya existe. {{ session.confirmationError === 'provider_rejected_retryable' ? 'Puedes reintentar el mensaje.' : 'Revisa el envío antes de repetirlo.' }}</p>
        <WhatsAppOrderQuickActions :key="session.orderId" :order-id="session.orderId" :active="active"
          show-deliveryman-contact :can-share-deliveryman-contact="canSendChoices"
          @manage="openOrder()" @contact-deliveryman="emit('contact-deliveryman', session.orderId, $event)" />
        <BaseButton v-if="session.confirmationStatus === 'failed' && session.confirmationError === 'provider_rejected_retryable'" :disabled="!owned || syncing" variant="outline" @click="run(() => action('retry-message'))">Reintentar mensaje</BaseButton>
      </template>
      <BaseButton :disabled="!owned || syncing || !!session.checkoutId && !session.orderId && session.commercialStatus !== 'no_sale'" @click="hasOrderToday ? showNew = true : run(start)">Nuevo pedido</BaseButton>
    </div>
    <template v-else>
      <div v-show="sidebarForm" ref="sidebarFormTarget" class="min-h-0 min-w-0 flex-1" />
      <fieldset v-show="!sidebarForm" :disabled="orderEditorDisabled" class="min-h-0 min-w-0 w-full flex-1 overflow-hidden border-0 p-0 disabled:opacity-65">
        <OrderSidebar chat-actions :whatsapp-contact="conversation" :can-send-address-choices="canSendChoices && !sendingChoices"
          @send-address-choices="sendChoices" @draft-message="text => emit('draft-message', conversation.id, text)" />
      </fieldset>
    </template>
    <BaseDialog v-model="showNotes" title="Notas internas · nunca se envían al cliente" size="md">
      <template v-if="session">
      <ul class="my-2 max-h-28 space-y-2 overflow-y-auto"><li v-for="(note, index) in session.internalNotes" :key="index" class="whitespace-pre-wrap rounded bg-amber-50 p-2">{{ note.text }}</li></ul>
      <form class="flex gap-2" @submit.prevent="saveNote">
        <textarea v-model="noteText" maxlength="4000" :disabled="!owned || syncing" aria-label="Nota interna" class="min-w-0 flex-1 rounded border p-2" />
        <BaseButton size="sm" type="submit" :disabled="!owned || syncing || !noteText.trim()">Guardar nota</BaseButton>
      </form>
      </template>
    </BaseDialog>
    <BaseDialog v-model="showReload" title="Recargar borrador" size="sm"><p>Se descartarán tus cambios locales sin guardar y se cargará la versión compartida.</p><BaseButton class="mt-3" @click="showReload = false; run(() => load(true))">Descartar cambios y recargar</BaseButton></BaseDialog>
    <BaseDialog v-model="showCancel" title="Descartar borrador" size="sm">
      <p class="text-sm text-gray-700">Se cerrará este intento. Los pedidos confirmados seguirán disponibles en el historial.</p>
      <div class="mt-3 flex flex-wrap justify-end gap-2">
        <BaseButton variant="secondary" :disabled="discarding" @click="showCancel = false">Seguir editando</BaseButton>
        <BaseButton variant="danger" :loading="discarding" @click="discardDraft">Descartar borrador</BaseButton>
      </div>
    </BaseDialog>
    <BaseDialog v-model="showNew" title="Nuevo pedido" size="sm"><p>El cliente ya tiene el pedido #{{ session?.orderId }} de hoy. ¿Quieres iniciar otro?</p><BaseButton class="mt-3" @click="showNew = false; run(start)">Iniciar nuevo pedido</BaseButton></BaseDialog>
    <BaseDialog v-model="showOrder" :title="`Pedido #${persistedOrder?.id}`" size="6xl">
      <OrderDetailContent v-if="persistedOrder" :flat-order="persistedOrder" nested />
    </BaseDialog>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onActivated, onBeforeUnmount, onDeactivated, onMounted, provide, reactive, ref, toRef, watch } from 'vue'
import { ArrowPathIcon, CheckCircleIcon, ClockIcon, ExclamationCircleIcon } from '@heroicons/vue/24/outline'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import BaseLoading from '@/components/ui/BaseLoading.vue'
import OrderSidebar from '@/components/orders/OrderSidebar.vue'
import WhatsAppOrderQuickActions from '@/components/whatsapp/WhatsAppOrderQuickActions.vue'
import { useWhatsAppCommercialDraft } from '@/composables/useWhatsAppCommercialDraft'
import { formatDateTimeCompact } from '@/composables/useFormatting'
import { createOrderSidebarDrafts, orderSidebarFormKey, type OrderSidebarDrafts, type OrderSidebarFormKind } from '@/composables/useOrderEditor'
import { orderApi } from '@/services/MainAPI/orderApi'
import { whatsappApi } from '@/services/MainAPI/whatsappApi'
import { useOrdersDataStore } from '@/store/ordersData'
import { defaultBusinessCalendar } from '@/utils/datetime'
import { isCommercialOrderToday } from '@/utils/whatsappInbox'
import type { OrderDetailView } from '@/types/order'
import type { Customer } from '@/types/customer'
import type { WhatsAppCommercialDraft, WhatsAppCommercialOrder, WhatsAppConversation, WhatsAppMessage, WhatsAppProductSuggestion, WhatsAppProductSuggestionState } from '@/types/whatsapp'

const props = defineProps<{ conversation: WhatsAppConversation; businessDay?: string; initialDraft?: Promise<WhatsAppCommercialDraft | null | undefined>; controlsTarget?: HTMLElement | null; saveTarget?: HTMLElement | null; canSendChoices?: boolean; finishingAttention?: boolean; sidebarDrafts?: OrderSidebarDrafts }>()
const OrderDetailContent = defineAsyncComponent(() => import('@/components/orders/OrderDetailContent.vue'))
const ordersDataStore = useOrdersDataStore()
const emit = defineEmits<{
  change: [draft: WhatsAppCommercialDraft]
  'draft-message': [conversationId: number, text: string]
  'contact-deliveryman': [orderId: number, action: 'open' | 'share']
  'addresses-sent': [conversationId: number, messages: WhatsAppMessage[]]
  'link-address-customer': [customer: Customer]
  'product-suggestion-state': [state: WhatsAppProductSuggestionState]
  'view-chat': []
}>()
const { editor, session, draft, loading, syncing, error, saveState, commercialStatus, editable, owned, load, start, flush, action, refreshStatus, reconcile, sendAddressChoices, sendProductChoices, canApplyProductSuggestion, addProductSuggestion } = useWhatsAppCommercialDraft(toRef(props, 'conversation'), props.initialDraft)
const sidebarFormTarget = ref<HTMLElement | null>(null)
const sidebarForm = ref<OrderSidebarFormKind | null>(null)
const sidebarFormSaving = ref(false)
const discarding = ref(false)
const orderEditorDisabled = computed(() => !editable.value || !!props.finishingAttention || discarding.value)
provide(orderSidebarFormKey, {
  target: sidebarFormTarget,
  orderId: computed(() => draft.value ? `${props.conversation.id}:${draft.value.tabId}` : null),
  disabled: orderEditorDisabled,
  open: sidebarForm,
  saving: sidebarFormSaving,
  drafts: props.sidebarDrafts ?? reactive(createOrderSidebarDrafts()),
  viewChat: () => emit('view-chat'),
})
const hasDraftProducts = computed(() => session.value?.status === 'active' && !!draft.value?.orderItems.length)
defineExpose({
  sidebarForm,
  hasDraftProducts,
  hasRelatedOrder: (orderId: number, customerId?: number | null) => session.value?.orderId === orderId
    || orders.value.some(order => order.orderId === orderId) || (customerId != null && draft.value?.customerId === customerId),
  showManagedOrder,
  async saveBeforeFinishing() {
    if (sidebarFormSaving.value) throw new Error('Espera a que termine de guardar el cliente o la dirección.')
    if (loading.value || syncing.value) throw new Error('Espera a que termine de cargar el pedido.')
    await flush()
    if (saveState.value !== 'saved') throw new Error('Guarda o revisa los cambios del borrador antes de continuar.')
  },
  reconcile: () => Promise.all([run(() => reconcile(true)), loadOrders()]), loadOrders, sendProductChoices,
  applyProductSuggestion: (messageId: number, suggestion: WhatsAppProductSuggestion) =>
    run(() => addProductSuggestion(messageId, suggestion, () => active.value)),
})
const productSuggestionState = computed<WhatsAppProductSuggestionState>(() => ({
  conversationId: props.conversation.id,
  branchId: draft.value?.branchId ?? null,
  version: session.value?.version ?? null,
  canApply: canApplyProductSuggestion.value && !props.finishingAttention,
  applied: new Set(draft.value?.orderItems.filter(item => item.whatsAppSuggestionMessageId)
    .map(item => `${item.whatsAppSuggestionMessageId}:${item.productId}`)),
}))
watch(productSuggestionState, value => emit('product-suggestion-state', value), { immediate: true })
const noteText = ref(''), showReload = ref(false), showNew = ref(false), showCancel = ref(false), showOrder = ref(false), showNotes = ref(false)
const persistedOrder = ref<OrderDetailView | null>(null)
let orderDetailRequest = 0
const orders = ref<WhatsAppCommercialOrder[]>([])
const ordersError = ref('')
let ordersRequest = 0
const businessDay = computed(() => props.businessDay ?? defaultBusinessCalendar.todayYmd())
const hasOrderToday = computed(() => !!session.value?.orderId && isCommercialOrderToday(session.value.orderDate, businessDay.value))
const sessionReservationDate = computed(() => orders.value.find(entry =>
  entry.orderId === session.value?.orderId && entry.isPendingReservation)?.reservedFor)
const orderSections = computed(() => {
  const today: WhatsAppCommercialOrder[] = []
  const pending: WhatsAppCommercialOrder[] = []
  for (const entry of orders.value) {
    if (isCommercialOrderToday(entry.orderDate, businessDay.value)) {
      if (entry.orderId !== session.value?.orderId || !hasOrderToday.value) today.push(entry)
    } else if (entry.isPendingReservation) {
      pending.push(entry)
    }
  }
  pending.sort((a, b) => Date.parse(a.reservedFor ?? a.orderDate) - Date.parse(b.reservedFor ?? b.orderDate)
    || a.orderId - b.orderId)
  return [{ title: 'Pedidos de hoy', orders: today }, { title: 'Reservas pendientes', orders: pending }]
    .filter(section => section.orders.length)
})
const sendingChoices = ref(false)
const addressLinkRequired = ref(false)
const unlinkedAddressCustomer = computed(() => addressLinkRequired.value && editable.value
  && props.conversation.customerId !== draft.value?.customerId
  ? editor.customers.find(customer => customer.id === draft.value?.customerId) : undefined)
watch(() => [props.conversation.customerId, draft.value?.customerId], ([linked, selected]) => {
  if (addressLinkRequired.value && linked && linked === selected) {
    addressLinkRequired.value = false
    error.value = ''
  }
})
const saveLabels = { saved: 'Guardado', pending: 'Cambios pendientes', saving: 'Guardando…', conflict: 'Conflicto: revisa la versión compartida', error: 'No se pudo guardar' }
const resolvedSaveTarget = computed(() => props.saveTarget || props.controlsTarget)
const saveStatusLabel = computed(() => syncing.value ? 'Actualizando pedido…' : saveLabels[saveState.value])
const saveStatusIcon = computed(() => syncing.value ? ArrowPathIcon : {
  saved: CheckCircleIcon, pending: ClockIcon, saving: ArrowPathIcon, conflict: ExclamationCircleIcon, error: ExclamationCircleIcon,
}[saveState.value])
const saveStatusColor = computed(() => {
  if (syncing.value) return 'text-slate-500'
  if (saveState.value === 'saved') return 'text-emerald-700'
  if (saveState.value === 'conflict' || saveState.value === 'error') return 'text-red-700'
  return 'text-amber-700'
})
async function run(operation: () => Promise<unknown>) {
  try { await operation() } catch (cause) { error.value = cause instanceof Error ? cause.message : 'No se pudo completar la operación.' }
}
async function sendChoices() {
  if (!props.canSendChoices || !editable.value || sendingChoices.value) return
  sendingChoices.value = true
  error.value = ''
  addressLinkRequired.value = false
  const id = props.conversation.id
  try {
    emit('addresses-sent', id, await sendAddressChoices())
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'No se pudieron enviar las direcciones.'
    addressLinkRequired.value = true
  } finally { sendingChoices.value = false }
}
async function saveNote() { await run(async () => { await action('note', noteText.value); noteText.value = '' }) }
async function loadOrders() {
  if (!active.value) return
  const request = ++ordersRequest
  ordersError.value = ''
  try {
    const response = await whatsappApi.getCommercialOrders(props.conversation.id)
    if (active.value && request === ordersRequest) orders.value = response.data ?? []
  } catch (cause) {
    if (active.value && request === ordersRequest)
      ordersError.value = cause instanceof Error ? cause.message : 'No se pudieron cargar los pedidos del chat.'
  }
}
async function discardDraft() {
  if (discarding.value || !editable.value || session.value?.checkoutId) return
  discarding.value = true
  await run(async () => {
    await action('cancel')
    showCancel.value = false
  })
  discarding.value = false
  if (error.value) showCancel.value = false
}
async function openOrder(id: number | null | undefined = session.value?.orderId) {
  if (id) await run(() => showManagedOrder(id))
}
async function showManagedOrder(id: number) {
  const request = ++orderDetailRequest
  const order = await orderApi.fetchDetail(id)
  if (!active.value || request !== orderDetailRequest || order.id !== id) return
  ordersDataStore.setCurrent(order)
  persistedOrder.value = order
  showOrder.value = true
}
let statusTimer: ReturnType<typeof setInterval> | undefined
let statusRunning = false
const active = ref(true)
watch(() => [session.value?.sessionId, session.value?.confirmationStatus, active.value] as const, () => {
  clearInterval(statusTimer)
  statusTimer = undefined
  if (!active.value || !session.value?.orderId || !['pending', 'processing'].includes(session.value.confirmationStatus || '')) return
  statusTimer = setInterval(async () => {
    if (statusRunning || document.hidden || !navigator.onLine) return
    statusRunning = true
    try { await refreshStatus() } catch {} finally { statusRunning = false }
  }, 5000)
})
watch(session, value => { if (value) emit('change', value) })
watch(() => [props.conversation.customerId, session.value?.orderId] as const, ([customerId, orderId], [previousCustomer, previousOrder]) => {
  if (active.value && (customerId !== previousCustomer || (orderId && orderId !== previousOrder))) void loadOrders()
})
watch(businessDay, () => {
  showNew.value = false
  if (active.value) { void run(reconcile); void loadOrders() }
})
onMounted(() => { void run(() => load()); void loadOrders() })
let activatedOnce = false
onActivated(() => {
  active.value = true
  emit('product-suggestion-state', productSuggestionState.value)
  if (activatedOnce) { void run(reconcile); void loadOrders() }
  activatedOnce = true
})
onDeactivated(() => {
  active.value = false
  orderDetailRequest++
  ordersRequest++
  showReload.value = false; showNew.value = false; showCancel.value = false; showOrder.value = false; showNotes.value = false
  void run(flush)
})
onBeforeUnmount(() => {
  active.value = false
  clearInterval(statusTimer)
})
</script>
