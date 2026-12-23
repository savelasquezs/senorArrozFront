<template>
    <div class="order-sidebar bg-white border-l border-gray-200 h-full flex flex-col min-h-0" :class="{ 'order-sidebar--embedded': editor }">
        <!-- Header -->
        <div v-if="!editor" class="px-2 py-1 border-b border-gray-200 flex-shrink-0">
            <!-- Order Tabs -->
            <OrderTabs />
        </div>

        <div class="flex-1 overflow-y-auto min-h-0 overscroll-contain" data-test="sidebar-scroll">
            <div v-if="!currentOrder" class="flex items-center justify-center h-full p-6">
                <div class="text-center">
                    <ShoppingCartIcon class="w-10 h-10 text-gray-300 mx-auto mb-3" />
                    <p class="text-sm text-gray-500 mb-3">Crea un pedido para comenzar</p>
                    <BaseButton @click="createNewOrder" variant="primary" size="sm">Crear pedido</BaseButton>
                </div>
            </div>
            <div v-else class="space-y-3 p-3">
                <CustomerSection compact :selected-customer="getCustomer(currentOrder.customerId)"
                    :whatsapp-contact="whatsappContact"
                    :selected-address="getAddress(currentOrder.addressId, getCustomer(currentOrder.customerId))"
                    :order-type="currentOrder.type" :operation-branch-id="currentOrder.branchId ?? undefined"
                    :address-branch-id="currentOrder.whatsAppAssistanceTariffBranchId ?? undefined" mode="draft"
                    @view-customer-detail="handleViewCustomerDetail">
                    <template #order-branch-selector>
                        <slot name="pickup-notice" />
                        <OrderFulfillmentBranchSelector v-if="!assistanceDispatchLocked" :order="currentOrder" />
                    </template>
                </CustomerSection>
                <BaseInput :model-value="currentOrder.guestName || ''" size="sm" label-position="left"
                    :label="currentOrder.type === 'onsite' ? 'Recoge' : 'Recibe'"
                    :aria-label="currentOrder.type === 'onsite' ? 'Nombre de quien recoge' : 'Nombre de quien recibe'"
                    :required="currentOrder.type !== 'onsite' || currentOrder.branchId !== (currentOrder.workspaceBranchId ?? ordersStore.activeBranchId)"
                    placeholder="Nombre de quien recibe o recoge"
                    :error="guestNameTouched ? guestNameError : ''" @blur="guestNameTouched = true"
                    @update:model-value="value => updateGuestName(String(value || ''))" />

                <BaseButton v-if="editor" type="button" size="sm" variant="outline" class="w-full" @click="handleAddProducts">Agregar productos</BaseButton>
                <OrderItemList ref="itemList" compact :tab-id="currentTabId || ''" @add-products="handleAddProducts" />
                    <div
                        v-if="hasAppliedBenefit"
                        class="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs text-emerald-800"
                    >
                        <div class="flex items-center justify-between gap-3">
                            <span class="font-medium">{{ appliedBenefitText }}</span>
                            <button type="button" class="text-red-600 hover:text-red-700" @click="clearDraftBenefit">
                                Quitar
                            </button>
                        </div>
                    </div>
                    <div
                        v-else-if="benefitConflictExists"
                        class="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                    >
                        <div class="flex items-center justify-between gap-3">
                            <span class="font-medium">Beneficio pendiente por resolver</span>
                            <BaseButton variant="outline" size="sm" @click="openBenefitConflictDialog">
                                Resolver
                            </BaseButton>
                        </div>
                    </div>
                    <div
                        v-else
                        class="rounded-md border border-gray-200 bg-white px-2.5 py-2 text-xs text-gray-700"
                    >
                        <div class="flex items-center justify-between gap-3">
                            <div>
                                <p class="font-medium text-gray-800">Beneficio</p>

                            </div>
                            <BaseButton variant="outline" size="sm" @click="toggleDraftBenefitForm">
                                {{ showDraftBenefitForm ? 'Cerrar' : 'Agregar' }}
                            </BaseButton>
                        </div>

                        <div v-if="showDraftBenefitForm" class="mt-3 space-y-3 border-t border-gray-100 pt-3">
                            <div v-if="activeDailyPromotion || activeLoyaltyStep || activeDiscountCode" class="space-y-2">
                                <BaseButton
                                    v-if="activeDailyPromotion"
                                    variant="outline"
                                    size="sm"
                                    class="w-full justify-start"
                                    @click="chooseDailyPromotionBenefit"
                                >
                                    Aplicar promo del dia
                                </BaseButton>
                                <BaseButton
                                    v-if="activeLoyaltyStep"
                                    variant="outline"
                                    size="sm"
                                    class="w-full justify-start"
                                    @click="chooseLoyaltyBenefit"
                                >
                                    Aplicar fidelizacion
                                </BaseButton>
                                <BaseButton
                                    v-if="activeDiscountCode"
                                    variant="outline"
                                    size="sm"
                                    class="w-full justify-start"
                                    @click="chooseDiscountCodeBenefit"
                                >
                                    Aplicar codigo validado
                                </BaseButton>
                            </div>

                            <div class="space-y-2">
                                <label class="block text-xs font-medium text-gray-700">Codigo promocional</label>
                                <div class="flex gap-2">
                                    <BaseInput
                                        :model-value="discountCodeInput"
                                        placeholder="Ej: ARROZ10"
                                        class="flex-1"
                                        @update:model-value="updateDiscountCodeInput"
                                        @keyup.enter="validateDiscountCode"
                                    />
                                    <BaseButton
                                        variant="outline"
                                        size="sm"
                                        :loading="isValidatingDiscountCode"
                                        :disabled="!discountCodeInput.trim() || isValidatingDiscountCode"
                                        @click="validateDiscountCode"
                                    >
                                        Aplicar
                                    </BaseButton>
                                </div>
                                <div v-if="currentOrder.activeDiscountCode" class="flex items-center justify-between gap-2 text-xs text-indigo-700">
                                    <span class="font-medium">Codigo valido: {{ currentOrder.activeDiscountCode.label || currentOrder.activeDiscountCode.code }}</span>
                                    <button type="button" class="text-red-600 hover:text-red-700" @click="removeDiscountCode">
                                        Quitar
                                    </button>
                                </div>
                                <p v-if="discountCodeError" class="text-xs text-red-600">{{ discountCodeError }}</p>
                            </div>
                            <div v-if="canGrantManualGift" class="space-y-2 border-t border-gray-100 pt-3">
                                <label class="block text-xs font-medium text-gray-700">Regalo de producto</label>
                                <BaseInput v-model="manualBenefitReason" placeholder="Motivo obligatorio" />
                                <select v-model.number="manualGiftProductId" class="w-full rounded-md border border-gray-300 px-3 py-2 text-xs">
                                    <option :value="null">Selecciona un producto de Regalos</option>
                                    <option v-for="product in giftProducts" :key="product.id" :value="product.id">{{ product.name }}</option>
                                </select>
                                <div class="flex gap-2">
                                    <BaseButton variant="outline" size="sm" :disabled="!manualBenefitReason.trim() || !manualGiftProductId" @click="applyManualGift">Regalar producto</BaseButton>
                                    <BaseButton v-if="canGrantManualBenefit && canGiftDelivery" variant="outline" size="sm" :disabled="!manualBenefitReason.trim()" @click="applyManualDelivery">Regalar domicilio</BaseButton>
                                </div>
                            </div>
                        </div>
                    </div>

                <section class="border-t border-gray-100 pt-2" data-test="sidebar-payments">
                    <PaymentSelector :key="currentOrder.tabId" :order="currentOrder" @editing-changed="isEditingPayment = $event" />
                </section>

                <section ref="scheduleSection" :key="`schedule-${currentTabId}`" class="sidebar-schedule border-t border-gray-100 pt-2" data-test="sidebar-schedule">
                    <div class="mb-1.5 flex min-h-6 items-center gap-1.5 text-xs text-gray-500">
                        <CalendarDaysIcon class="h-3.5 w-3.5" />
                        <span>{{ currentOrder.type === 'reservation' ? 'Programación' : 'Para más tarde' }}</span>
                        <button v-if="currentOrder.type !== 'reservation' && (currentOrder.isLater || prepareAtDateLocal || reservedForDateLocal)"
                            type="button" class="ml-auto flex h-6 w-6 items-center justify-center rounded hover:bg-gray-100 hover:text-gray-800 focus-visible:outline-emerald-600"
                            aria-label="Quitar programación" title="Quitar programación" @click="clearSchedule">
                            <XMarkIcon class="h-3.5 w-3.5" />
                        </button>
                    </div>
                    <OrderScheduleFields v-if="currentOrder.type === 'reservation'" :key="currentOrder.tabId"
                        :prepare-at="prepareAtDateLocal" :reserved-for="reservedForDateLocal" :error="scheduleError"
                        :preserve-delivery="!!currentOrder.whatsappConversationId" @change="updateReservationSchedule" />
                    <template v-else>
                        <div class="grid grid-cols-2 gap-2">
                            <div class="min-w-0">
                                <label class="mb-1 block text-xs text-gray-600">Preparar</label>
                                <BaseTimePicker :model-value="prepareAtDateLocal ? calendar.formatTime(prepareAtDateLocal) : ''" compact
                                    label="Hora de preparación" @update:model-value="value => onPrepareAtInput(parseOrderTime(value))" />
                            </div>
                            <div class="min-w-0">
                                <label class="mb-1 block text-xs text-gray-600">Entregar</label>
                                <BaseTimePicker :model-value="reservedForDateLocal ? calendar.formatTime(reservedForDateLocal) : ''" compact
                                    label="Hora de entrega" @update:model-value="value => onReservedForInput(parseOrderTime(value))" />
                            </div>
                        </div>
                        <p v-if="scheduleError" role="alert" class="mt-1 text-xs text-red-700">{{ scheduleError }}</p>
                    </template>
                </section>

                <BillingRecipientAccess :key="currentOrder.tabId" :customer-id="currentOrder.customerId" :model-value="currentOrder.billingRecipient"
                    order-context @update:model-value="updateBillingRecipient">
                    <template #trigger="{ open, recipient, complete }">
                        <button type="button" class="sidebar-summary w-full border-t border-gray-100 pt-3 text-left" @click="open">
                            <DocumentTextIcon class="h-4 w-4 shrink-0 text-gray-400" />
                            <span>Factura electrónica</span>
                            <span class="ml-auto max-w-[45%] truncate text-xs font-normal" :class="complete ? 'text-emerald-700' : 'text-gray-400'">
                                {{ complete ? recipient?.name : 'Configurar datos' }}
                            </span>
                            <PencilIcon class="h-3.5 w-3.5 shrink-0 text-gray-400" />
                        </button>
                    </template>
                </BillingRecipientAccess>
                <button type="button" class="sidebar-summary w-full min-w-0 text-left" aria-label="Editar notas del pedido" @click="showNoteDialog = true">
                    <ChatBubbleLeftEllipsisIcon class="h-4 w-4 shrink-0 text-gray-400" />
                    <span>Nota</span>
                    <span class="ml-auto min-w-0 truncate text-xs font-normal text-gray-500">{{ currentOrder.notes || 'Agregar indicaciones' }}</span>
                    <PencilIcon class="h-3.5 w-3.5 shrink-0 text-gray-400" />
                </button>
            </div>
        </div>
        <footer v-if="currentOrder" class="shrink-0 border-t border-gray-200 bg-white px-3 py-3" data-test="sidebar-footer">
            <BaseButton v-if="currentOrder.whatsappConversationId && !editor" @click="sendWhatsAppConfirmation" variant="outline" size="sm"
                class="mb-2 w-full" :loading="isSendingWhatsAppConfirmation">Enviar resumen previo por WhatsApp</BaseButton>
            <div class="flex items-center gap-2">
                <div class="mr-auto min-w-0 tabular-nums">
                    <span class="block text-xs text-gray-500">Total · {{ currentOrder.orderItems.reduce((sum, item) => sum + item.quantity, 0) }} uds.</span>
                    <strong class="text-xl font-semibold text-emerald-700">{{ formatCurrency(currentOrder.total) }}</strong>
                </div>
                <button v-if="showCopyAddressesButton" type="button" class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 hover:text-emerald-700 disabled:opacity-40"
                    :aria-label="addressActionLabel" :title="addressActionLabel" :disabled="chatActions && !canSendAddressChoices" @click="handleAddressAction">
                    <MapPinIcon class="h-4 w-4" />
                </button>
                <button type="button" class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 hover:text-emerald-700 disabled:opacity-40"
                    :aria-label="summaryActionLabel" :title="summaryActionLabel" :disabled="!currentOrder.orderItems.length" @click="handleSummaryAction">
                    <ClipboardDocumentIcon class="h-4 w-4" />
                </button>
                <BaseButton @click="handleSubmitOrder" variant="primary" size="sm" class="h-10 shrink-0"
                    :loading="isSubmittingOrder || checkingInvoiceAvailability || isCheckingDuplicateOrderDate"
                    :disabled="submitButtonDisabled" :title="submitButtonTooltip">
                    <PaperAirplaneIcon class="h-4 w-4" />{{ editor ? 'Confirmar pedido' : 'Enviar Pedido' }}
                </BaseButton>
            </div>
        </footer>
        <p v-if="editor && orderErrors.length" class="px-3 py-2 text-xs text-amber-800" role="status">{{ orderErrors.join('. ') }}</p>
        <AddProductModal v-if="editor && showProductModal" save-hint="Los productos se guardan en el borrador. Confirma el pedido al terminar." :open="showProductModal" :branch-id="currentOrder?.branchId"
            :existing-product-ids="currentOrder?.orderItems.map(item => item.productId) ?? []"
            @close="showProductModal = false" @products-added="addSelectedProducts" />
        <OrderNoteDialog v-model="showNoteDialog" :notes="currentOrder?.notes" title="Notas del pedido"
            label="Indicaciones para preparar o entregar este pedido" :save="saveDraftNotes" />

        <BaseDialog :model-value="!!pastScheduleDialogMessage" title="La fecha y hora que seleccionaste ya pasó"
            size="sm" z-class="z-[80]" initial-focus="[data-correct-schedule]" @update:model-value="correctSchedule">
            <p class="text-sm text-gray-700">{{ pastScheduleDialogMessage }} Revisa el horario antes de guardar el pedido.</p>
            <template #footer>
                <BaseButton data-correct-schedule @click="correctSchedule">Corregir horario</BaseButton>
            </template>
        </BaseDialog>

        <BaseDialog v-model="showDuplicateOrderConfirmDialog" title="Pedido ya registrado para esta fecha" size="sm">
            <p class="text-sm text-gray-600">
                Este cliente ya tiene un pedido registrado para esta fecha. ¿Deseas continuar?
            </p>
            <div v-if="duplicateConflictOrders.length" class="space-y-2 max-h-52 overflow-y-auto pr-1">
                <div
                    v-for="conflict in duplicateConflictOrders"
                    :key="conflict.id"
                    class="border border-gray-200 rounded-md px-3 py-2 flex items-center justify-between gap-3"
                >
                    <div class="text-xs text-gray-600">
                        <p class="font-medium text-gray-800">Pedido #{{ conflict.id }}</p>
                        <p>{{ formatDateTime(conflict.compareDate) }}</p>
                    </div>
                    <BaseButton variant="outline" size="sm" @click="goToOrderDetail(conflict.id)">
                        Ver detalle
                    </BaseButton>
                </div>
            </div>
            <template #footer>
                <BaseButton variant="secondary" size="sm" @click="cancelDuplicateOrderAndSubmit">
                    Cancelar
                </BaseButton>
                <BaseButton variant="primary" size="sm" @click="confirmDuplicateOrderAndSubmit">
                    Continuar
                </BaseButton>
            </template>
        </BaseDialog>

        <BaseDialog
            v-model="showBenefitConflictDialog"
            title="Elegir beneficio"
            size="md"
            :close-on-backdrop="true"
            :show-close-button="true"
        >
            <div class="space-y-4">
                <p class="text-sm text-gray-700">
                    Este pedido tiene varios beneficios disponibles. Solo se puede aplicar uno.
                </p>
                <p class="text-xs text-gray-500">
                    Puedes cerrar este modal y resolverlo despues, pero no se podra enviar el pedido hasta elegir una opcion.
                </p>
                <div class="rounded-md border border-gray-200 bg-gray-50 p-3 text-sm text-gray-800 whitespace-pre-line">
                    {{ benefitCopyMessage }}
                </div>
                <BaseButton variant="outline" size="sm" class="w-full" @click="copyBenefitConflictMessage">
                    <span class="flex items-center justify-center gap-1.5">
                        <ClipboardDocumentIcon class="w-4 h-4" />
                        Copiar mensaje
                    </span>
                </BaseButton>
            </div>
            <template #footer>
                <BaseButton variant="outline" size="sm" @click="chooseNoBenefit">
                    No aplicar beneficio
                </BaseButton>
                <BaseButton v-if="activeLoyaltyStep" variant="secondary" size="sm" @click="chooseLoyaltyBenefit">
                    Aplicar fidelizacion
                </BaseButton>
                <BaseButton v-if="activeDiscountCode" variant="secondary" size="sm" @click="chooseDiscountCodeBenefit">
                    Aplicar codigo
                </BaseButton>
                <BaseButton v-if="activeDailyPromotion" variant="primary" size="sm" @click="chooseDailyPromotionBenefit">
                    Aplicar promo del dia
                </BaseButton>
            </template>
        </BaseDialog>

        <!-- Customer Detail Modal -->
        <BaseDialog v-model="showInvoiceConfirm" title="¿Enviar también la factura electrónica?" z-class="z-[80]">
            <div class="rounded-xl bg-slate-50 p-4 text-sm space-y-1">
                <p class="font-semibold text-slate-900">{{ pendingInvoiceOrder?.billingRecipient?.name }}</p>
                <p class="text-slate-600">{{ pendingInvoiceOrder?.billingRecipient?.identification }}</p>
                <p class="text-slate-600">{{ pendingInvoiceOrder?.billingRecipient?.email || 'Sin correo: podrás descargar la factura desde el pedido.' }}</p>
            </div>
            <div v-if="invoiceAvailabilityError" role="alert" class="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                <p>{{ invoiceAvailabilityError }}</p><p class="mt-1">Puedes continuar con solo el pedido y solicitar la factura después desde su detalle.</p>
                <button type="button" class="mt-2 min-h-11 underline" :disabled="checkingInvoiceAvailability" @click="retryInvoiceAvailability">{{ checkingInvoiceAvailability ? 'Consultando…' : 'Reintentar consulta' }}</button>
            </div>
            <p v-if="pendingInvoiceOrder?.reservedFor || pendingInvoiceOrder?.type === 'reservation'" class="mt-2 text-sm">La factura se emitirá al entregar el pedido.</p>
            <p v-else class="mt-2 text-sm">El pedido pasará al sistema y la factura se procesará con Plemsi.</p>
            <div class="mt-4 flex flex-wrap justify-end gap-2">
                <BaseButton variant="outline" @click="showInvoiceConfirm = false">Volver</BaseButton>
                <BaseButton variant="outline" @click="confirmInvoiceSubmit(false)">Solo pedido</BaseButton>
                <BaseButton :disabled="!!invoiceAvailabilityError || checkingInvoiceAvailability" @click="confirmInvoiceSubmit(true)">Enviar pedido y factura</BaseButton>
            </div>
        </BaseDialog>
        <CustomerDetailModal v-if="selectedCustomer && showCustomerDetail" :show="showCustomerDetail" :customer="selectedCustomer"
            @close="closeCustomerDetail" @customer-updated="handleCustomerUpdated" />
    </div>
