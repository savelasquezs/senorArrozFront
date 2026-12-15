<template>
  <div class="flex h-full min-h-0 flex-col bg-white" data-test="whatsapp-order-panel">
    <Teleport v-if="controlsTarget && active" :to="controlsTarget">
      <label v-if="showEditor" class="inline-flex items-center gap-1.5 text-xs text-gray-500">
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
    <div v-if="showEditor" v-show="!sidebarForm" class="flex shrink-0 justify-end border-b border-gray-200 px-2 py-1">
      <BaseButton size="xs" variant="ghost" :disabled="!editable || finishingAttention || !!session?.checkoutId"
        @click="showCancel = true">Descartar borrador</BaseButton>
    </div>
    <BaseLoading v-if="loading || !ordersReady || !session && syncing" text="Cargando pedido…" />
    <div v-else-if="summaryOrderId || session && !showEditor && !session.orderId && session.status !== 'active'" class="space-y-3 overflow-y-auto p-4">
      <p class="font-semibold text-emerald-800">{{ summaryOrderId ? `Pedido tomado · #${summaryOrderId}` : hasPendingCheckout ? 'Pago en línea pendiente' : 'Sin venta / Cancelado' }}</p>
      <template v-if="summaryOrderId">
        <p v-if="summaryReservationDate" class="text-xs text-gray-600">Entrega: {{ formatDateTimeCompact(summaryReservationDate) }}</p>
        <p v-if="summarySession?.confirmationStatus" class="text-xs text-gray-600">Confirmación por WhatsApp: {{ summarySession.confirmationStatus }}</p>
        <p v-if="summarySession?.confirmationError" class="text-xs text-amber-800">El pedido ya existe. {{ summarySession.confirmationError === 'provider_rejected_retryable' ? 'Puedes reintentar el mensaje.' : 'Revisa el envío antes de repetirlo.' }}</p>
        <WhatsAppOrderQuickActions :key="summaryOrderId" :order-id="summaryOrderId" :active="active"
          show-deliveryman-contact :can-share-deliveryman-contact="canSendChoices"
          @manage="openOrder(summaryOrderId)" @contact-deliveryman="emit('contact-deliveryman', summaryOrderId, $event)" />
        <BaseButton v-if="summarySession?.confirmationStatus === 'failed' && summarySession.confirmationError === 'provider_rejected_retryable'" :disabled="!owned || syncing" variant="outline" @click="run(() => action('retry-message'))">Reintentar mensaje</BaseButton>
      </template>
      <BaseButton :disabled="!owned || syncing || hasPendingCheckout" @click="hasOrderToday ? showNew = true : startNewOrder()">Nuevo pedido</BaseButton>
    </div>
    <div v-else-if="!showEditor" class="space-y-3 p-4">
      <p v-if="!owned" class="text-sm text-gray-500">Toma la conversación para preparar el pedido.</p>
      <BaseButton v-else-if="error" size="sm" variant="outline" @click="run(() => load(true))">Reintentar carga</BaseButton>
      <BaseButton v-else :disabled="syncing" @click="startNewOrder">Nuevo pedido</BaseButton>
    </div>
    <template v-else>
      <fieldset v-if="assistedRoute || eligibleOrigins.length || draft?.whatsAppAssistanceSourceBranchId"
        v-show="!sidebarForm || sidebarForm === 'customer'" :disabled="orderEditorDisabled || sidebarFormSaving"
        class="min-w-0 shrink-0 space-y-2 border-0 border-b px-3 py-2 text-xs">
        <label v-if="!lineSupport" class="block">{{ sidebarForm === 'customer' ? 'Sucursal para consultar barrios' : 'Procedencia del pedido' }}
          <select :value="draft?.whatsAppAssistanceSourceBranchId ?? ''" class="mt-1 block w-full rounded border border-gray-300 bg-white p-1.5"
            @change="changeOrigin(($event.target as HTMLSelectElement).value)">
            <option value="">Esta sucursal</option>
            <option v-for="entry in eligibleOrigins" :key="entry.id" :value="entry.sourceBranchId">{{ entry.sourceName }}</option>
          </select>
        </label>
        <template v-if="assistedRoute">
          <p><strong>{{ sidebarForm === 'customer' ? 'Barrios de ' : '' }}{{ assistedRoute.sourceName }}</strong> · Despacha {{ assistedRoute.receiverDispatches ? assistedRoute.receiverName : assistedRoute.sourceName }}</p>
          <p v-if="assistedRoute.receiverDispatches && assistedRoute.deliverySurcharge && draft?.addressId && draft.type !== 'onsite'">
            Domicilio ajustado {{ pesos.format(draft.deliveryFee + assistedRoute.deliverySurcharge) }} ·
            Descuento sobre productos {{ pesos.format(assistedRoute.deliverySurcharge) }}
          </p>
          <BaseButton v-if="draft && draft.branchId !== dispatchBranch" type="button" size="xs" variant="outline"
            @click="changeDispatch">Actualizar sede de despacho</BaseButton>
        </template>
        <p v-else-if="draft?.whatsAppAssistanceSourceBranchId" role="alert">El apoyo finalizó. Actualiza la procedencia del pedido.</p>
      </fieldset>
      <div v-show="sidebarForm" ref="sidebarFormTarget" class="min-h-0 min-w-0 flex-1" />
      <fieldset v-show="!sidebarForm" :disabled="orderEditorDisabled" class="flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden border-0 p-0 disabled:opacity-65">
        <OrderSidebar class="flex-1 !h-auto" chat-actions :whatsapp-contact="conversation" :assistance-dispatch-locked="!!assistedRoute" :can-send-address-choices="canSendChoices && !sendingChoices"
          @send-address-choices="sendChoices" @draft-message="text => emit('draft-message', conversation.id, text)">
          <template #pickup-notice>
            <p v-if="lineSupport && lineSupport.receiverDispatches && draft?.type === 'onsite'"
              role="alert" class="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-100">
              Recuerda indicarle al cliente que debe recoger en <strong>{{ lineSupport.receiverName }}</strong>, la sede que despacha por {{ lineSupport.sourceName }}.
            </p>
          </template>
        </OrderSidebar>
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
    <BaseDialog v-model="showNew" title="Nuevo pedido" size="sm"><p>El cliente ya tiene el pedido #{{ session?.orderId }} de hoy. ¿Quieres iniciar otro?</p><BaseButton class="mt-3" @click="showNew = false; startNewOrder()">Iniciar nuevo pedido</BaseButton></BaseDialog>
    <BaseDialog v-model="showOrder" :title="`Pedido #${persistedOrder?.id}`" size="6xl">
      <OrderDetailContent v-if="persistedOrder" :flat-order="persistedOrder" nested />
    </BaseDialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, provide, reactive, ref, toRef, watch } from 'vue'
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
import { reservationScheduleKey } from '@/helpers/orderSchedule'
import { isCommercialOrderToday } from '@/utils/whatsappInbox'
import type { WhatsAppCustomerAddressPrefill } from '@/helpers/whatsappAddressComplement'
import type { OrderDetailView } from '@/types/order'
import type { Customer } from '@/types/customer'
import type { WhatsAppCommercialDraft, WhatsAppCommercialOrder, WhatsAppConversation, WhatsAppDraftAddressSuggestion, WhatsAppMessage, WhatsAppProductSuggestion, WhatsAppProductSuggestionState } from '@/types/whatsapp'

