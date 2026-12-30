<template>
    <BaseDialog :model-value="isOpen" @update:model-value="!isLoading && $emit('close')" title="Confirmar cambio a Listo">
        <div class="space-y-4">
            <p class="text-gray-700">¿Estás seguro de marcar los siguientes pedidos como listos?</p>
            <p v-if="chainTakenToReady" class="text-sm text-amber-800 bg-amber-50 border border-amber-100 rounded-md px-3 py-2">
                Los que están en <strong>Tomado</strong> pasarán primero a <strong>En preparación</strong> y luego a
                <strong>Listo</strong> (mismas transiciones que en la vista clásica, en un solo paso).
            </p>

            <div class="bg-gray-50 rounded-lg p-4 max-h-96 overflow-y-auto">
                <div v-for="order in orders" :key="order.id" class="mb-3 pb-3 border-b border-gray-200 last:border-0">
                    <div class="flex items-center justify-between mb-2">
                        <span class="font-bold text-lg text-gray-900">#{{ order.id }}</span>
                        <BaseBadge variant="info">{{ order.statusDisplayName }}</BaseBadge>
                    </div>
                    <div class="space-y-1">
                        <div v-for="item in getOrderItems(order.id)" :key="item.id"
                            class="text-sm text-gray-600 flex items-start gap-1.5">
                            <span v-if="item.quantity > 1"
                                class="inline-flex items-center justify-center min-w-[1.75rem] h-7 px-1.5 rounded-full bg-orange-500 text-white text-xs font-bold flex-shrink-0 ring-1 ring-orange-200/80">
                                {{ item.quantity }}x
                            </span>
                            <span v-else class="font-medium flex-shrink-0">{{ item.quantity }}x</span>
                            <span>{{ item.productName }}</span>
                        </div>
                    </div>
                    <p v-if="orderNotes(order)"
                        class="mt-2 text-sm text-amber-900 bg-amber-50 border border-amber-100 rounded-md px-2 py-1.5 whitespace-pre-wrap break-words">
                        <span class="font-semibold">Notas del pedido: </span>{{ orderNotes(order) }}
                    </p>
                </div>
            </div>

            <p class="text-sm text-gray-500">La comanda se imprimirá según la configuración de la sucursal.</p>
        </div>

        <template #footer>
            <div class="flex gap-3 justify-end">
                <BaseButton @click="$emit('close')" variant="outline" :disabled="isLoading">
                    Cancelar
                </BaseButton>
                <BaseButton @click="$emit('confirm')" variant="success" :loading="isLoading">
                    Confirmar y marcar como listos
                </BaseButton>
            </div>
        </template>
    </BaseDialog>
</template>

<script setup lang="ts">
import type { OrderListItem, OrderDetailItem } from '@/types/order'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'

interface Props {
    isOpen: boolean
    orders: OrderListItem[]
    orderItemsMap: Map<number, OrderDetailItem[]>
    isLoading: boolean
    chainTakenToReady: boolean
}

const props = defineProps<Props>()
defineEmits<{ close: [], confirm: [] }>()

const getOrderItems = (orderId: number): OrderDetailItem[] => {
    return props.orderItemsMap.get(orderId) || []
}

const orderNotes = (order: OrderListItem): string => {
    return (order.notes ?? '').trim()
}
</script>