</template>

<script setup lang="ts">
import { appendOrderProducts } from '@/helpers/orderDraft'

import { useOrderPermissions } from '@/composables/useOrderPermissions'
import { useOrderEditorContext } from '@/composables/useOrderEditor'
import AddProductModal from './AddProductModal.vue'
import type { OrderProductAddition } from '@/types/order'
const editor = useOrderEditorContext()
const props = defineProps<{ assistanceDispatchLocked?: boolean; chatActions?: boolean; canSendAddressChoices?: boolean; whatsappContact?: import('@/types/whatsapp').WhatsAppContactPrefill }>()
const emit = defineEmits<{ 'send-address-choices': []; 'draft-message': [text: string] }>()
const showProductModal = ref(false)

import BillingRecipientAccess from '@/components/customers/BillingRecipientAccess.vue'
import { billingRecipientComplete } from '@/composables/useBillingRecipients'
import { useInvoiceResources } from '@/composables/useInvoiceResources'
import type { BillingRecipient } from '@/types/electronicInvoicing'
import { computed, nextTick, onActivated, onDeactivated, onBeforeUnmount, ref, watch } from 'vue'
import { useDialog } from '@/composables/useDialog'
import { useOrderPersistence } from '@/composables/useOrderPersistence'
import { useOrderValidation } from '@/composables/useOrderValidation'
import { useOrderTabs } from '@/composables/useOrderTabs'
import { useOrderSubmission } from '@/composables/useOrderSubmission'
import { useOrderBenefitResolver } from '@/composables/useOrderBenefitResolver'
import { findCustomerOrdersOnSameBusinessDate, type CustomerOrderDateConflictItem } from '@/composables/useCustomerOrderDateConflict'
import { useRouter } from 'vue-router'

