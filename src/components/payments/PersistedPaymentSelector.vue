<template>
    <div :class="compact ? 'space-y-3' : 'space-y-6'">
        <!-- App Payment Section -->
        <div v-if="!compact || hasAppPayment || (canEdit && canAddPayments)" class="space-y-2">
            <div class="flex items-center justify-between">
                <label class="text-sm font-medium text-gray-700">Pago por APP (máx. 1)</label>
                <BaseButton v-if="canEdit && !hasAppPayment && canAddPayments" size="sm" variant="secondary"
                    @click="handleAddAppPayment">
                    <PlusIcon class="w-4 h-4 mr-1" />
                    Agregar
                </BaseButton>
            </div>

            <div v-if="!compact && !hasAppPayment" class="text-center py-4 text-gray-500 text-sm">
                No hay pagos por app
            </div>

            <!-- Existing App Payment -->
            <div v-if="hasAppPayment" class="flex flex-wrap items-center justify-between gap-2 p-2 bg-blue-50 rounded-lg border border-blue-200">
                <div class="flex items-center gap-3 flex-1">
                    <DevicePhoneMobileIcon class="w-5 h-5 text-blue-600" />
                    <div class="flex-1">
                        <div class="flex items-center gap-2">
                            <div class="text-sm font-medium text-blue-900">{{ appPayments[0].appName }}</div>
                            <span v-if="appPayments[0].sourceReservationDepositId" class="text-xs text-amber-700">Abono de reserva</span>
                            <!-- Badge de estado de liquidación -->
                            <span v-if="canSettle" :class="[
                                'inline-flex items-center px-2 py-1 rounded-full text-xs font-medium',
                                appPayments[0].isReversed
                                    ? 'bg-red-100 text-red-800'
                                    : appPayments[0].isSettled
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-yellow-100 text-yellow-800'
                            ]">
                                <component :is="appPayments[0].isSettled ? CheckCircleIcon : ClockIcon"
                                    class="w-3 h-3 mr-1" />
                                {{ appPayments[0].isReversed ? 'Revertido' : appPayments[0].isSettled ? 'Liquidado' : 'Pendiente' }}
                            </span>
                        </div>
                        <div class="text-sm text-blue-600">{{ formatCurrency(appPayments[0].amount) }}</div>
                        <div v-if="appPayments[0].expectedNetAmount != null" class="text-xs text-blue-600">
                            {{ isWompiPayment(appPayments[0]) ? 'Neto estimado (solo referencia)' : 'Neto esperado' }}: {{ formatCurrency(appPayments[0].expectedNetAmount) }}
                        </div>
                        <div v-if="appPayments[0].actualSettledAmount != null" class="text-xs text-emerald-700">
                            Consignado: {{ formatCurrency(appPayments[0].actualSettledAmount) }}
                        </div>
                        <div v-if="appPayments[0].isReversed" class="text-xs text-red-700">
                            {{ appPayments[0].reversalReason }}
                        </div>
                        <div v-if="appPayments[0].isSettled && appPayments[0].settledAt"
                            class="text-xs text-blue-500 mt-1">
                            Liquidado: {{ formatDateTime(appPayments[0].settledAt) }}
                        </div>
                    </div>
                </div>
                <div class="flex gap-1">
                    <!-- Liquidar incluye Cajero; desliquidar permanece administrativo -->
                    <BaseButton v-if="canSettle && !appPayments[0].isSettled && !appPayments[0].isReversed"
                        @click="handleSettlePayment(appPayments[0].id)" variant="ghost" size="sm" title="Liquidar pago">
                        <CheckIcon class="w-4 h-4 text-emerald-600" />
                    </BaseButton>
                    <BaseButton v-if="canUnsettle && appPayments[0].isSettled"
                        @click="handleUnsettlePayment(appPayments[0].id)" variant="ghost" size="sm"
                        title="Desliquidar pago">
                        <XMarkIcon class="w-4 h-4 text-gray-600" />
                    </BaseButton>

                    <!-- Botones de edición (si tiene permisos) -->
                    <BaseButton v-if="canEdit && !appPayments[0].sourceReservationDepositId" @click="handleEditAppPayment(appPayments[0])" variant="ghost" size="sm"
                        title="Editar monto">
                        <PencilIcon class="w-4 h-4" />
                    </BaseButton>
                    <BaseButton v-if="canEdit && !appPayments[0].sourceReservationDepositId" @click="handleRemoveAppPayment(appPayments[0].id)" variant="ghost"
                        size="sm" class="text-red-600" title="Eliminar pago">
                        <TrashIcon class="w-4 h-4" />
                    </BaseButton>
                </div>
            </div>
        </div>

        <!-- Bank Payment Section -->
        <div v-if="!compact || bankPayments.length || (canEdit && canAddPayments)" class="space-y-2">
            <div class="flex items-center justify-between">
                <label class="text-sm font-medium text-gray-700">Pagos Bancarios (múltiples)</label>
                <BaseButton v-if="canEdit && canAddPayments" size="sm" variant="secondary"
                    @click="handleAddBankPayment" :disabled="isSavingBankPayment">
                    <PlusIcon class="w-4 h-4 mr-1" />
                    Agregar
                </BaseButton>
            </div>

            <div v-if="!compact && bankPayments.length === 0" class="text-center py-4 text-gray-500 text-sm">
                No hay pagos bancarios
            </div>

            <p v-if="bankPayments.some(payment => payment.branchId !== order.branchId)"
                class="text-xs text-amber-700">
                Algunos pagos pertenecen a bancos de otra sucursal. Conservan su contabilidad original;
                solo el superadministrador puede verificar esos pagos, sin editar sus importes desde aquí.
            </p>
            <!-- Existing Bank Payments -->
            <OrderBankPaymentRow v-for="payment in bankPayments" :key="payment.id" :payment="payment"
                :density="compact ? 'compact' : 'comfortable'" variant="panel"
                :show-verify-action="canVerify && (payment.branchId === order.branchId || authStore.isSuperadmin)"
                :show-unverify-action="canUnverify && (payment.branchId === order.branchId || authStore.isSuperadmin)"
                :show-edit-remove="canEdit && !isSavingBankPayment && payment.branchId === order.branchId"
                :show-verification-badge="true" @verify="handleVerifyPayment" @unverify="handleUnverifyPayment"
                @edit="handleEditBankPayment" @remove="onRemoveBankPaymentRow" />
        </div>

        <!-- Payment Summary -->
        <div class="bg-gray-50 rounded-lg" :class="compact ? 'grid gap-2 p-3 sm:grid-cols-3' : 'p-4 space-y-2'">
            <div class="flex items-center text-sm" :class="compact ? 'justify-center gap-2' : 'justify-between'">
                <span class="text-gray-600">{{ compact ? 'Bancos y apps:' : 'Total Pagos:' }}</span>
                <span class="font-medium">{{ formatCurrency(totalPayments) }}</span>
            </div>
            <div class="flex items-center text-sm" :class="compact ? 'justify-center gap-2' : 'justify-between'">
                <span class="text-gray-600">Total Pedido:</span>
                <span class="font-medium">{{ formatCurrency(total) }}</span>
            </div>
            <div class="flex items-center gap-2 font-semibold" :class="compact ? 'justify-center' : 'justify-between pt-2 border-t border-gray-200'">
                <span>{{ compact ? 'Por cobrar:' : 'Efectivo:' }}</span>
                <span class="text-emerald-600">{{ formatCurrency(cashAmount) }}</span>
            </div>
        </div>

        <!-- Total Covered Indicator -->
        <div v-if="!canAddPayments && (bankPayments.length > 0 || appPayments.length > 0)"
            class="text-sm text-emerald-600 font-medium text-center">
            ✓ Total cubierto
        </div>

        <!-- Modales -->
        <!-- Modal para agregar/editar App Payment -->
        <BaseDialog v-model="showAppModal" :title="editingAppPayment ? 'Editar Pago por App' : 'Agregar Pago por App'"
            size="sm">
            <div class="space-y-4">
                <div v-if="!editingAppPayment">
                    <label class="block text-sm font-medium text-gray-700 mb-2">Seleccionar App</label>
                    <BaseSelect v-model="selectedAppId" :options="appOptions" placeholder="Seleccionar app..."
                        value-key="value" display-key="label" />
                </div>

                <div v-if="selectedAppId || editingAppPayment">
                    <label class="block text-sm font-medium text-gray-700 mb-2">
                        Monto (Máx: {{ formatCurrency(maxPaymentAmount) }})
                    </label>
                    <BaseInput v-model.number="paymentAmount" type="number" :max="maxPaymentAmount" placeholder="0"
                        size="lg" autofocus />
                </div>
                <p v-if="stale" role="alert" class="text-sm text-amber-800">El pedido cambió. Cierra este formulario para ver los pagos actualizados.</p>
            </div>

            <template #footer>
                <BaseButton @click="closeAppModal" variant="secondary" size="sm">
                    Cancelar
                </BaseButton>
                <BaseButton @click="saveAppPayment" variant="primary" size="sm"
                    :disabled="stale || (!selectedAppId && !editingAppPayment)">
                    Guardar
                </BaseButton>
            </template>
        </BaseDialog>

        <!-- Modal para agregar/editar Bank Payment -->
        <BaseDialog v-model="showBankModal"
            :title="editingBankPayment ? 'Editar Pago Bancario' : 'Agregar Pago Bancario'" size="sm">
            <div class="space-y-4">
                <div v-if="!editingBankPayment">
                    <label class="block text-sm font-medium text-gray-700 mb-2">Seleccionar Banco</label>
                    <BaseSelect v-model="selectedBankId" :options="bankOptions" placeholder="Seleccionar banco..."
                        value-key="value" display-key="label" />
                </div>

                <div v-if="selectedBankId || editingBankPayment">
                    <label class="block text-sm font-medium text-gray-700 mb-2">
                        Monto (Máx: {{ formatCurrency(maxPaymentAmount) }})
                    </label>
                    <BaseInput v-model.number="paymentAmount" type="number" :max="maxPaymentAmount" placeholder="0"
                        size="lg" autofocus />
                </div>
                <p v-if="stale" role="alert" class="text-sm text-amber-800">El pedido cambió. Cierra este formulario para ver los pagos actualizados.</p>
            </div>

            <template #footer>
                <BaseButton @click="closeBankModal" variant="secondary" size="sm">
                    Cancelar
                </BaseButton>
                <BaseButton @click="saveBankPayment" variant="primary" size="sm"
                    :disabled="stale || isSavingBankPayment || (!selectedBankId && !editingBankPayment)">
                    Guardar
                </BaseButton>
            </template>
        </BaseDialog>
    </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useFormatting } from '@/composables/useFormatting'
