<template>
    <!-- Compact (tabla) -->
    <div v-if="density === 'compact'" :class="compactWrapperClass">
        <div class="flex items-center gap-1 min-w-0 flex-1">
            <component :is="leadIcon" :class="compactIconClass" />
            <span class="font-medium truncate min-w-0 flex-1 text-left" :title="bankDisplayName">{{ bankDisplayName }}</span>
            <span v-if="showVerificationBadge" class="shrink-0 text-xs" :class="payment.isVerified ? 'text-green-700' : 'text-amber-800'"
                :title="payment.verifiedAt ? `Verificado: ${formatDateTime(payment.verifiedAt)}` : undefined">{{ payment.isVerified ? 'Verificado' : 'Pendiente' }}</span>
            <span :class="compactAmountClass">{{ formatCurrency(payment.amount) }}</span>
        </div>
        <div class="flex items-center shrink-0 gap-0.5">
            <span v-if="payment.isVerified && (showVerifyAction || showUnverifyAction || reconciliationStatus)"
                class="shrink-0 text-green-600 dark:text-green-400" title="Verificado">
                <CheckCircleIcon class="w-3.5 h-3.5" aria-hidden="true" />
                <span class="sr-only">Verificado</span>
            </span>
            <button v-else-if="reconciliationStatus === 'review'" type="button"
                class="grid size-7 place-items-center rounded text-orange-700 dark:text-orange-400 focus-visible:outline focus-visible:outline-2"
                title="Transferencia en revisión" aria-label="Transferencia en revisión"
                @click.stop="emit('review', payment.id)">
                <ExclamationCircleIcon class="size-4" aria-hidden="true" />
            </button>
            <button v-else-if="showVerifyAction && !reconciliationStatus" type="button"
                class="p-0.5 rounded text-gray-500 hover:bg-gray-100 transition-colors" title="Verificar pago"
                @click.stop="emit('verify', payment.id)">
                <CheckIcon class="w-3.5 h-3.5 text-emerald-600" />
            </button>
            <button v-if="showUnverifyAction && payment.isVerified" type="button"
                class="p-0.5 rounded text-gray-500 hover:bg-gray-100 transition-colors" title="Desverificar pago"
                @click.stop="emit('unverify', payment.id)">
                <XMarkIcon class="w-3.5 h-3.5 text-gray-600" />
            </button>
            <button v-if="showEditRemove" type="button"
                class="p-0.5 rounded text-gray-500 hover:bg-gray-100 transition-colors" title="Editar monto"
                @click.stop="emit('edit', payment)">
                <PencilIcon class="w-3.5 h-3.5" />
            </button>
            <button v-if="showEditRemove" type="button"
                class="p-0.5 rounded text-red-600 hover:bg-red-50 transition-colors" title="Eliminar pago"
                @click.stop="emit('remove', payment)">
                <TrashIcon class="w-3.5 h-3.5" />
            </button>
        </div>
    </div>

    <!-- Comfortable (detalle) -->
    <div v-else :class="comfortableWrapperClass">
        <div class="flex items-center gap-3 flex-1 min-w-0">
            <component :is="leadIcon" :class="comfortableLeadIconClass" />
            <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                    <div :class="comfortableTitleClass">{{ bankDisplayName }}</div>
                    <span v-if="showVerificationBadge" :class="badgeClass">
                        <component :is="payment.isVerified ? CheckCircleIcon : ClockIcon" class="w-3 h-3 mr-1" />
                        {{ payment.isVerified ? 'Verificado' : 'Pendiente' }}
                    </span>
                </div>
                <div :class="comfortableAmountClass">{{ formatCurrency(payment.amount) }}</div>
                <div v-if="payment.isVerified && payment.verifiedAt" :class="comfortableMetaClass">
                    Verificado: {{ formatDateTime(payment.verifiedAt) }}
                </div>
            </div>
        </div>
        <div class="flex gap-1 shrink-0">
            <BaseButton v-if="showVerifyAction && !payment.isVerified" variant="ghost" size="sm" title="Verificar pago"
                @click="emit('verify', payment.id)">
                <CheckIcon class="w-4 h-4 text-emerald-600" />
            </BaseButton>
            <BaseButton v-if="showUnverifyAction && payment.isVerified" variant="ghost" size="sm"
                title="Desverificar pago" @click="emit('unverify', payment.id)">
                <XMarkIcon class="w-4 h-4 text-gray-600" />
            </BaseButton>
            <BaseButton v-if="showEditRemove" variant="ghost" size="sm" title="Editar monto"
                @click="emit('edit', payment)">
                <PencilIcon class="w-4 h-4" />
            </BaseButton>
            <BaseButton v-if="showEditRemove" variant="ghost" size="sm" class="text-red-600" title="Eliminar pago"
                @click="emit('remove', payment)">
                <TrashIcon class="w-4 h-4" />
            </BaseButton>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { OrderBankPaymentDetail } from '@/types/order'