import { useToast } from '@/composables/useToast'
import { useFormatting } from '@/composables/useFormatting'
import { customerApi } from '@/services/MainAPI/customerApi'
import { whatsappApi } from '@/services/MainAPI/whatsappApi'
import { discountCodeApi } from '@/services/MainAPI/discountCodeApi'
import { buildWhatsAppOrderConfirmationMessage } from '@/composables/useWhatsAppOrderConfirmation'
import { useBranchPosSettingsStore } from '@/store/branchPosSettings'
import { useAuthStore } from '@/store/auth'
import { useProductsStore } from '@/store/products'
import type { Customer, CustomerAddress } from '@/types/customer'
import type { DraftOrder } from '@/types/order'

// Components
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import OrderNoteDialog from './OrderNoteDialog.vue'
import OrderTabs from '@/components/orders/OrderTabs.vue'
import OrderItemList from '@/components/orders/OrderItemList.vue'
import BaseTimePicker from '@/components/ui/BaseTimePicker.vue'
import CustomerSection from '@/components/customers/CustomerSection.vue'
import OrderFulfillmentBranchSelector from '@/components/orders/OrderFulfillmentBranchSelector.vue'
import CustomerDetailModal from '@/components/customers/CustomerDetailModal.vue'
import PaymentSelector from '@/components/payments/PaymentSelector.vue'

