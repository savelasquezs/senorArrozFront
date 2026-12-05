<template>
  <BaseDialog :model-value="!!payment" title="Revisar transferencia" size="lg"
    :dismissible="!confirming" @update:model-value="value => { if (!value) emit('close') }">
    <div v-if="payment" class="space-y-3">
      <p class="text-sm font-medium">Pedido #{{ orderId }} · {{ formatCurrency(payment.amount) }}</p>
      <p v-if="loading && !detail" role="status" class="text-sm">Consultando evidencia bancaria…</p>
      <p v-if="error" role="alert" class="text-sm text-red-700 dark:text-red-300">{{ error }}</p>
      <template v-if="detail">
        <p role="status" class="text-sm">{{ statusLabel }}</p>
        <p v-if="detail.receiptSource === 'courier'" class="text-sm">Comprobante del domiciliario</p>
        <div v-if="chatUrl || courierChatUrl || canLink" class="flex flex-wrap gap-2">
          <a v-if="chatUrl" :href="chatUrl" target="_blank" rel="noopener"
            class="inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2 text-sm focus-visible:outline focus-visible:outline-2">
            <ChatBubbleLeftRightIcon class="size-4" aria-hidden="true" /> Abrir chat
          </a>
          <a v-if="courierChatUrl" :href="courierChatUrl" target="_blank" rel="noopener"
            class="inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2 text-sm focus-visible:outline focus-visible:outline-2">
            <ChatBubbleLeftRightIcon class="size-4" aria-hidden="true" />
            {{ canLink ? 'Abrir chat del domiciliario y vincular' : 'Abrir chat del domiciliario' }}
          </a>
          <a v-if="canLink" :href="linkUrl" target="_blank" rel="noopener"
            class="inline-flex min-h-9 items-center rounded-md border px-2 text-sm focus-visible:outline focus-visible:outline-2">
            {{ detail.messageId ? 'Cambiar comprobante' : 'Vincular comprobante' }}
          </a>
        </div>
        <dl v-if="detail.receipt" class="grid grid-cols-2 gap-2 rounded-lg border p-3 text-sm sm:grid-cols-4">
          <div><dt>Valor del comprobante</dt><dd>{{ detail.receipt.amount != null ? formatCurrency(detail.receipt.amount) : 'Sin lectura' }}</dd></div>
          <div><dt>Fecha y hora</dt><dd>{{ [detail.receipt.date, detail.receipt.time].filter(Boolean).join(' · ') || 'Sin lectura' }}</dd></div>
          <div><dt>Referencia</dt><dd class="break-all">{{ detail.receipt.reference || 'Sin lectura' }}</dd></div>
          <div><dt>Destino</dt><dd class="break-all">{{ receiptDestination }}</dd></div>
        </dl>
        <fieldset v-if="detail.candidates.length" class="space-y-2">
          <legend class="mb-1 text-sm font-semibold">Abonos con el mismo valor</legend>
          <label v-for="candidate in detail.candidates" :key="candidate.id"
            class="flex items-start gap-2 rounded-md border p-2 text-sm" :class="{ 'opacity-70': !candidate.available }">
            <input v-if="!detail.isVerified" v-model="selected" type="radio" :value="candidate.id"
              name="bank-reconciliation-candidate" :disabled="!candidate.available || confirming" class="mt-1">
            <span>
              <span class="block font-medium">{{ formatCurrency(candidate.amount) }} · {{ candidate.date }} · {{ candidate.time }}</span>
              <span class="block">
                {{ [candidate.exactReference && 'Referencia exacta', candidate.exactMinute && 'Mismo minuto',
                  candidate.nameMatch && 'Nombre similar', !candidate.available && 'No disponible'].filter(Boolean).join(' · ') || 'Mismo importe' }}
              </span>
              <span v-if="candidate.reference" class="break-all">Referencia {{ candidate.reference }}</span>
            </span>
          </label>
        </fieldset>
        <div v-if="canReverifyManually" class="space-y-2 rounded-md border p-3 text-sm">
          <p>Este pago se desverificó y está pendiente de una nueva confirmación.</p>
          <label class="flex min-h-11 items-center gap-2">
            <input v-model="checkedInBank" type="checkbox" :disabled="confirming">
            Revisé el abono en el banco.
          </label>
        </div>
      </template>
    </div>
    <template #footer>
      <BaseButton variant="secondary" :disabled="confirming" @click="emit('close')">Cerrar</BaseButton>
      <BaseButton v-if="error && !detail" variant="outline" :loading="loading" @click="refresh">Reintentar</BaseButton>
      <BaseButton v-if="detail?.candidates.length && !detail.isVerified" :loading="confirming"
        :disabled="!canConfirm" @click="confirm">Confirmar abono</BaseButton>
      <BaseButton v-if="canReverifyManually" variant="outline" :disabled="!checkedInBank || confirming"
        @click="reverifyManually">Verificar manualmente</BaseButton>
    </template>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ChatBubbleLeftRightIcon } from '@heroicons/vue/24/outline'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import { useFormatting } from '@/composables/useFormatting'