const props = defineProps<{ conversation: WhatsAppConversation; businessDay?: string; initialDraft?: Promise<WhatsAppCommercialDraft | null | undefined>; controlsTarget?: HTMLElement | null; saveTarget?: HTMLElement | null; canSendChoices?: boolean; finishingAttention?: boolean; sidebarDrafts?: OrderSidebarDrafts; addressMessageContext?: string }>()
import OrderDetailContent from '@/components/orders/OrderDetailContent.vue'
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
const { editor, session, draft, lineSupport, eligibleOrigins, assistedRoute, loading, syncing, error, saveState, commercialStatus, editable, owned, load, start, flush, action, refreshStatus, reconcile, sendAddressChoices, sendProductChoices, canApplyProductSuggestion, addProductSuggestion, applyReservationSuggestion, resolveDraftAddress } = useWhatsAppCommercialDraft(toRef(props, 'conversation'), props.initialDraft, async () => {
  await orderLookup
  return active.value && ordersReady.value && !ordersError.value && !pendingReservations.value.length
})
const dispatchBranch = computed(() => assistedRoute.value
  ? (assistedRoute.value.receiverDispatches ? assistedRoute.value.receivingBranchId : assistedRoute.value.sourceBranchId) : null)
const pesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })

function changeDispatch() {
  if (dispatchBranch.value) void editor.changeOperationalBranch(dispatchBranch.value, undefined, assistedRoute.value?.sourceBranchId)
}