// Icons
import {
    ShoppingCartIcon,
    PaperAirplaneIcon,
    ClipboardDocumentIcon,
    MapPinIcon,
    CalendarDaysIcon, DocumentTextIcon, PencilIcon, ChatBubbleLeftEllipsisIcon, XMarkIcon,
} from '@heroicons/vue/24/outline'
import type { LocalHour } from '@/types/common'
import { DateTimeService } from '@/services/domain/DateTimeService'
import OrderScheduleFields from './OrderScheduleFields.vue'
import { defaultBusinessCalendar as calendar } from '@/utils/datetime'
import { getServerOrderPastScheduleError, orderBusinessHoursWarning, orderCreationScheduleError, orderPastScheduleError, parseOrderTime, reservationScheduleKey, suggestedOrderDelivery } from '@/helpers/orderSchedule'




// Composables
const { ordersStore } = useOrderPersistence()
const { createNewTab, closeTab } = useOrderTabs()
const { submitOrder } = useOrderSubmission()
const { confirmDialog } = useDialog()
const { success, error: showError } = useToast()
const { formatCurrency, formatDateTime } = useFormatting()
const {
    activeDailyPromotion,
    activeLoyaltyStep,
    activeDiscountCode,
    conflictExists: benefitConflictExists,
    copyMessage: benefitCopyMessage,
    resolveBenefits,
    applyDailyPromotion,
    applyLoyaltyBenefit,
    applyDiscountCode,
    clearAppliedBenefit,
} = useOrderBenefitResolver()
const router = useRouter()
const branchPosSettings = useBranchPosSettingsStore()
const authStore = useAuthStore()
const productsStore = useProductsStore()

// State
const showCustomerDetail = ref(false)
const selectedCustomer = ref<Customer | null>(null)
const itemList = ref<InstanceType<typeof OrderItemList> | null>(null)
const showNoteDialog = ref(false)
const isEditingPayment = ref(false)
const guestNameTouched = ref(false)
function saveDraftNotes(notes: string) {
    if (!currentTabId.value) throw new Error('El pedido ya no está disponible.')
    ordersStore.updateOrderNotes(notes)
}
const pastScheduleDialogMessage = ref('')
const scheduleSection = ref<HTMLElement | null>(null)
function displayScheduleDate(value: DraftOrder['prepareAt'] | undefined) {
    if (!value) return null
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date
}
const prepareAtDateLocal = computed(() => displayScheduleDate(currentOrder.value?.prepareAt))
const reservedForDateLocal = computed(() => displayScheduleDate(currentOrder.value?.reservedFor))

