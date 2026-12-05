<template>
  <BaseHoverPanel label="Transferencias sin asignar"
    button-class="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 aria-expanded:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:text-emerald-200 dark:hover:bg-emerald-900 dark:aria-expanded:bg-emerald-900"
    panel-class="w-96" @update:open="open = $event">
    <template #trigger>
      <BanknotesIcon class="size-4" aria-hidden="true" /> Transf. sin asignar
    </template>
    <div>
      <header class="sticky top-0 border-b border-slate-100 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div class="flex items-center justify-between gap-2">
          <span class="text-sm font-semibold">Transferencias sin asignar</span>
          <span v-if="result" class="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold tabular-nums text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
            {{ result.totalCount }}
          </span>
        </div>
        <p class="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{{ bankName }} · {{ date.split('-').reverse().join('/') }}</p>
      </header>
      <div v-if="error" role="alert" class="flex items-center justify-between gap-2 px-4 py-3 text-xs text-red-700 dark:text-red-300">
        No se pudieron consultar los abonos.
        <button type="button" class="rounded px-1.5 py-1 font-semibold underline" @click="load(result?.page ?? 1)">Reintentar</button>
      </div>
      <p v-else-if="loading && !result" role="status" class="px-4 py-4 text-xs text-slate-600 dark:text-slate-400">Consultando abonos…</p>
      <p v-else-if="!result?.items.length" role="status" class="px-4 py-4 text-xs text-slate-600 dark:text-slate-400">No quedan abonos sin asignar en esta fecha.</p>
      <template v-else>
        <ul class="divide-y divide-slate-100 px-4 dark:divide-slate-800" :aria-busy="loading">
          <li v-for="item in result.items" :key="item.id" class="flex items-center gap-2.5 py-2.5">
            <time :datetime="item.time" class="rounded-md bg-slate-100 px-1.5 py-1 text-xs font-medium tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">{{ item.time }}</time>
            <div class="min-w-0 flex-1">
              <p class="truncate text-xs font-medium">{{ item.payer || 'Pagador sin identificar' }}</p>
              <p class="text-xs text-slate-600 dark:text-slate-400">{{ formats[item.format] ?? 'Transferencia' }}</p>
            </div>
            <span class="shrink-0 text-xs font-semibold tabular-nums">{{ formatCurrency(item.amount) }}</span>
          </li>
        </ul>
        <div v-if="result.totalPages > 1" class="sticky bottom-0 flex items-center justify-between gap-2 border-t border-slate-100 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900">
          <button type="button" class="rounded-md px-2 py-1.5 font-medium hover:bg-slate-100 disabled:opacity-45 dark:hover:bg-slate-800"
            :disabled="loading || result.page <= 1" @click="load(result.page - 1)">Anterior</button>
          <span role="status" class="text-slate-600 dark:text-slate-400">{{ result.page }} de {{ result.totalPages }}</span>
          <button type="button" class="rounded-md px-2 py-1.5 font-medium hover:bg-slate-100 disabled:opacity-45 dark:hover:bg-slate-800"
            :disabled="loading || result.page >= result.totalPages" @click="load(result.page + 1)">Siguiente</button>
        </div>
      </template>
    </div>
  </BaseHoverPanel>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { BanknotesIcon } from '@heroicons/vue/24/outline'
import BaseHoverPanel from '@/components/ui/BaseHoverPanel.vue'
import { useFormatting } from '@/composables/useFormatting'
import { bankPaymentApi } from '@/services/MainAPI/bankPaymentApi'
import type { UnassignedBankAlert } from '@/types/bank'
import type { PagedResult } from '@/types/common'

const props = defineProps<{ bankId: number; bankName: string; date: string; refreshVersion: number }>()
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