import { bankPaymentApi } from '@/services/MainAPI/bankPaymentApi'
import type { OrderMutationSnapshot } from '@/services/MainAPI/orderMutation'
import type { BankReconciliationDetail } from '@/types/bank'
import type { OrderBankPaymentDetail } from '@/types/order'

const props = defineProps<{
  payment: OrderBankPaymentDetail | null
  orderId?: number
  orderSnapshot?: OrderMutationSnapshot
  refreshVersion: number
}>()
const emit = defineEmits<{ close: []; confirmed: [] }>()
const { formatCurrency } = useFormatting()
const router = useRouter()

const detail = ref<BankReconciliationDetail | null>(null)
const selected = ref<number>()
const error = ref('')
const loading = ref(false)
const confirming = ref(false)
const checkedInBank = ref(false)
let revision = 0

const statusMessages: Record<string, string> = {
  unavailable: 'La conciliación no está disponible para este banco.',
  missingReceipt: 'Vincula el comprobante del cliente o del domiciliario.',
  pending: 'El comprobante está pendiente de lectura.',
  waitingAlert: 'Todavía no hay una alerta bancaria con ese importe y fecha.',
  unreadable: 'No se pudieron leer los datos del comprobante.',
  receiptReview: 'Revisa el estado de la operación que muestra el comprobante.',
  courierReview: 'Revisa el chat del domiciliario y vincula la imagen del pedido. Pide más dígitos si hay varios pedidos posibles.',
  proposed: 'Abono listo para confirmar.',
  review: 'Revisa los candidatos con el mismo importe.',
  conflict: 'Hay evidencia en conflicto. Requiere revisión.',
  duplicateReceipt: 'El comprobante ya se utilizó en otro pago.',
  paymentChanged: 'El pago cambió después de la revisión. Requiere validación administrativa.',
  ineligible: 'Este pago queda en revisión manual.',
  manual: 'Verificado manualmente.',
}
const ruleLabels: Record<string, string> = {
  amountMinute: 'importe y minuto exactos',
  reference: 'referencia bancaria',
  amountOneMinute: 'diferencia de un minuto',
  amountPayerMinutes: 'pagador coincidente con diferencia de dos a tres minutos',
  amountSourceMinutes: 'cuenta de origen coincidente con diferencia de cuatro a cinco minutos',
}
const receiptDestination = computed(() => {
  const receipt = detail.value?.receipt
  if (receipt?.destinationKey) {
    return /^\d+$/.test(receipt.destinationKey) ? `Código ${receipt.destinationKey}` : `Llave @${receipt.destinationKey.replace(/^@/, '')}`
  }
  const digits = receipt?.destinationLastFour
  return digits && digits !== '?' ? `••${digits}` : 'Sin lectura'
})
const statusLabel = computed(() => {
  const value = detail.value
  if (value?.status === 'amountMismatch' && value.receipt?.amount != null && props.payment)
    return `El comprobante muestra ${formatCurrency(value.receipt.amount)} y el pago registrado es de ${formatCurrency(props.payment.amount)}. Revisa si vinculaste la imagen correcta.`
  const ruleLabel = value?.rule ? ruleLabels[value.rule] : undefined
  if (value?.status === 'verified') return ruleLabel ? `Verificado por ${ruleLabel}.` : 'Abono confirmado manualmente.'
  if (value?.status === 'proposed' && ruleLabel) return `Abono listo para confirmar por ${ruleLabel}.`
  return statusMessages[value?.status ?? ''] ?? ''
})
const addressChat = (paymentId?: number, conversationId = detail.value?.conversationId) => {
  if (!props.orderId) return ''
  const query = {
    ...(conversationId ? { conversationId: String(conversationId) } :
      { orderId: String(props.orderId) }),
    ...(paymentId ? { reconciliationPaymentId: String(paymentId), reconciliationOrderId: String(props.orderId) } : {}),
  }
  return router.resolve({ name: 'WhatsApp', query }).href
}
const chatUrl = computed(() => detail.value?.conversationId ? addressChat() : '')
const linkUrl = computed(() => addressChat(props.payment?.id))
const canLink = computed(() => detail.value?.enabled && !detail.value.isVerified &&
  !['ineligible', 'paymentChanged'].includes(detail.value.status))