const showDuplicateOrderConfirmDialog = ref(false)
const pendingDuplicateConfirmOrder = ref<DraftOrder | null>(null)
const pendingDuplicateConfirmTabId = ref<string | null>(null)
const duplicateConflictOrders = ref<CustomerOrderDateConflictItem[]>([])
const isSubmittingOrder = ref(false)
const isCheckingDuplicateOrderDate = ref(false)
const isSendingWhatsAppConfirmation = ref(false)
const showBenefitConflictDialog = ref(false)
const showDraftBenefitForm = ref(false)
const isValidatingDiscountCode = ref(false)
const manualBenefitReason = ref('')
const manualGiftProductId = ref<number | null>(null)

// Computed
const currentOrder = computed(() => ordersStore.currentOrder)
const currentTabId = computed(() => ordersStore.currentTabId)
watch(() => currentTabId.value, () => { showNoteDialog.value = false; guestNameTouched.value = false; isEditingPayment.value = false })
const scheduleClock = ref(new Date())
watch([prepareAtDateLocal, reservedForDateLocal], ([prepareAt, reservedFor], _, onCleanup) => {
    const firstScheduledTime = Math.min(prepareAt?.getTime() ?? Infinity, reservedFor?.getTime() ?? Infinity)
    const expiresAt = (Math.floor(firstScheduledTime / 60_000) + 1) * 60_000
    let timer: number
    function refreshAtExpiration() {
        scheduleClock.value = new Date()
        const delay = expiresAt - scheduleClock.value.getTime()
        if (Number.isFinite(delay) && delay > 0) {
            timer = window.setTimeout(refreshAtExpiration, Math.min(delay, 2_147_483_647))
        }
    }
    refreshAtExpiration()
    onCleanup(() => window.clearTimeout(timer))
}, { immediate: true })
const scheduleError = computed(() => currentOrder.value ? orderCreationScheduleError(currentOrder.value, scheduleClock.value) : '')
const pastScheduleError = computed(() => currentOrder.value ? orderPastScheduleError(currentOrder.value, scheduleClock.value) : '')
const { canSubmitOrder, orderErrors } = useOrderValidation()
const discountCodeInput = computed(() => currentOrder.value?.discountCodeInput ?? '')
const discountCodeError = computed(() => currentOrder.value?.discountCodeError ?? '')
const hasAppliedBenefit = computed(() => {
    const type = currentOrder.value?.appliedBenefitType
    return !!type && type !== 'None'
})
const permissions = useOrderPermissions()
const canGrantManualGift = computed(() => permissions.canGrantManualGift())
const canGrantManualBenefit = computed(() => authStore.isAdmin || authStore.isSuperadmin)
const giftProducts = computed(() => productsStore.catalogProducts.filter((p) => p.active && p.categoryName.trim().toLocaleLowerCase() === 'regalos'))
const canGiftDelivery = computed(() => currentOrder.value?.type === 'delivery' || (currentOrder.value?.type === 'reservation' && currentOrder.value?.addressId != null))

const appliedBenefitText = computed(() => {
    const order = currentOrder.value
    if (!order?.appliedBenefitType || order.appliedBenefitType === 'None') return ''
    if (order.appliedBenefitLabel) {
        return `Beneficio aplicado: ${order.appliedBenefitLabel}`
    }
    if (order.appliedBenefitType === 'Loyalty') {
        return 'Beneficio aplicado: Fidelizacion'
    }
    if (order.appliedBenefitType === 'DiscountCode') {
        return 'Beneficio aplicado: Codigo promocional'
    }
    return 'Beneficio aplicado: Promo del dia'
})

const showCopyAddressesButton = computed(() => {
    const o = currentOrder.value
    if (!o || (o.type !== 'delivery' && o.type !== 'reservation')) return false
    return o.customerId != null && o.customerId > 0
})

const addressActionLabel = computed(() => props.chatActions ? 'Enviar opciones de dirección por WhatsApp' : 'Copiar direcciones')
const summaryActionLabel = computed(() => props.chatActions ? 'Editar mensaje del pedido en el chat' : 'Copiar mensaje del pedido')

function handleAddressAction() {
    if (props.chatActions) emit('send-address-choices')
    else void copyDeliveryAddressesText()
}

function handleSummaryAction() {
    if (!props.chatActions) { void itemList.value?.copyOrderSummaryToClipboard(); return }
    const text = itemList.value?.buildOrderSummary()
    if (text) emit('draft-message', text)
}

function formatAddressLineForCopy(a: CustomerAddress): string {
    const street = (a.address || '').trim()
    const extra = (a.additionalInfo || '').trim()
    const hood = (a.neighborhoodName || a.neighborhood?.name || '').trim()
    const mid = [street, extra].filter(Boolean).join(', ')
    return hood ? `${mid}, ${hood}` : mid
}

async function copyDeliveryAddressesText() {
    const o = currentOrder.value
    if (!o?.customerId) return
    const customer = getCustomer(o.customerId)
    let addresses: CustomerAddress[] = []
    try {
        const res = await customerApi.getCustomerAddresses(o.customerId)
        addresses = res.isSuccess ? res.data ?? [] : []
    } catch {
        showError('Direcciones', 'No se pudieron cargar las direcciones del cliente.')
        return
    }

    ordersStore.replaceCustomerAddresses(o.customerId, addresses, customer)

    const addrs = addresses.filter((a) => a.address?.trim())
    if (addrs.length === 0) {
        showError('Sin direcciones', 'El cliente no tiene direcciones guardadas.')
        return
    }
    let body: string
    if (addrs.length === 1) {
        body = `¿Entregamos en esta dirección?\n${formatAddressLineForCopy(addrs[0])}`
    } else {
        body =
            `¿Dónde entregamos?\n` +
            addrs.map((a, i) => `${i + 1}- ${formatAddressLineForCopy(a)}`).join('\n')
    }
    try {
        await navigator.clipboard.writeText(body)
        success('Copiado', 2500, 'Texto de direcciones listo para pegar.')
    } catch {
        showError('No se pudo copiar', 'Permite el portapapeles en el navegador o copia manualmente.')
    }
}

async function copyBenefitConflictMessage() {
    try {
        await navigator.clipboard.writeText(benefitCopyMessage.value)
        success('Copiado', 2500, 'Mensaje de beneficios listo para pegar.')
    } catch {
        showError('No se pudo copiar', 'Permite el portapapeles en el navegador o copia manualmente.')
    }
}

function purchasedProductsGrossSubtotal(order: DraftOrder): number {
    return order.orderItems
        .filter((item) =>
            item.isDailyPromotionGift !== true &&
            item.isLoyaltyGift !== true &&
            item.isDiscountCodeGift !== true)
        .reduce((sum, item) => sum + Math.max(0, item.quantity) * Math.max(0, item.unitPrice), 0)
}