import { usePersistedOrderPayments } from '@/composables/usePersistedOrderPayments'
import { bankPaymentApi } from '@/services/MainAPI/bankPaymentApi'
import { appPaymentApi } from '@/services/MainAPI/appPaymentApi'
import { requestActualSettlementAmount, isWompiPayment, wompiSettlementOptions } from '@/helpers/appPaymentSettlement'
import { useToast } from '@/composables/useToast'
import { useOrderPermissions } from '@/composables/useOrderPermissions'
import { useAuthStore } from '@/store/auth'
import type { OrderBankPaymentDetail, OrderAppPaymentDetail, OrderDetailView } from '@/types/order'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import OrderBankPaymentRow from '@/components/payments/OrderBankPaymentRow.vue'
import {
    DevicePhoneMobileIcon,
    TrashIcon,
    PencilIcon,
    PlusIcon,
    CheckCircleIcon,
    ClockIcon,
    CheckIcon,
    XMarkIcon,
} from '@heroicons/vue/24/outline'

interface Props {
    order: OrderDetailView
    bankOptions: { value: number; label: string }[]
    appOptions: { value: number; label: string }[]
    compact?: boolean
    stale?: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
    'updated': [updates: Partial<OrderDetailView>]
}>()

const { formatCurrency, formatDateTime } = useFormatting()
const { success, error } = useToast()
const permissions = useOrderPermissions()
const authStore = useAuthStore()

