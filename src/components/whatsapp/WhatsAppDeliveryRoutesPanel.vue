<template>
  <section class="min-h-0 flex-1 overflow-y-auto p-3" aria-label="Pedidos del domiciliario">
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-sm font-semibold">Pedidos del día</h2>
      <BaseButton size="xs" variant="outline" :loading="loading" @click="refresh">Actualizar</BaseButton>
    </div>
    <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>
    <p v-else-if="!loading && !orders.length" class="text-sm text-gray-500">No hay pedidos asignados hoy.</p>
    <ul v-if="orders.length" class="divide-y divide-gray-200 rounded-lg border border-gray-200 px-2">
      <li v-for="order in orders" :key="order.orderId" class="py-3">
        <p class="mb-2 text-xs text-gray-500">Ruta #{{ order.routeId }} · {{ formatDateTimeCompact(order.at) }}</p>
        <WhatsAppOrderQuickActions :order-id="order.orderId" :initial-status="order.status" :route-id="order.routeId"
          @manage="emit('manage', order.orderId)" @contact-customer="emit('contact-customer', order.orderId)" />
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import WhatsAppOrderQuickActions from '@/components/whatsapp/WhatsAppOrderQuickActions.vue'
import { formatDateTimeCompact } from '@/composables/useFormatting'
import { useOrderManagementUpdates } from '@/composables/useOrderManagementUpdates'
import { whatsappApi } from '@/services/MainAPI/whatsappApi'
import type { WhatsAppRecentDeliveryRoute } from '@/types/whatsapp'

const props = defineProps<{ conversationId: number; expectedDeliverymanId?: number }>()
const emit = defineEmits<{ manage: [orderId: number]; 'contact-customer': [orderId: number] }>()
const routes = ref<WhatsAppRecentDeliveryRoute[]>([])
const orders = computed(() => routes.value.flatMap(route => route.orders.map(order => ({
  ...order, routeId: route.id, at: order.at ?? route.at,
}))).sort((a, b) => priority(a.status) - priority(b.status)
  || Date.parse(b.at) - Date.parse(a.at) || b.orderId - a.orderId))

function priority(status: string) {
  if (status === 'on_the_way') return 0
  if (status === 'delivered') return 2
  if (status === 'cancelled') return 3
  return 1
}
const error = ref('')
const loading = ref(false)
const revision = ref(0)

function refresh() {
  revision.value++
}

// New assignments may not be in the list yet.
useOrderManagementUpdates(refresh, refresh, refresh)

watch(() => [props.conversationId, props.expectedDeliverymanId, revision.value] as const, async ([id, driverId], previous, onCleanup) => {
  const request = new AbortController()
  onCleanup(() => request.abort())
  if (previous?.[0] !== id || previous?.[1] !== driverId) routes.value = []
  error.value = ''
  loading.value = true
  try {
    const response = await whatsappApi.getConversationDeliveryRoutes(id, request.signal, driverId)
    if (!request.signal.aborted) routes.value = response.data ?? []
  } catch (cause) {
    if (!request.signal.aborted) error.value = cause instanceof Error ? cause.message : 'No se pudieron consultar las rutas.'
  } finally {
    if (!request.signal.aborted) loading.value = false
  }
}, { immediate: true })
</script>