function changeOrigin(value: string) {
  if (!draft.value) return
  draft.value.whatsAppAssistanceSourceBranchId = value ? Number(value) : null
  changeDispatch()
}

const sidebarFormTarget = ref<HTMLElement | null>(null)
const sidebarForm = ref<OrderSidebarFormKind | null>(null)
const sidebarFormSaving = ref(false)
const discarding = ref(false)
const orderEditorDisabled = computed(() => !editable.value || !!props.finishingAttention || discarding.value)
const customerAddressPrefill = ref<WhatsAppCustomerAddressPrefill | null>(null)
const customerAddressInfo = ref('')
watch(() => session.value?.sessionId, () => { customerAddressInfo.value = '' })
const canAddCustomerAddress = computed(() => editable.value && !orderEditorDisabled.value && !props.conversation.customerId
  && draft.value?.type === 'delivery' && !draft.value.customerId)
provide(orderSidebarFormKey, {
  target: sidebarFormTarget,
  orderId: computed(() => draft.value ? `${props.conversation.id}:${draft.value.tabId}` : null),
  disabled: orderEditorDisabled,
  open: sidebarForm,
  saving: sidebarFormSaving,
  drafts: props.sidebarDrafts ?? reactive(createOrderSidebarDrafts()),
  customerAddressInfo,
  customerAddressPrefill,
  neighborhoodAssistance: computed(() => assistedRoute.value && !orderEditorDisabled.value
    ? { conversationId: props.conversation.id, branchId: assistedRoute.value.sourceBranchId } : null),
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
  applyReservationSuggestion: (messageId: number, suggestion: WhatsAppProductSuggestion) =>
    run(() => applyReservationSuggestion(messageId, suggestion, () => active.value)),
  get addressSuggestion() { return addressContext.value ? addressSuggestion.value : undefined },
  get canEditAddressSuggestion() { return !!addressContext.value && editable.value && !addressBusy.value },
  saveAddressComplement,
  canAddCustomerAddress,
  customerAddressInfo,
  prefillCustomerAddress(prefill: WhatsAppCustomerAddressPrefill) {
    if (!canAddCustomerAddress.value) return false
    customerAddressPrefill.value = { ...prefill }
    return true
  },
})
const productSuggestionState = computed<WhatsAppProductSuggestionState>(() => ({
  conversationId: props.conversation.id,
  branchId: draft.value?.branchId ?? null,
  version: session.value?.version ?? null,
  canApply: canApplyProductSuggestion.value && !props.finishingAttention,
  takenOrderId: owned.value && !loading.value && !syncing.value && !props.finishingAttention ? session.value?.takenOrderId : null,
  scheduledReservation: draft.value?.type === 'reservation' ? reservationScheduleKey(draft.value) : null,
  applied: new Set(draft.value?.orderItems.filter(item => item.whatsAppSuggestionMessageId)
    .map(item => `${item.whatsAppSuggestionMessageId}:${item.productId}`)),
}))
watch(productSuggestionState, value => emit('product-suggestion-state', value), { immediate: true })
const noteText = ref(''), showReload = ref(false), showNew = ref(false), showCancel = ref(false), showOrder = ref(false), showNotes = ref(false)
const persistedOrder = ref<OrderDetailView | null>(null)
let orderDetailRequest = 0
const orders = ref<WhatsAppCommercialOrder[]>([])
const ordersError = ref('')
const ordersReady = ref(false)
let ordersRequest = 0
let orderLookup: Promise<void> | undefined
const businessDay = computed(() => props.businessDay ?? defaultBusinessCalendar.todayYmd())
const hasOrderToday = computed(() => !!session.value?.orderId && isCommercialOrderToday(session.value.orderDate, businessDay.value))
const hasPendingCheckout = computed(() => !!session.value?.checkoutId && !session.value.orderId && session.value.commercialStatus !== 'no_sale')
const pendingReservations = computed(() => orders.value.filter(order => order.isPendingReservation)
  .sort((a, b) => Date.parse(a.reservedFor ?? a.orderDate) - Date.parse(b.reservedFor ?? b.orderDate) || a.orderId - b.orderId))
