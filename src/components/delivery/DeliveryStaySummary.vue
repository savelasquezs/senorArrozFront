<template>
  <section ref="panel" class="scroll-mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800">
    <h3 class="font-semibold">Pedidos y horarios del día <span class="font-normal text-slate-600">· Hora de Colombia</span></h3>
    <ul v-if="context.orders.length" class="space-y-1.5">
      <li v-for="order in context.orders" :key="order.orderId" class="flex items-start gap-2">
        <span class="inline-block size-5 shrink-0 rounded-full text-center text-xs font-bold leading-5 text-white"
          :style="{ background: stayOrderStyles[order.role].color }">{{ stayOrderStyles[order.role].label }}</span>
        <span class="min-w-0 break-words">
          {{ order.label }}
          <span class="block font-medium">{{ order.address || 'Dirección no registrada' }}<span
            v-if="order.latitude == null || order.longitude == null" class="font-normal text-slate-600"> · Sin coordenadas</span></span>
        </span>
      </li>
    </ul>
    <p v-else>Sin pedido vinculado a la permanencia.</p>
    <dl class="grid gap-2 border-t border-slate-200 pt-2 sm:grid-cols-2">
      <div><dt class="font-semibold">Almuerzo</dt><dd>{{ context.lunch }}</dd></div>
      <div><dt class="font-semibold">Permisos</dt><dd>{{ context.leave }}</dd></div>
    </dl>
    <p class="font-medium text-slate-900">{{ context.assessment }}</p>
    <template v-if="withMap && context.centerLatitude != null && context.centerLongitude != null">
      <button type="button" class="font-semibold text-emerald-800 underline" :aria-expanded="open" @click="toggleMap">
        {{ open ? 'Ocultar mapa' : 'Ver permanencia y pedidos en el mapa' }}
      </button>
      <DeliveryIncidentEvidenceMap v-if="open" :locations="[]" show-stay-radius
        :center-latitude="context.centerLatitude" :center-longitude="context.centerLongitude"
        :radius-meters="context.radiusMeters" :started-at="context.startedAt" :ended-at="context.endedAt"
        :duration-seconds="(Date.parse(context.endedAt) - Date.parse(context.startedAt)) / 1000"
        :review-orders="context.orders" />
    </template>
  </section>
</template>

<script setup lang="ts">
import { defineAsyncComponent, onMounted, ref } from 'vue'
import { preloadDeliveryMap, stayOrderStyles } from '@/composables/useDeliveryRoutePlayback'
import type { DeliveryStayReview } from '@/services/MainAPI/deliveryTrackingIncidentsApi'

const props = defineProps<{ context: DeliveryStayReview; withMap?: boolean; openEvidence?: boolean }>()
const panel = ref<HTMLElement>()
const open = ref(!!props.openEvidence)
onMounted(() => {
  if (open.value) panel.value?.scrollIntoView?.({ block: 'start' })
})
function toggleMap() {
  open.value = !open.value
  if (open.value) preloadDeliveryMap()
}
const DeliveryIncidentEvidenceMap = defineAsyncComponent(() => import('./DeliveryIncidentEvidenceMap.vue'))
</script>