function updateDiscountCodeInput(value: string | number | null) {
    ordersStore.setCurrentOrderDiscountCodeInput(String(value || '').toUpperCase())
}

async function validateDiscountCode() {
    const order = currentOrder.value
    if (!order) return
    const code = discountCodeInput.value.trim()
    if (!code) {
        ordersStore.setCurrentOrderActiveDiscountCode(null, 'Ingresa un codigo promocional.')
        return
    }
    const branchId = order.branchId || authStore.branchId || branchPosSettings.loadedBranchId
    if (!branchId) {
        showError('Codigo promocional', 'No hay sucursal activa para validar el codigo.')
        return
    }

    isValidatingDiscountCode.value = true
    try {
        const response = await discountCodeApi.validate(branchId, code, purchasedProductsGrossSubtotal(order))
        if (!response.isSuccess || !response.data) {
            ordersStore.setCurrentOrderActiveDiscountCode(null, response.message || 'Codigo promocional invalido.')
            return
        }
        ordersStore.setCurrentOrderActiveDiscountCode(response.data, null)
        await resolveBenefits()
        if (!benefitConflictExists.value && hasAppliedBenefit.value) {
            showDraftBenefitForm.value = false
        }
    } catch (err: any) {
        ordersStore.setCurrentOrderActiveDiscountCode(null, err?.message || 'Codigo promocional invalido.')
    } finally {
        isValidatingDiscountCode.value = false
    }
}

async function removeDiscountCode() {
    ordersStore.clearCurrentOrderDiscountCode()
    await resolveBenefits()
}

function toggleDraftBenefitForm() {
    showDraftBenefitForm.value = !showDraftBenefitForm.value
    if (showDraftBenefitForm.value && canGrantManualGift.value) void productsStore.ensureCatalogLoaded(currentOrder.value?.branchId)
}

function applyManualGift() {
    const product = giftProducts.value.find((p) => p.id === manualGiftProductId.value)
    if (!product || !ordersStore.applyManualGiftBenefitToCurrentOrder(product, manualBenefitReason.value)) return
    manualBenefitReason.value = ''; manualGiftProductId.value = null; showDraftBenefitForm.value = false
}

function applyManualDelivery() {
    if (!ordersStore.applyManualFreeDeliveryBenefitToCurrentOrder(manualBenefitReason.value)) return
    manualBenefitReason.value = ''; manualGiftProductId.value = null; showDraftBenefitForm.value = false
}

async function clearDraftBenefit() {
    if (currentOrder.value?.appliedBenefitType === 'DiscountCode') {
        ordersStore.clearCurrentOrderDiscountCode()
        ordersStore.setCurrentOrderSelectedBenefit('None')
    } else {
        clearAppliedBenefit()
    }
    showDraftBenefitForm.value = false
    await resolveBenefits()
}

function openBenefitConflictDialog() {
    showBenefitConflictDialog.value = true
}

async function chooseDailyPromotionBenefit() {
    await applyDailyPromotion()
    showDraftBenefitForm.value = false
    showBenefitConflictDialog.value = false
}

async function chooseLoyaltyBenefit() {
    await applyLoyaltyBenefit()
    showDraftBenefitForm.value = false
    showBenefitConflictDialog.value = false
}

async function chooseDiscountCodeBenefit() {
    await applyDiscountCode()
    showDraftBenefitForm.value = false
    showBenefitConflictDialog.value = false
}

function chooseNoBenefit() {
    clearAppliedBenefit()
    showDraftBenefitForm.value = false
    showBenefitConflictDialog.value = false
}

const guestNameError = computed(() => {
    const order = currentOrder.value
    if (!order) return ''
    const remotePickup = order.type === 'onsite'
        && order.branchId !== (order.workspaceBranchId ?? ordersStore.activeBranchId)
    if (!order.guestName?.trim() && (order.type !== 'onsite' || remotePickup)) {
        return remotePickup
            ? 'El nombre de quien recoge es obligatorio para pedidos de otra sucursal'
            : 'El nombre de quien recibe es obligatorio'
    }
    return ''
})

const submitButtonTooltip = computed(() => {
    if (!currentOrder.value) {
        return 'No hay pedido activo'
    }
    if (isEditingPayment.value) return 'Guarda o cancela la edición del pago antes de enviar.'
    if (scheduleError.value) return scheduleError.value

    if (canSubmitOrder.value) {
        return 'Enviar pedido al sistema'
    }

    // Show what's missing
    const errors = orderErrors.value
    if (errors.length === 0) {
        return 'Completando validaciones...'
    }

    if (errors.length === 1) {
        return `Falta: ${errors[0]}`
    }

    return `Faltan ${errors.length} requisitos (click para ver detalles)`
})

const submitButtonDisabled = computed(() => {
    return !canSubmitOrder.value || isSubmittingOrder.value || isCheckingDuplicateOrderDate.value || isEditingPayment.value
        || (!!scheduleError.value && !pastScheduleError.value)
})

const onPrepareAtInput = (time: LocalHour | null | undefined) => {
    if (!currentTabId.value) return
    if (!time) { clearSchedule(); return }
    const prepareDate = DateTimeService.localHourToDate(time)
    const reserveDate = currentOrder.value?.whatsappConversationId && reservedForDateLocal.value
        ? reservedForDateLocal.value
        : suggestedOrderDelivery(prepareDate)
    ordersStore.updateIsLater(true)
    ordersStore.updatePrepareAt(prepareDate)
    ordersStore.updateReservedFor(reserveDate)
}

const onReservedForInput = (time: LocalHour | null | undefined) => {
    if (!currentTabId.value) return
    if (!time) { clearSchedule(); return }
    ordersStore.updateIsLater(true)
    ordersStore.updateReservedFor(DateTimeService.localHourToDate(time))
}

function clearSchedule() {
    if (!currentTabId.value) return
    ordersStore.updateIsLater(false)
}

function updateReservationSchedule(schedule: { prepareAt: Date | null; reservedFor: Date | null }) {
    if (!currentTabId.value) return
    ordersStore.updatePrepareAt(schedule.prepareAt)
    ordersStore.updateReservedFor(schedule.reservedFor)
}

// Methods
const createNewOrder = () => {
    createNewTab()
}

const getCustomer = (customerId: number | null) => {
    if (!customerId) return null
    // Buscar en ordersStore.customers que tiene las direcciones completas
    return ordersStore.customers.find((c: Customer) => c.id === customerId) || null
}