const openedDraftId = ref<number>()
const showEditor = computed(() => {
  const current = session.value
  const order = current?.order
  return current?.status === 'active' && (!pendingReservations.value.length || openedDraftId.value === current.sessionId
    || !!current.checkoutId || !!current.editor || current.commercialStatus === 'waiting_customer' || saveState.value !== 'saved'
    || !!(order?.orderDetails?.length || order?.addressId || order?.reservedFor || order?.notes))
})
const summaryOrderId = computed(() => {
  if (showEditor.value || hasPendingCheckout.value) return null
  const currentOrderId = session.value?.orderId
  if (currentOrderId && (hasOrderToday.value || pendingReservations.value.some(order => order.orderId === currentOrderId)))
    return currentOrderId
  return pendingReservations.value[0]?.orderId ?? null
})
const summarySession = computed(() => summaryOrderId.value && session.value?.orderId === summaryOrderId.value ? session.value : null)
const summaryReservationDate = computed(() => pendingReservations.value.find(order => order.orderId === summaryOrderId.value)?.reservedFor)
const orderSections = computed(() => {
  const today = orders.value.filter(order => order.orderId !== summaryOrderId.value && isCommercialOrderToday(order.orderDate, businessDay.value))
  const pending = pendingReservations.value.filter(order => order.orderId !== summaryOrderId.value && !isCommercialOrderToday(order.orderDate, businessDay.value))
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
function loadOrders() {
  if (!active.value) return Promise.resolve()
  const request = ++ordersRequest
  ordersError.value = ''
  orderLookup = whatsappApi.getCommercialOrders(props.conversation.id).then(response => {
    if (active.value && request === ordersRequest) orders.value = response.data ?? []
  }).catch(cause => {
    if (active.value && request === ordersRequest)
      ordersError.value = cause instanceof Error ? cause.message : 'No se pudieron cargar los pedidos del chat.'
  }).finally(() => {
    if (active.value && request === ordersRequest) ordersReady.value = true
  })
  return orderLookup
}
async function startNewOrder() {
  await run(start)
  if (session.value?.status === 'active') openedDraftId.value = session.value.sessionId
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
async function openOrder(id: number | null | undefined) {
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
const addressSuggestion = ref<WhatsAppDraftAddressSuggestion>()
const addressBusy = ref(false)
const addressContext = computed(() => {
  const order = draft.value
  if (!active.value || !owned.value || !showEditor.value || props.finishingAttention || !props.addressMessageContext
    || !props.conversation.customerId || order?.customerId !== props.conversation.customerId || order.type !== 'delivery'
    || !order.branchId || session.value?.checkoutId) return ''
  return [session.value?.sessionId, props.conversation.attentionRevision, order.customerId, order.branchId, props.addressMessageContext, order.addressId].join(':')
})
let lastAddressContext = ''
watch([addressContext, editable, saveState, addressBusy], async ([key, canEdit, status, busy]) => {
  if (!key) {
    addressSuggestion.value = undefined
    lastAddressContext = ''
    return
  }
  if (!canEdit || status !== 'saved' || busy || key === lastAddressContext) return
  lastAddressContext = key
  addressSuggestion.value = undefined
  addressBusy.value = true
  try {
    const suggestion = await resolveDraftAddress()
    const nextKey = addressContext.value
    if (nextKey === key || suggestion?.draft && nextKey.slice(0, nextKey.lastIndexOf(':')) === key.slice(0, key.lastIndexOf(':'))
      && draft.value?.addressId === suggestion.draft.order.addressId) {
      addressSuggestion.value = suggestion
      lastAddressContext = nextKey
    }
  } catch (cause) {
    if ((cause as { status?: number }).status === 409) await reconcile(true).catch(() => {})
  } finally {
    addressBusy.value = false
  }
})
async function saveAddressComplement(id: number, text: string) {
  if (id !== addressSuggestion.value?.complementMessageId || !text || !addressContext.value || !editable.value || addressBusy.value) return false
  addressBusy.value = true
  try {
    const suggestion = await resolveDraftAddress({ complementMessageId: id, complement: text })
    if (!suggestion) return false
    addressSuggestion.value = suggestion
    return true
  } finally {
    addressBusy.value = false
  }
}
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
onMounted(() => { void loadOrders(); void run(() => load()) })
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