// Computed para datos del pedido
const bankPayments = computed(() => props.order.bankPayments)
const appPayments = computed(() => props.order.appPayments)
const total = computed(() => props.order.total)
const orderRef = computed(() => props.order)

// Usar el composable internamente
const {
    // totalBankPayments, // No usado directamente en template
    // totalAppPayments, // No usado directamente en template
    totalPayments,
    cashAmount,
    canAddPayments,
    // hasSinglePayment, // No usado directamente en template
    getSuggestedAmount,
    addAppPayment: addAppPaymentInternal,
    updateAppPayment: updateAppPaymentInternal,
    removeAppPayment: removeAppPaymentInternal,
    isSavingBankPayment,
    addBankPayment: addBankPaymentInternal,
    updateBankPayment: updateBankPaymentInternal,
    removeBankPayment: removeBankPaymentInternal,
    // autoAdjustSinglePayment, // No usado directamente en template
} = usePersistedOrderPayments(orderRef, (updates) => {
    // Emitir actualización al padre
    emit('updated', updates)
})

// Computed para permisos
const canEdit = computed(() => permissions.canEditPayments(props.order))
const canVerify = computed(() => permissions.canVerifyPayments())
const canUnverify = computed(() => permissions.canUnverifyPayments())
const canSettle = computed(() => permissions.canSettleAppPayments())
const canUnsettle = computed(() => permissions.canUnsettleAppPayments())

