<template>
    <BaseDialog :model-value="isOpen" @update:model-value="$emit('close')" title="Liquidación completada" size="md" icon-variant="success">
        <div class="space-y-4">
            <div class="bg-gray-50 rounded-lg p-4 space-y-2">
                <div class="flex justify-between text-sm">
                    <span class="text-gray-600">Domiciliario:</span>
                    <span class="font-medium text-gray-900">{{ deliverymanName }}</span>
                </div>
                <div class="flex justify-between text-sm">
                    <span class="text-gray-600">Monto liquidado:</span>
                    <span class="font-semibold text-green-600">{{ formatCurrency(amount) }}</span>
                </div>
            </div>

            <p v-if="loadingDeliveryFees" class="text-sm text-gray-600">Cargando tarifas de la jornada…</p>
            <div v-else-if="deliveryFees != null" class="border-t pt-4 space-y-3 text-sm">
                <h3 class="font-semibold text-gray-900">Gasto sugerido · Domiciliario adicional</h3>
                <BaseInput v-model="basicPay" label="Básico del domiciliario" type="number" :min="0" :step="1" />
                <div class="flex justify-between gap-2">
                    <span class="text-gray-600">Tarifas de domicilios entregados</span>
                    <span>{{ formatCurrency(deliveryFees) }}</span>
                </div>
                <div class="flex justify-between gap-2 font-semibold">
                    <span>Total sugerido</span>
                    <span>{{ formatCurrency(suggestedTotal ?? 0) }}</span>
                </div>
            </div>
        </div>

        <template #footer>
            <BaseButton @click="$emit('close')" variant="secondary">
                Cerrar
            </BaseButton>
            <BaseButton v-if="deliveryFees != null" variant="primary" :disabled="suggestedTotal == null"
                @click="openSuggestedExpense">
                Crear gasto sugerido
            </BaseButton>
        </template>
    </BaseDialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useFormatting } from '@/composables/useFormatting'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'

interface Props {
    isOpen: boolean
    deliverymanName: string
    amount: number
    deliveryFees: number | null
    loadingDeliveryFees: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{
    'close': []
    'create-expense': [total: number]
}>()

const basicPay = ref<string | number | null>(60000)
const suggestedTotal = computed(() => {
    const basic = basicPay.value
    if (typeof basic !== 'number' || !Number.isSafeInteger(basic) || basic < 0 || props.deliveryFees == null) return null
    const total = basic + props.deliveryFees
    return total > 0 ? total : null
})

function openSuggestedExpense() {
    if (suggestedTotal.value != null) emit('create-expense', suggestedTotal.value)
}

const { formatCurrency } = useFormatting()
</script>

