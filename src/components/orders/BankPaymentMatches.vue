<template>
  <BaseHoverPanel :label="`Buscar abonos del pedido #${payment.orderId}`"
    button-class="inline-grid size-6 shrink-0 place-items-center rounded-md bg-blue-50 text-blue-700 transition-colors hover:bg-blue-100 aria-expanded:bg-blue-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:bg-blue-950 dark:text-blue-300 dark:hover:bg-blue-900 dark:aria-expanded:bg-blue-900"
    panel-class="w-80" @update:open="open = $event">
    <template #trigger><MagnifyingGlassIcon class="size-3.5" aria-hidden="true" /></template>
    <template #default="{ close }">
    <div class="border-b border-slate-100 px-3.5 py-2.5 dark:border-slate-800">
      <p class="text-xs font-semibold">Abonos del mismo valor</p>
      <p class="mt-0.5 text-xs text-slate-600 dark:text-slate-400">Pedido #{{ payment.orderId }} · {{ formatCurrency(payment.amount) }}</p>
    </div>
    <div class="p-1.5">
      <button v-if="error" type="button" class="w-full rounded-md px-2 py-1.5 text-left text-xs text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950"
        @click="load">Reintentar consulta</button>
      <p v-else-if="loading" role="status" class="px-2 py-2 text-xs text-slate-600 dark:text-slate-400">Buscando abonos…</p>
      <p v-else-if="!candidates.length" role="status" class="px-2 py-2 text-xs text-slate-600 dark:text-slate-400">Sin abonos libres de este valor.</p>
      <button v-for="candidate in candidates" :key="candidate.id" type="button" :disabled="savingId != null || loading"
        class="group flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-xs hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-65 dark:hover:bg-emerald-950"
        @click="assign(candidate.id, close)">
        <span class="min-w-0">
          <span class="block font-medium tabular-nums">{{ candidate.date.split('-').reverse().join('/') }} · {{ candidate.time }}</span>
          <span v-if="candidate.payer" class="block truncate text-slate-600 dark:text-slate-400">{{ candidate.payer }}</span>
        </span>
        <span class="inline-flex shrink-0 items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckIcon class="size-3.5" aria-hidden="true" />
          {{ savingId === candidate.id ? 'Verificando…' : 'Asignar y verificar' }}
        </span>
      </button>
    </div>
    </template>
  </BaseHoverPanel>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CheckIcon, MagnifyingGlassIcon } from '@heroicons/vue/24/outline'
import BaseHoverPanel from '@/components/ui/BaseHoverPanel.vue'
import { useFormatting } from '@/composables/useFormatting'
import { useToast } from '@/composables/useToast'
import { bankPaymentApi } from '@/services/MainAPI/bankPaymentApi'
import type { BankReconciliationDetail } from '@/types/bank'
import type { OrderBankPaymentDetail } from '@/types/order'

const props = defineProps<{ payment: OrderBankPaymentDetail; refreshVersion: number }>()
const emit = defineEmits<{ confirmed: [] }>()
const { formatCurrency } = useFormatting()
const toast = useToast()
const detail = ref<BankReconciliationDetail | null>(null)
const loading = ref(false)
const error = ref(false)
const savingId = ref<number>()
const open = ref(false)
const candidates = computed(() => detail.value?.isVerified ? [] :
  detail.value?.candidates.filter(candidate => candidate.available && candidate.amount === props.payment.amount) ?? [])
let request: AbortController | undefined

async function load() {
  request?.abort()
  if (!open.value) return
  const current = new AbortController()
  request = current
  detail.value = null
  error.value = false
  loading.value = true
  try {
    const result = await bankPaymentApi.getReconciliation(props.payment.id, current.signal)
    if (!current.signal.aborted) detail.value = result
  } catch {
    if (!current.signal.aborted) error.value = true
  } finally {
    if (!current.signal.aborted) loading.value = false
  }
}

async function assign(alertId: number, close: () => void) {
  if (savingId.value != null || loading.value || !candidates.value.some(candidate => candidate.id === alertId)) return
  savingId.value = alertId
  try {
    await bankPaymentApi.confirmReconciliation(props.payment.id, alertId)
    close()
    toast.success('Pago verificado', 5000)
    emit('confirmed')
  } catch (failure) {
    toast.error(failure instanceof Error ? failure.message : 'No se pudo asignar el abono.')
    await load()
  } finally {
    savingId.value = undefined
  }
}

watch([open, () => props.payment.id, () => props.refreshVersion], (_, __, cleanup) => {
  if (savingId.value == null) void load()
  cleanup(() => request?.abort())
})
</script>