// State
const showAppModal = ref(false)
const showBankModal = ref(false)
defineExpose({ editing: computed(() => showAppModal.value || showBankModal.value) })
const selectedAppId = ref<number | null>(null)
const selectedBankId = ref<number | null>(null)
const paymentAmount = ref(0)
const editingAppPayment = ref<OrderAppPaymentDetail | null>(null)
const editingBankPayment = ref<OrderBankPaymentDetail | null>(null)

// Computed
const hasAppPayment = computed(() => appPayments.value.length > 0)

const maxPaymentAmount = computed(() => {
    // Si estamos editando, excluir el monto actual
    if (editingAppPayment.value) {
        return total.value - totalPayments.value + editingAppPayment.value.amount
    }
    if (editingBankPayment.value) {
        return total.value - totalPayments.value + editingBankPayment.value.amount
    }
    return cashAmount.value
})

// Methods - App Payments
const handleAddAppPayment = () => {
    paymentAmount.value = getSuggestedAmount()
    showAppModal.value = true
}

const handleEditAppPayment = (payment: OrderAppPaymentDetail) => {
    editingAppPayment.value = payment
    paymentAmount.value = payment.amount
    showAppModal.value = true
}

const handleRemoveAppPayment = (paymentId: number) => {
    removeAppPaymentInternal(paymentId)
}

const saveAppPayment = () => {
    if (props.stale) return
    if (editingAppPayment.value) {
        updateAppPaymentInternal(editingAppPayment.value.id, paymentAmount.value)
    } else if (selectedAppId.value) {
        addAppPaymentInternal(selectedAppId.value, paymentAmount.value)
    }
    closeAppModal()
}

const closeAppModal = () => {
    showAppModal.value = false
    selectedAppId.value = null
    editingAppPayment.value = null
    paymentAmount.value = 0
}