const getAddress = (addressId: number | null, customer: Customer | null) => {
    if (!addressId || !customer) return null
    return customer.addresses?.find((a: CustomerAddress) => a.id === addressId) || null
}

// CustomerSelection y AddressSelection ahora se manejan internamente en CustomerSection (modo 'draft')

const handleViewCustomerDetail = (customer: any) => {
    selectedCustomer.value = customer
    showCustomerDetail.value = true
}

const closeCustomerDetail = () => {
    showCustomerDetail.value = false
    selectedCustomer.value = null
}

const handleCustomerUpdated = () => {
    // Customer updated, refresh if needed
}


const updateGuestName = (name: string) => {
    if (!currentTabId.value) return
    ordersStore.updateGuestName(name)
}

const handleAddProducts = () => {
    if (editor) showProductModal.value = true
}

function addSelectedProducts(products: OrderProductAddition[]) {
    const order = currentOrder.value
    if (!order) return
    appendOrderProducts(order, products)
    ordersStore.recalculateTotals(order)
    ordersStore.saveToLocalStorage()
    showProductModal.value = false
}

async function sendWhatsAppConfirmation() {
    const order = currentOrder.value
    if (!order?.whatsappConversationId || editor) return
    if (order.orderItems.length === 0) {
        showError('WhatsApp', 'Agrega productos antes de enviar la confirmación.')
        return
    }

    isSendingWhatsAppConfirmation.value = true
    try {
        await branchPosSettings.ensureForBranch(order.branchId, { forOrderCreation: true })
        const message = buildWhatsAppOrderConfirmationMessage(
            order,
            branchPosSettings.posCopyMessageEtaPhrase,
        )
        await whatsappApi.sendMessage(order.whatsappConversationId, message)
        success('Resumen previo enviado', 2500, 'El cliente recibió el resumen por WhatsApp.')
        localStorage.setItem('senor-arroz-whatsapp-conversation-tab', String(order.whatsappConversationId))
        if (!editor) await router.push({ name: 'WhatsApp', query: { conversationId: String(order.whatsappConversationId) } })
    } catch (error: any) {
        showError('WhatsApp', error?.message || 'No se pudo enviar la confirmación.')
    } finally {
        isSendingWhatsAppConfirmation.value = false
    }
}

async function loadDuplicateCustomerOrderDateConflicts(order: DraftOrder): Promise<CustomerOrderDateConflictItem[]> {
    if (!order?.customerId) return []
    const targetDate = order.prepareAt ? new Date(order.prepareAt) : new Date()
    if (Number.isNaN(targetDate.getTime())) return []
    isCheckingDuplicateOrderDate.value = true
    try {
        return await findCustomerOrdersOnSameBusinessDate({
            customerId: Number(order.customerId),
            targetDate,
        })
    } finally {
        isCheckingDuplicateOrderDate.value = false
    }
}

function validateScheduleForSubmit(order: DraftOrder): boolean {
    scheduleClock.value = new Date()
    const past = orderPastScheduleError(order, scheduleClock.value)
    if (past) {
        pastScheduleDialogMessage.value = past
        return false
    }
    const error = orderCreationScheduleError(order, scheduleClock.value)
    if (error) showError('Horarios', error)
    return !error
}

async function correctSchedule() {
    pastScheduleDialogMessage.value = ''
    await nextTick()
    scheduleSection.value?.scrollIntoView?.({ block: 'center' })
    scheduleSection.value?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true })
}

let sidebarActive = true
onActivated(() => { sidebarActive = true })
onDeactivated(() => { sidebarActive = false })
onBeforeUnmount(() => { sidebarActive = false })

async function confirmOrderHours(order: DraftOrder) {
    const destination = () => order.whatsappConversationId ? order.branchId : order.branchId || authStore.branchId
    const branchId = destination()
    const owner = authStore.user?.id
    const schedule = reservationScheduleKey(order)
    const stillCurrent = () => sidebarActive && currentOrder.value === order && owner === authStore.user?.id
        && destination() === branchId && reservationScheduleKey(order) === schedule
        && canSubmitOrder.value && !isEditingPayment.value && !benefitConflictExists.value
    if (!stillCurrent()) return false
    if (!branchId) return true
    await branchPosSettings.ensureForBranch(branchId, { forOrderCreation: true, maxAgeMs: 60_000 })
    if (!stillCurrent() || !validateScheduleForSubmit(order)) return false
    if (branchPosSettings.loadedBranchId !== branchId) return true
    const warning = orderBusinessHoursWarning(order, branchPosSettings.businessHours, branchPosSettings.branchName || `#${branchId}`)
    if (!warning) return true
    const confirmed = await confirmDialog({
        ...warning,
        tone: 'warning',
        dismissible: false,
        cancelLabel: 'Volver a editar',
        confirmLabel: 'Continuar con el pedido',
    })
    return confirmed && stillCurrent() && validateScheduleForSubmit(order)
}

async function performSubmitOrder(order: DraftOrder, tabToClose: string | null) {
    if (isSubmittingOrder.value || checkingInvoiceAvailability.value || !validateScheduleForSubmit(order)) return
    if (order.requestElectronicInvoice === undefined && billingRecipientComplete(order.billingRecipient)) {
        checkingInvoiceAvailability.value = true
        invoiceAvailabilityError.value = ''
        try {
            const availability = await invoiceResources.getAvailability(true)
            if (availability.enabled) {
                pendingInvoiceOrder.value = order
                pendingInvoiceTabId.value = tabToClose
                showInvoiceConfirm.value = true
                return
            }
        } catch (error: any) {
            pendingInvoiceOrder.value = order
            pendingInvoiceTabId.value = tabToClose
            invoiceAvailabilityError.value = error?.message || 'No pudimos comprobar la disponibilidad de facturación.'
            showInvoiceConfirm.value = true
            return
        } finally { checkingInvoiceAvailability.value = false }
    }
    if (!validateScheduleForSubmit(order)) return
    isSubmittingOrder.value = true
    try {
        if (!await confirmOrderHours(order)) return
        await submitOrder(order)
        if (tabToClose && !editor) {
            closeTab(tabToClose)
        }
        success('Pedido creado exitosamente', 3000)
    } catch (error: any) {
        const past = getServerOrderPastScheduleError(error)
        if (past) {
            pastScheduleDialogMessage.value = past
            return
        }
        console.error('Error submitting order:', error)
        showError(
            'Error al crear pedido',
            error?.message || ordersStore.error || 'No se pudo crear el pedido. Intenta nuevamente.'
        )
    } finally {
        isSubmittingOrder.value = false
    }
}