import type { BankReconciliationBucket } from '@/types/bank'
import { useFormatting } from '@/composables/useFormatting'
import BaseButton from '@/components/ui/BaseButton.vue'
import {
    BanknotesIcon,
    BuildingLibraryIcon,
    TrashIcon,
    PencilIcon,
    CheckCircleIcon,
    ExclamationCircleIcon,
    ClockIcon,
    CheckIcon,
    XMarkIcon,
} from '@heroicons/vue/24/outline'

const props = withDefaults(
    defineProps<{
        payment: OrderBankPaymentDetail
        density?: 'compact' | 'comfortable'
        variant?: 'table' | 'panel'
        showVerifyAction?: boolean
        showUnverifyAction?: boolean
        showEditRemove?: boolean
        showVerificationBadge?: boolean
        reconciliationStatus?: BankReconciliationBucket
    }>(),
    {
        density: 'comfortable',
        variant: 'panel',
        showVerifyAction: false,
        showUnverifyAction: false,
        showEditRemove: false,
        showVerificationBadge: true,
    }
)

const emit = defineEmits<{
    verify: [paymentId: number]
    review: [paymentId: number]
    unverify: [paymentId: number]
    edit: [payment: OrderBankPaymentDetail]
    remove: [payment: OrderBankPaymentDetail]
}>()

const { formatCurrency, formatDateTime } = useFormatting()

/** Nombre para UI; el listado /search antes no cargaba Bank y el API devolvía bankName vacío. */
const bankDisplayName = computed(() => {
    const n = props.payment.bankName?.trim() ?? ''
    return n || `Banco #${props.payment.bankId}`
})

const leadIcon = computed(() => (props.variant === 'table' ? BanknotesIcon : BuildingLibraryIcon))

const compactWrapperClass = computed(() =>
    props.variant === 'table'
        ? 'flex items-center justify-between gap-1 text-xs bg-blue-50 rounded px-1.5 py-0.5 min-w-0'
        : `flex flex-wrap items-center justify-between gap-1 text-sm rounded px-2 py-1.5 min-w-0 border ${props.payment.isVerified ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200'}`
)

const compactIconClass = computed(() =>
    props.variant === 'table' ? 'w-4 h-4 text-blue-600 shrink-0' : 'w-4 h-4 text-green-600 shrink-0'
)

const compactAmountClass = computed(() =>
    props.variant === 'table' ? 'text-blue-700 shrink-0 tabular-nums' : 'text-green-700 shrink-0 tabular-nums'
)

const comfortableWrapperClass = computed(() =>
    props.variant === 'table'
        ? 'flex items-center justify-between p-3 bg-blue-50 rounded-lg border border-blue-200'
        : 'flex items-center justify-between p-3 bg-green-50 rounded-lg border border-green-200'
)

const comfortableLeadIconClass = computed(() =>
    props.variant === 'table' ? 'w-5 h-5 text-blue-600 shrink-0' : 'w-5 h-5 text-green-600 shrink-0'
)

const comfortableTitleClass = computed(() =>
    props.variant === 'table' ? 'text-sm font-medium text-blue-900' : 'text-sm font-medium text-green-900'
)

const comfortableAmountClass = computed(() =>
    props.variant === 'table' ? 'text-sm text-blue-600' : 'text-sm text-green-600'
)

const comfortableMetaClass = computed(() =>
    props.variant === 'table' ? 'text-xs text-blue-500 mt-1' : 'text-xs text-green-500 mt-1'
)

const badgeClass = computed(() => {
    const base = 'inline-flex items-center px-2 py-1 rounded-full text-xs font-medium'
    if (props.variant === 'table') {
        return [
            base,
            props.payment.isVerified ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800',
        ]
    }
    return [
        base,
        props.payment.isVerified ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800',
    ]
})
</script>
