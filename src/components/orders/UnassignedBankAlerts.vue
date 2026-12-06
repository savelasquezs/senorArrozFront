<template>
  <BaseHoverPanel label="Transferencias sin asignar"
    button-class="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 aria-expanded:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
    panel-class="w-96" @update:open="open = $event">
    <template #trigger>
      <BanknotesIcon class="size-4" aria-hidden="true" /> Transf. sin asignar
    </template>
    <template #default="{ close }">
    <div>
      <header class="sticky top-0 border-b border-slate-100 bg-slate-50 px-4 py-3">
        <div class="flex items-center justify-between gap-2">
          <span class="text-sm font-semibold">Transferencias sin asignar</span>
          <span v-if="result" class="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold tabular-nums text-emerald-800">
            {{ result.totalCount }}
          </span>
        </div>
        <p class="mt-0.5 text-xs text-slate-600">{{ bankName }} · {{ date.split('-').reverse().join('/') }}</p>
      </header>
      <div v-if="error" role="alert" class="flex items-center justify-between gap-2 px-4 py-3 text-xs text-red-700">
        No se pudieron consultar los abonos.
        <button type="button" class="rounded px-1.5 py-1 font-semibold underline" @click="load(result?.page ?? 1)">Reintentar</button>
      </div>
      <p v-else-if="loading && !result" role="status" class="px-4 py-4 text-xs text-slate-600">Consultando abonos…</p>
      <p v-else-if="!result?.items.length" role="status" class="px-4 py-4 text-xs text-slate-600">No quedan abonos sin asignar en esta fecha.</p>
      <template v-else>
        <ul class="divide-y divide-slate-100 px-2 py-1" :aria-busy="loading">
          <li v-for="item in result.items" :key="item.id">
            <button type="button" class="flex w-full items-center gap-2.5 rounded-md px-2 py-2.5 text-left transition-colors hover:bg-emerald-50 aria-pressed:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-emerald-600"
              :aria-pressed="selectedId === item.id"
              :aria-label="'Buscar pedidos pendientes de ' + formatCurrency(item.amount) + ', abono de ' + (item.payer || 'pagador sin identificar') + ' a las ' + item.time"
              @click="emit('select', item); close()">
              <time :datetime="item.time" class="rounded-md bg-slate-100 px-1.5 py-1 text-xs font-medium tabular-nums text-slate-700">{{ item.time }}</time>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-xs font-medium">{{ item.payer || 'Pagador sin identificar' }}</span>
                <span class="block text-xs text-slate-600">{{ formats[item.format] ?? 'Transferencia' }}</span>
              </span>
              <span class="shrink-0 text-xs font-semibold tabular-nums">{{ formatCurrency(item.amount) }}</span>
              <MagnifyingGlassIcon class="size-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
            </button>
          </li>
        </ul>
        <div v-if="result.totalPages > 1" class="sticky bottom-0 flex items-center justify-between gap-2 border-t border-slate-100 bg-white px-3 py-2 text-xs">
          <button type="button" class="rounded-md px-2 py-1.5 font-medium hover:bg-slate-100 disabled:opacity-45"
            :disabled="loading || result.page <= 1" @click="load(result.page - 1)">Anterior</button>
          <span role="status" class="text-slate-600">{{ result.page }} de {{ result.totalPages }}</span>
          <button type="button" class="rounded-md px-2 py-1.5 font-medium hover:bg-slate-100 disabled:opacity-45"
            :disabled="loading || result.page >= result.totalPages" @click="load(result.page + 1)">Siguiente</button>
        </div>
      </template>
    </div>
    </template>
  </BaseHoverPanel>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { BanknotesIcon, MagnifyingGlassIcon } from '@heroicons/vue/24/outline'
import BaseHoverPanel from '@/components/ui/BaseHoverPanel.vue'
import { useFormatting } from '@/composables/useFormatting'
import { bankPaymentApi } from '@/services/MainAPI/bankPaymentApi'
import type { UnassignedBankAlert } from '@/types/bank'
import type { PagedResult } from '@/types/common'

const props = defineProps<{ bankId: number; bankName: string; date: string; refreshVersion: number; selectedId?: number }>()
const emit = defineEmits<{ select: [alert: UnassignedBankAlert] }>()
const { formatCurrency } = useFormatting()
const formats: Record<string, string> = { direct: 'Directa', key: 'Por llave', qr: 'QR' }
const result = ref<PagedResult<UnassignedBankAlert> | null>(null)
const loading = ref(false)
const error = ref(false)
const open = ref(false)
let request: AbortController | undefined

async function load(page: number) {
  request?.abort()
  if (!open.value) return
  const current = new AbortController()
  request = current
  loading.value = true
  error.value = false
  try {
    const response = await bankPaymentApi.getUnassignedAlerts(props.bankId, props.date, page, current.signal)
    if (!current.signal.aborted) result.value = response
  } catch {
    if (!current.signal.aborted) error.value = true
  } finally {
    if (!current.signal.aborted) loading.value = false
  }
}

watch([open, () => props.refreshVersion], ([visible], _, cleanup) => {
  if (visible) void load(result.value?.page ?? 1)
  else result.value = null
  cleanup(() => request?.abort())
})
</script>
