<template>
  <BaseDialog :model-value="true" title="Abonos sin asignar" size="lg"
    @update:model-value="visible => { if (!visible) emit('close') }">
    <p class="mb-3 text-sm">{{ bankName }} · {{ date.split('-').reverse().join('/') }}</p>
    <p v-if="error" role="alert" class="text-sm text-red-700 dark:text-red-300">{{ error }}</p>
    <p v-else-if="loading && !result" role="status" class="text-sm">Consultando abonos…</p>
    <p v-else-if="!result?.items.length" role="status" class="text-sm">No quedan abonos sin asignar en esa fecha.</p>
    <div v-else class="overflow-x-auto" :aria-busy="loading">
      <table class="w-full text-left text-sm">
        <thead>
          <tr class="border-b">
            <th scope="col" class="p-2">Hora de operación</th>
            <th scope="col" class="p-2 text-right">Valor</th>
            <th scope="col" class="p-2">Pagador</th>
            <th scope="col" class="p-2">Tipo</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in result.items" :key="item.id" class="border-b last:border-0">
            <td class="p-2 tabular-nums">{{ item.time }}</td>
            <td class="p-2 text-right font-medium tabular-nums">{{ formatCurrency(item.amount) }}</td>
            <td class="p-2">{{ item.payer || '—' }}</td>
            <td class="p-2">{{ formats[item.format] ?? 'Transferencia' }}</td>
          </tr>
        </tbody>
      </table>
      <div v-if="result.totalPages > 1" class="mt-3 flex flex-wrap items-center gap-2">
        <BaseButton size="sm" variant="outline" :disabled="loading || result.page <= 1"
          @click="load(result.page - 1)">Anterior</BaseButton>
        <span role="status" class="text-sm">Página {{ result.page }} de {{ result.totalPages }}</span>
        <BaseButton size="sm" variant="outline" :disabled="loading || result.page >= result.totalPages"
          @click="load(result.page + 1)">Siguiente</BaseButton>
      </div>
    </div>
    <template #footer>
      <BaseButton variant="secondary" @click="emit('close')">Cerrar</BaseButton>
      <BaseButton v-if="error" variant="outline" :loading="loading" @click="load(result?.page ?? 1)">Reintentar</BaseButton>
    </template>
  </BaseDialog>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import { useFormatting } from '@/composables/useFormatting'
import { bankPaymentApi } from '@/services/MainAPI/bankPaymentApi'
import type { UnassignedBankAlert } from '@/types/bank'
import type { PagedResult } from '@/types/common'

const props = defineProps<{ bankId: number; bankName: string; date: string; refreshVersion: number }>()
const emit = defineEmits<{ close: [] }>()
const { formatCurrency } = useFormatting()
const formats: Record<string, string> = { direct: 'Directa', key: 'Por llave', qr: 'QR' }
const result = ref<PagedResult<UnassignedBankAlert> | null>(null)
const loading = ref(false)
const error = ref('')
let request: AbortController | undefined

async function load(page: number) {
  request?.abort()
  const current = new AbortController()
  request = current
  loading.value = true
  error.value = ''
  try {
    const response = await bankPaymentApi.getUnassignedAlerts(props.bankId, props.date, page, current.signal)
    if (request === current) result.value = response
  } catch {
    if (request === current) error.value = 'No se pudieron consultar los abonos sin asignar.'
  } finally {
    if (request === current) loading.value = false
  }
}

watch(() => props.refreshVersion, () => void load(result.value?.page ?? 1), { immediate: true })
onBeforeUnmount(() => {
  request?.abort()
  request = undefined
})
</script>