const courierChatUrl = computed(() => {
  const id = detail.value?.courierConversationId
  return id && (id !== detail.value?.conversationId || !chatUrl.value)
    ? addressChat(canLink.value ? props.payment?.id : undefined, id) : ''
})
const canConfirm = computed(() => detail.value?.candidates.some(x => x.id === selected.value && x.available))
const canReverifyManually = computed(() => !!props.orderSnapshot && detail.value?.requiresManualConfirmation === true &&
  !detail.value.isVerified && !['paymentChanged', 'ineligible'].includes(detail.value.status))

async function reverifyManually() {
  if (!props.payment || !canReverifyManually.value || !checkedInBank.value || confirming.value) return
  confirming.value = true
  try {
    await bankPaymentApi.verifyBankPayment(props.payment.id, undefined, props.orderSnapshot)
    checkedInBank.value = false
    emit('confirmed')
    await refresh()
  } catch (failure) {
    error.value = failure instanceof Error ? failure.message : 'No se pudo verificar el pago.'
  } finally {
    confirming.value = false
  }
}

async function refresh() {
  const id = props.payment?.id
  const request = ++revision
  if (!id) return
  error.value = ''
  loading.value = true
  try {
    const result = await bankPaymentApi.getReconciliation(id)
    if (request !== revision) return
    detail.value = result
    if (!result.candidates.some(x => x.id === selected.value && x.available)) selected.value = undefined
  } catch (failure) {
    if (request === revision) error.value = failure instanceof Error ? failure.message : 'No se pudo consultar el pago.'
  } finally {
    if (request === revision) loading.value = false
  }
}

async function confirm() {
  if (!props.payment || selected.value == null || !canConfirm.value || confirming.value) return
  confirming.value = true
  try {
    await bankPaymentApi.confirmReconciliation(props.payment.id, selected.value)
    emit('confirmed')
    await refresh()
  } catch (failure) {
    error.value = failure instanceof Error ? failure.message : 'No se pudo confirmar el abono.'
  } finally {
    confirming.value = false
  }
}

watch(() => props.payment?.id, id => {
  ++revision
  loading.value = false
  selected.value = undefined
  checkedInBank.value = false
  detail.value = null
  error.value = ''
  if (id) void refresh()
}, { immediate: true })
watch(() => props.refreshVersion, () => { if (props.payment && !confirming.value) void refresh() })
</script>