const showInvoiceConfirm = ref(false)
const invoiceResources = useInvoiceResources()
const invoiceAvailabilityError = ref(''), checkingInvoiceAvailability = ref(false)
async function retryInvoiceAvailability() {
    checkingInvoiceAvailability.value = true
    try {
        const availability = await invoiceResources.getAvailability(true)
        invoiceAvailabilityError.value = availability.enabled ? '' : 'La facturación no está activada para este negocio.'
    } catch (e) { invoiceAvailabilityError.value = (e as Error).message }
    finally { checkingInvoiceAvailability.value = false }
}
function updateBillingRecipient(recipient: BillingRecipient | null) {
    if (!currentOrder.value) return
    currentOrder.value.billingRecipient = recipient
    currentOrder.value.billingOwnerUserId = authStore.user?.id
    if (!currentOrder.value.posCreationKey) currentOrder.value.requestElectronicInvoice = undefined
    ordersStore.saveToLocalStorage()
}
const pendingInvoiceOrder = ref<DraftOrder | null>(null)
const pendingInvoiceTabId = ref<string | null>(null)
async function confirmInvoiceSubmit(emitInvoice: boolean) {
    const order = pendingInvoiceOrder.value, tab = pendingInvoiceTabId.value
    showInvoiceConfirm.value = false
    if (!order || !validateScheduleForSubmit(order)) return
    order.requestElectronicInvoice = emitInvoice
    ordersStore.saveToLocalStorage()
    await performSubmitOrder(order, tab)
}

async function confirmDuplicateOrderAndSubmit() {
    const order = pendingDuplicateConfirmOrder.value
    const tabToClose = pendingDuplicateConfirmTabId.value
    showDuplicateOrderConfirmDialog.value = false
    pendingDuplicateConfirmOrder.value = null
    pendingDuplicateConfirmTabId.value = null
    duplicateConflictOrders.value = []
    if (!order) return
    await performSubmitOrder(order, tabToClose)
}

function cancelDuplicateOrderAndSubmit() {
    showDuplicateOrderConfirmDialog.value = false
    pendingDuplicateConfirmOrder.value = null
    pendingDuplicateConfirmTabId.value = null
    duplicateConflictOrders.value = []
}

function goToOrderDetail(orderId: number) {
    router.push({ name: 'OrderDetail', params: { id: orderId } })
}

const handleSubmitOrder = async () => {
    if (isEditingPayment.value) {
        showError('Pago en edición', 'Guarda o cancela la edición del pago antes de enviar.')
        return
    }
    if (!currentOrder.value || !validateScheduleForSubmit(currentOrder.value)) return
    await resolveBenefits()
    if (benefitConflictExists.value) {
        showBenefitConflictDialog.value = true
        showError(
            'Beneficio pendiente',
            'Este pedido tiene varios beneficios disponibles. Elige una opcion antes de enviarlo.',
        )
        return
    }

    // Show errors if not valid
    if (!canSubmitOrder.value) {
        if (orderErrors.value.length > 0) {
            showError(
                'No se puede enviar el pedido',
                orderErrors.value.length === 1
                    ? orderErrors.value[0]
                    : `${orderErrors.value.length} requisitos faltantes`
            )

            // Show individual errors if multiple
            if (orderErrors.value.length > 1) {
                orderErrors.value.slice(0, 3).forEach((error: string, index: number) => {
                    setTimeout(() => {
                        showError('Requisito', error)
                    }, (index + 1) * 600)
                })
            }
        }
        return
    }

    // If valid, submit
    if (!currentOrder.value) return
    if (isSubmittingOrder.value || isCheckingDuplicateOrderDate.value) return

    const tabToClose = currentTabId.value
    const order = currentOrder.value
    const conflicts = await loadDuplicateCustomerOrderDateConflicts(order)
    if (!validateScheduleForSubmit(order)) return
    if (conflicts.length > 0) {
        pendingDuplicateConfirmOrder.value = order
        pendingDuplicateConfirmTabId.value = tabToClose
        duplicateConflictOrders.value = conflicts
        showDuplicateOrderConfirmDialog.value = true
        return
    }

    await performSubmitOrder(order, tabToClose)
}



// Watchers
watch(
    () => benefitConflictExists.value,
    (exists) => {
        if (exists) {
            showBenefitConflictDialog.value = true
        } else {
            showBenefitConflictDialog.value = false
        }
    },
)

watch(
    () => {
        const order = currentOrder.value
        if (!order) return ''
        const items = order.orderItems
            .filter((item) =>
                item.isDailyPromotionGift !== true &&
                item.isLoyaltyGift !== true &&
                item.isDiscountCodeGift !== true)
            .map((item) => `${item.productId}:${item.quantity}:${item.unitPrice}:${item.discount}`)
            .join('|')
        return [
            order.tabId,
            order.branchId ?? '',
            order.customerId ?? '',
            order.type,
            order.addressId ?? '',
            order.deliveryFee,
            order.selectedBenefitType ?? '',
            order.activeDiscountCode?.id ?? '',
            items,
        ].join(';')
    },
    () => {
        void resolveBenefits()
    },
    { immediate: true },
)

watch(currentOrder, () => {
    // Ya no necesitamos actualizar refs locales, las props se actualizan automáticamente desde el store
    showCustomerDetail.value = false
}, { immediate: false })

</script>

<style scoped>
.order-sidebar { width: var(--order-sidebar-width); flex-shrink: 0; }
.order-sidebar--embedded { width: 100%; min-width: 0; max-width: 100%; }
.sidebar-summary { display: flex; align-items: center; gap: 0.5rem; min-height: 28px; cursor: pointer; list-style: none; font-size: 0.8125rem; font-weight: 500; color: #374151; border-radius: 6px; }
.sidebar-summary:hover { color: #047857; }
.sidebar-summary:focus-visible { outline: 2px solid #059669; outline-offset: 3px; }
.sidebar-schedule :deep(.dp__input) { min-width: 0; min-height: 32px; padding-block: 5px; border-color: var(--wa-line, #e5e7eb); border-radius: 6px; font-size: 12px; }
@media (pointer: coarse) { .sidebar-schedule :deep(.dp__input) { min-height: 40px; font-size: 16px; } }
@media (max-width: 1023px) { .order-sidebar { width: 100%; min-height: 0; flex: 1; } }
</style>