// Methods - Bank Payments
const handleAddBankPayment = () => {
    if (isSavingBankPayment.value) return
    paymentAmount.value = getSuggestedAmount()
    showBankModal.value = true
}

const handleEditBankPayment = (payment: OrderBankPaymentDetail) => {
    if (isSavingBankPayment.value) return
    editingBankPayment.value = payment
    paymentAmount.value = payment.amount
    showBankModal.value = true
}

const handleRemoveBankPayment = (paymentId: number) => {
    removeBankPaymentInternal(paymentId)
}

const onRemoveBankPaymentRow = (payment: OrderBankPaymentDetail) => {
    handleRemoveBankPayment(payment.id)
}

const saveBankPayment = () => {
    if (props.stale || isSavingBankPayment.value) return
    if (editingBankPayment.value) {
        updateBankPaymentInternal(editingBankPayment.value.id, paymentAmount.value)
    } else if (selectedBankId.value) {
        addBankPaymentInternal(selectedBankId.value, paymentAmount.value)
    }
    closeBankModal()
}

const closeBankModal = () => {
    showBankModal.value = false
    selectedBankId.value = null
    editingBankPayment.value = null
    paymentAmount.value = 0
}

// Métodos de verificación/liquidación
const handleVerifyPayment = async (paymentId: number) => {
    try {
        await bankPaymentApi.verifyBankPayment(paymentId)
        success('Pago verificado', 5000, 'El pago bancario ha sido verificado')

        // Actualización optimista
        const updatedPayments = bankPayments.value.map(p =>
            p.id === paymentId ? { ...p, isVerified: true, verifiedAt: new Date().toISOString() } : p
        )
        emit('updated', { bankPayments: updatedPayments })
    } catch (err: any) {
        error('Error', err.message)
    }
}

const handleUnverifyPayment = async (paymentId: number) => {
    try {
        await bankPaymentApi.unverifyBankPayment(paymentId)
        success('Verificación removida', 5000, 'El pago bancario ha sido desverificado')

        // Actualización optimista
        const updatedPayments = bankPayments.value.map(p =>
            p.id === paymentId ? { ...p, isVerified: false, verifiedAt: null } : p
        )
        emit('updated', { bankPayments: updatedPayments })
    } catch (err: any) {
        error('Error', err.message)
    }
}

const handleSettlePayment = async (paymentId: number) => {
    try {
        const payment = appPayments.value.find(item => item.id === paymentId)
        if (payment && (payment.expectedNetAmount != null || isWompiPayment(payment))) {
            const actualAmount = await requestActualSettlementAmount(payment.expectedNetAmount ?? payment.amount, formatCurrency, wompiSettlementOptions(payment))
            if (actualAmount == null) return
            await appPaymentApi.settleMultipleAppPayments({ paymentIds: [paymentId], actualAmount })
        } else {
            await appPaymentApi.settleAppPayment(paymentId)
        }
        success('Pago liquidado', 5000, 'El pago por app ha sido liquidado')

        // Actualización optimista
        const updatedPayments = appPayments.value.map(p =>
            p.id === paymentId ? { ...p, isSettled: true, settledAt: new Date().toISOString() } : p
        )
        emit('updated', { appPayments: updatedPayments })
    } catch (err: any) {
        error('Error', err.message)
    }
}

const handleUnsettlePayment = async (paymentId: number) => {
    try {
        await appPaymentApi.unsettleAppPayment(paymentId)
        success('Liquidación removida', 5000, 'El pago por app ha sido desliquidado')

        // Actualización optimista
        const updatedPayments = appPayments.value.map(p =>
            p.id === paymentId ? { ...p, isSettled: false, settledAt: null } : p
        )
        emit('updated', { appPayments: updatedPayments })
    } catch (err: any) {
        error('Error', err.message)
    }
}
</script>
