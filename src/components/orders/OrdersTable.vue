<template>
    <div class="overflow-x-auto">
        <table class="min-w-[78rem] w-full table-fixed divide-y divide-gray-200">
            <thead class="sticky top-0 z-10 bg-gray-50 shadow-sm">
                <tr>
                    <th scope="col"
                        class="w-[20%] min-w-0 px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                        @click="$emit('sort', 'id')">
                        <div class="flex items-center space-x-1">
                            <span>ID</span>
                            <ArrowsUpDownIcon v-if="sortBy !== 'id'" class="w-4 h-4" />
                            <ChevronUpIcon v-else-if="sortOrder === 'asc'" class="w-4 h-4" />
                            <ChevronDownIcon v-else class="w-4 h-4" />
                        </div>
                    </th>
                    <th scope="col"
                        class="w-[10%] min-w-0 px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Prep / Ent
                    </th>
                    <th scope="col"
                        class="w-[10%] min-w-0 px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Tipo
                    </th>
                    <th scope="col"
                        class="w-[10%] min-w-0 px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                        title="Nombre de quien recibe; si no hay, el del cliente del pedido">
                        Recibe
                    </th>
                    <th scope="col"
                        class="w-[10%] min-w-0 px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Dirección
                    </th>
                    <th scope="col"
                        class="w-[9%] min-w-0 px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Estado
                    </th>
                    <th scope="col"
                        class="w-[8%] min-w-0 px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                        @click="$emit('sort', 'total')">
                        <div class="flex items-center space-x-1">
                            <span>Total</span>
                            <ArrowsUpDownIcon v-if="sortBy !== 'total'" class="w-4 h-4" />
                            <ChevronUpIcon v-else-if="sortOrder === 'asc'" class="w-4 h-4" />
                            <ChevronDownIcon v-else class="w-4 h-4" />
                        </div>
                    </th>
                    <th scope="col"
                        class="w-[19%] min-w-0 px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Pagos
                    </th>
                    <th scope="col"
                        class="w-[7%] min-w-0 px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Domiciliario
                    </th>
                    <th scope="col"
                        class="w-[7%] min-w-0 px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                        @click="$emit('sort', 'createdAt')">
                        <div class="flex items-center space-x-1">
                            <span>Fecha</span>
                            <ArrowsUpDownIcon v-if="sortBy !== 'createdAt'" class="w-4 h-4" />
                            <ChevronUpIcon v-else-if="sortOrder === 'asc'" class="w-4 h-4" />
                            <ChevronDownIcon v-else class="w-4 h-4" />
                        </div>
                    </th>
                </tr>
            </thead>
            <tbody v-if="loading" class="bg-white divide-y divide-gray-200">
                <tr>
                    <td colspan="10" class="px-3 py-12 text-center text-gray-500">
                        <div class="flex justify-center">
                            <BaseLoading size="md" />
                        </div>
                    </td>
                </tr>
            </tbody>
            <tbody v-else-if="!orders || orders.length === 0" class="bg-white divide-y divide-gray-200">
                <tr>
                    <td colspan="10" class="px-3 py-12 text-center text-gray-500">
                        No se encontraron pedidos
                    </td>
                </tr>
            </tbody>
            <TransitionGroup v-else name="order-row" tag="tbody" class="bg-white divide-y divide-gray-200">
                <tr v-for="order in orders" :key="order.id" class="hover:bg-gray-50 transition-colors">
                    <!-- ID + productos (máx. 2 ítems + ....; hasta 2 líneas por nombre) -->
                    <td class="min-w-0 px-3 py-2 align-top">
                        <div class="contextual-action-group flex items-start gap-1.5 min-w-0 w-full">
                            <router-link :to="{ name: 'OrderDetail', params: { id: order.id }, query: detailQuery }"
                                class="shrink-0 text-sm font-medium text-emerald-600 hover:text-emerald-700 hover:underline whitespace-nowrap tabular-nums">
                                #{{ order.id }}
                            </router-link>
                            <OrderSourceBadge :source="order.orderSource" />
                            <button v-if="useOrderTracking && canViewDeliveryLocation(order)" type="button"
                                class="shrink-0 rounded px-1 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200 hover:bg-emerald-50"
                                :aria-label="`Ver ubicación del pedido ${order.id}`"
                                @click.stop="emit('track-order', order)">
                                Ver ubicación
                            </button>
                            <router-link
                                v-else-if="canViewDeliveryLocation(order)"
                                :to="deliveryLocationRoute(order)"
                                class="contextual-hover-action flex shrink-0 items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200 transition hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                                :aria-label="`Ver ubicación del pedido ${order.id}`"
                                title="Ver ubicación">
                                <MapPinIcon class="h-3 w-3" />
                                <span>Ver ubicación</span>
                            </router-link>
                            <OrderSummaryLines :lines="order.summaryLines" />
                        </div>
                    </td>

                    <!-- Hora de reserva / preparación -->
                    <td class="min-w-0 px-3 py-2 align-top">
                        <div class="space-y-0.5 text-[11px] leading-tight tabular-nums">
                            <div v-if="order.reservedFor" class="flex items-center gap-1 text-gray-700">
                                <span class="text-[10px] uppercase tracking-wide text-gray-400">Res</span>
                                <span>{{ formatTime(order.reservedFor) }}</span>
                            </div>
                            <div v-if="order.prepareAt" class="flex items-center gap-1 text-gray-700">
                                <span class="text-[10px] uppercase tracking-wide text-gray-400">Prep</span>
                                <span>{{ formatTime(order.prepareAt) }}</span>
                            </div>
                            <span v-if="!order.reservedFor && !order.prepareAt" class="text-gray-300">—</span>
                        </div>
                    </td>

                    <!-- Tipo - CLICKEABLE -->
                    <td class="min-w-0 px-3 py-2 whitespace-nowrap">
                        <button type="button" @click.stop="$emit('edit-type', order)"
                            class="hover:opacity-80 transition-opacity cursor-pointer">
                            <OrderTypeBadge :type="order.type" :display-name="order.typeDisplayName" />
                        </button>
                        <!-- Botón abono para reservas activas -->
                        <button type="button"
                            v-if="order.type === 'reservation' && order.status !== 'cancelled' && order.status !== 'delivered'"
                            @click.stop="$emit('add-deposit', order)"
                            class="mt-1 text-xs text-amber-600 hover:text-amber-800 underline decoration-dotted block"
                        >
                            + Abono
                        </button>
                    </td>

                    <!-- Quien recibe (guestName); respaldo nombre del cliente del pedido -->
                    <td class="min-w-0 px-3 py-2">
                        <div class="flex items-start gap-1">
                            <button type="button" class="text-left hover:text-emerald-600 transition-colors min-w-0 flex-1"
                                @click.stop="$emit('edit-customer', order)">
                                <div v-if="orderListRecipientDisplayName(order)"
                                    class="text-sm font-medium text-gray-900 hover:underline truncate"
                                    :title="orderListRecipientDisplayTitle(order)">
                                    {{ orderListRecipientDisplayName(order) }}
                                </div>
                                <span v-else class="text-sm text-gray-400 italic hover:underline">Sin nombre</span>
                                <div v-if="orderCustomerContact(order)" class="text-sm text-gray-500 tabular-nums truncate">
                                    {{ orderCustomerContact(order)?.value }}
                                </div>
                            </button>
                            <button v-if="useWhatsAppContact && (order.hasWhatsAppConversation || orderCustomerContact(order))"
                                type="button"
                                class="inline-flex size-8 shrink-0 items-center justify-center rounded text-emerald-700 transition-colors hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-600"
                                title="Abrir en WhatsApp" aria-label="Abrir en WhatsApp"
                                @click.stop="emit('open-whatsapp', order.id)">
                                <svg class="size-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.174.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.76-1.653-2.058-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.521.149-.173.198-.297.298-.496.099-.198.05-.372-.025-.521-.075-.149-.669-1.611-.916-2.206-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.095 3.2 5.076 4.487.71.306 1.263.489 1.694.626.712.226 1.36.194 1.871.118.57-.085 1.758-.719 2.007-1.413.248-.694.248-1.29.173-1.413-.074-.124-.272-.198-.57-.347M12.05 21.785h-.004a9.87 9.87 0 0 1-5.031-1.377l-.361-.214-3.741.982.998-3.648-.235-.374A9.86 9.86 0 0 1 2.165 11.9c.002-5.45 4.437-9.884 9.889-9.884a9.82 9.82 0 0 1 6.987 2.9 9.82 9.82 0 0 1 2.893 6.99c-.003 5.45-4.436 9.885-9.884 9.885m8.413-18.3A11.82 11.82 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.653a11.89 11.89 0 0 0 5.684 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.82 11.82 0 0 0-3.48-8.413Z" />
                                </svg>
                            </button>
                            <button v-else-if="!useWhatsAppContact && orderCustomerContact(order)" type="button"
                                class="flex-shrink-0 rounded p-0.5 text-gray-400 transition-colors hover:bg-emerald-50 hover:text-emerald-600"
                                :title="orderCustomerContact(order)?.isPhone ? 'Copiar teléfono' : 'Copiar usuario WhatsApp'"
                                :aria-label="orderCustomerContact(order)?.isPhone ? 'Copiar teléfono' : 'Copiar usuario WhatsApp'"
                                @click.stop="copyCustomerContact(order)">
                                <ClipboardDocumentIcon class="size-4" aria-hidden="true" />
                            </button>
                        </div>
                    </td>

                    <!-- Dirección (clickeable; columna estrecha: prioridad a productos) -->
                    <td class="min-w-0 px-3 py-2">
                        <button type="button" v-if="order.addressDescription || order.addressAdditionalInfo"
                            class="text-left text-sm text-gray-900 hover:text-emerald-600 hover:underline transition-colors w-full min-w-0"
                            @click.stop="$emit('edit-address', order)">
                            <span class="block truncate" :title="order.addressDescription || ''">{{ order.addressDescription || '—' }}</span>
                            <span v-if="order.addressAdditionalInfo"
                                class="block text-xs text-gray-500 font-normal truncate mt-0.5"
                                :title="order.addressAdditionalInfo">{{
                                    order.addressAdditionalInfo }}</span>
                        </button>
                        <span v-else class="text-sm text-gray-400 italic">-</span>
                    </td>

                    <!-- Estado (clickeable para cambiar) -->
                    <td class="min-w-0 px-3 py-2 whitespace-nowrap">
                        <OrderStatusBadge :status="order.status" :display-name="order.statusDisplayName"
                            :status-time="getStatusTime(order)" :clickable="order.status !== 'cancelled'"
                            @click="$emit('change-status', order)" />
                        <span
                            v-if="order.status === 'delivered' && order.wasAutomaticallyDelivered"
                            class="ml-1 inline-flex items-center gap-0.5 rounded-full bg-sky-50 px-1 py-0.5 align-middle text-[9px] font-semibold uppercase tracking-wide text-sky-700 ring-1 ring-inset ring-sky-200"
                            aria-label="Entrega automática por GPS"
                            title="Entrega automática por GPS"
                        >
                            <MapPinIcon class="h-2.5 w-2.5" />
                            Auto
                        </span>
                        <button
                            v-if="order.status === 'ready' && permissions.canChangeStatus(order, 'in_preparation')"
                            type="button"
                            class="mt-1 block text-[11px] font-medium text-amber-700 hover:text-amber-900 underline decoration-dotted"
                            @click.stop="$emit('return-to-preparation', order)"
                        >
                            Volver a preparación
                        </button>
                        <button
                            v-if="permissions.canUncancel(order)"
                            type="button"
                            class="mt-1 block text-[11px] font-medium text-emerald-700 hover:text-emerald-900 underline decoration-dotted"
                            @click.stop="$emit('uncancel-order', order)"
                        >
                            Descancelar
                        </button>
                    </td>

                    <!-- Total -->
                    <td class="min-w-0 px-3 py-2 whitespace-nowrap">
                        <div class="text-sm font-medium text-gray-900">
                            {{ formatCurrency(order.total) }}
                        </div>
                        <div v-if="order.appliedBenefitLabel || order.loyaltyRuleName" class="mt-1 max-w-[8rem] truncate text-[11px] font-medium text-emerald-700"
                            :title="order.appliedBenefitLabel || order.loyaltyRuleName || ''">
                            {{ order.appliedBenefitLabel || order.loyaltyRuleName }}
                        </div>
                    </td>

                    <!-- Pagos -->
                    <td class="min-w-0 px-3 py-2">
                        <div class="space-y-1">
                            <!-- Abonos de reserva (anticipos) -->
                            <div
                                v-if="(order.reservationDeposits?.length ?? 0) > 0"
                                class="space-y-1"
                            >
                                <ReservationDepositCompactRow
                                    v-for="d in (order.reservationDeposits ?? [])"
                                    :key="d.id"
                                    :deposit="d"
                                    :show-edit-remove="canEditReservationDeposit(order, d)"
                                    @edit="(dep) => emit('edit-reservation-deposit', order, dep)"
                                    @remove="(dep) => emit('remove-reservation-deposit', order, dep)"
                                />
                            </div>
                            <!-- Bank Payments -->
                            <div v-if="order.bankPayments && order.bankPayments.length > 0" class="space-y-1">
                                <div v-for="payment in order.bankPayments" :key="payment.id" class="flex items-center gap-1">
                                    <OrderBankPaymentRow class="min-w-0 flex-1"
                                        :payment="payment" density="compact" variant="table"
                                        :reconciliation-status="props.reconciliationStates && props.reconciliationBanks?.includes(payment.bankId)
                                            ? props.reconciliationStates[payment.id] ?? 'pending' : undefined"
                                    :show-verify-action="showVerifyBankAction(order)"
                                    :show-unverify-action="showUnverifyBankAction(order)"
                                    :show-edit-remove="permissions.canEditPayments(order)"
                                    :show-verification-badge="false" @verify="emit('verify-bank-payment', order, payment)"
                                    @unverify="emit('verify-bank-payment', order, payment)"
                                    @review="emit('review-bank-payment', order, payment)"
                                    @edit="emit('edit-bank-payment', order, $event)"
                                        @remove="emit('remove-bank-payment', order, $event)" />
                                    <button v-if="props.reconciliationBanks?.includes(payment.bankId) &&
                                        (payment.isVerified || props.reconciliationStates?.[payment.id] !== 'review')" type="button"
                                        class="inline-grid size-8 shrink-0 place-items-center rounded-md border focus-visible:outline focus-visible:outline-2"
                                        title="Revisar transferencia" :aria-label="`Revisar transferencia del pedido #${order.id}`"
                                        @click="emit('review-bank-payment', order, payment)">
                                        <MagnifyingGlassIcon class="size-4" aria-hidden="true" />
                                    </button>
                                </div>
                            </div>

                            <!-- App Payments -->
                            <div v-if="order.appPayments && order.appPayments.length > 0" class="space-y-1">
                                <OrderAppPaymentRow v-for="payment in order.appPayments" :key="payment.id"
                                    :payment="payment" :show-settle-actions="showSettleAppActions(order)"
                                    :show-unsettle-action="showUnsettleAppAction(order)"
                                    @settle="emit('settle-app-payment', order, payment)"
                                    @unsettle="emit('settle-app-payment', order, payment)" />
                            </div>

                            <!-- Efectivo en tienda: siempre visible si aplica (junto con banco/app) -->
                            <div v-if="order.paidInStoreCash" class="flex flex-wrap items-center gap-1">
                                <PaidInStoreCashCompactRow
                                    :amount="order.paidInStoreCashAmount ?? null"
                                    :max-amount="paidInStoreCashCap(order)"
                                    :show-edit-remove="permissions.canEditPayments(order)"
                                    :disabled="savingPaidInStoreId === order.id"
                                    @edit="emit('edit-paid-in-store-cash', order)"
                                    @remove="emit('remove-paid-in-store-cash', order)" />
                            </div>

                            <!-- Atajos disponibles mientras exista saldo pendiente -->
                            <div v-if="showQuickPaymentActions(order)"
                                class="flex flex-wrap items-center gap-1">
                                <button v-if="showPaidInStoreQuickButton(order)" type="button"
                                    class="text-[11px] font-medium text-amber-800 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded px-1.5 py-0.5 disabled:opacity-50"
                                    :disabled="savingPaidInStoreId === order.id"
                                    @click.stop="quickMarkPaidInStore(order)">
                                    {{ savingPaidInStoreId === order.id ? '…' : 'Pagó?' }}
                                </button>
                                <button
                                    v-for="bank in (props.quickBanks || []).slice(0, 2)"
                                    :key="bank.id"
                                    type="button"
                                    class="text-[11px] text-blue-600 hover:text-blue-800 underline decoration-dotted"
                                    @click.stop="emit('quick-bank-transfer', order, bank.id)">
                                    {{ formatQuickLabel(bank.name) }}
                                </button>
                            </div>
                        </div>
                    </td>

                    <!-- Domiciliario (clickeable para asignar/cambiar) -->
                    <td class="contextual-action-group min-w-0 px-3 py-2">
                        <div class="flex min-w-0 items-start gap-1">
                            <button type="button" :disabled="!canAssignDeliveryman(order)" :class="[
                                'text-left transition-colors min-w-0 flex-1',
                                canAssignDeliveryman(order)
                                    ? 'hover:text-emerald-600 cursor-pointer'
                                    : 'cursor-not-allowed opacity-50'
                            ]" @click.stop="canAssignDeliveryman(order) && $emit('assign-delivery', order)">
                                <div v-if="order.deliveryManName" class="text-sm text-gray-900 truncate"
                                    :class="{ 'hover:underline': canAssignDeliveryman(order) }"
                                    :title="order.deliveryManName">
                                    {{ order.deliveryManName }}
                                </div>
                                <div v-else class="text-sm text-gray-400 italic"
                                    :class="{ 'hover:underline': canAssignDeliveryman(order) }">
                                    {{ canAssignDeliveryman(order) ? 'Asignar' : 'N/A' }}
                                </div>
                            </button>
                            <button
                                v-if="canCopyDeliveryInquiry(order)"
                                type="button"
                                class="contextual-hover-action shrink-0 rounded p-1 text-gray-400 transition hover:bg-emerald-50 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                                :aria-label="`Copiar mensaje sobre el pedido ${order.id}`"
                                title="Copiar mensaje"
                                @click.stop="copyDeliveryInquiry(order)">
                                <ClipboardDocumentIcon class="h-4 w-4" />
                            </button>
                        </div>
                    </td>

                    <!-- Fecha -->
                    <td class="min-w-0 px-3 py-2 whitespace-nowrap">
                        <div class="text-xs text-gray-900">{{ formatDate(order.createdAt) }}</div>
                        <div class="text-xs text-gray-500">{{ formatTime(order.createdAt) }}</div>
                    </td>
                </tr>
            </TransitionGroup>
        </table>
    </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { OrderListItem, OrderBankPaymentDetail, OrderAppPaymentDetail } from '@/types/order'
import type { ReservationDeposit } from '@/types/reservationDeposit'
import type { Bank } from '@/types/bank'
import OrderStatusBadge from './OrderStatusBadge.vue'
import OrderTypeBadge from './OrderTypeBadge.vue'
import OrderSourceBadge from './OrderSourceBadge.vue'
import BaseLoading from '@/components/ui/BaseLoading.vue'
import OrderBankPaymentRow from '@/components/payments/OrderBankPaymentRow.vue'
import OrderAppPaymentRow from '@/components/payments/OrderAppPaymentRow.vue'
import PaidInStoreCashCompactRow from '@/components/orders/PaidInStoreCashCompactRow.vue'
import ReservationDepositCompactRow from '@/components/reservations/ReservationDepositCompactRow.vue'
import OrderSummaryLines from '@/components/orders/OrderSummaryLines.vue'
import { useFormatting, getStatusTimeFromRecord } from '@/composables/useFormatting'
import { useOrderPermissions } from '@/composables/useOrderPermissions'
import {
    orderListRecipientDisplayName,
    orderListRecipientDisplayTitle,
} from '@/utils/orderRecipientDisplay'
import { defaultBusinessCalendar } from '@/utils/datetime'
import { useToast } from '@/composables/useToast'
import { orderApi } from '@/services/MainAPI/orderApi'
import { orderCashToCollect, sumPaymentsAmounts } from '@/utils/orderCashToCollect'
import { buildDeliveryInquiryMessage } from '@/utils/deliveryInquiryMessage'
import { orderCustomerContact } from '@/helpers/orderCustomerContact'
import {
    ArrowsUpDownIcon,
    ChevronUpIcon,
    ChevronDownIcon,
    ClipboardDocumentIcon,
    MagnifyingGlassIcon,
    MapPinIcon,
} from '@heroicons/vue/24/outline'

interface Props {
    orders: OrderListItem[]
    loading?: boolean
    sortBy?: 'id' | 'total' | 'createdAt'
    sortOrder?: 'asc' | 'desc'
    reconciliationBanks?: number[]
    reconciliationStates?: Record<number, import('@/types/bank').BankReconciliationBucket>
    quickBanks?: Array<Pick<Bank, 'id' | 'name'>>
    useOrderTracking?: boolean
    useWhatsAppContact?: boolean
    detailQuery?: Record<string, string>
    /** Si true, muestra acción rápida “Pagó” (listado de pedidos). */
    enablePaidInStoreQuickAction?: boolean
    /** Si true, liquidar/desliquidar app desde la columna Pagos (solo listado; requiere handler en el padre). */
    enableAppSettleQuickAction?: boolean
}

const props = withDefaults(defineProps<Props>(), {
    enablePaidInStoreQuickAction: false,
    enableAppSettleQuickAction: false,
    useOrderTracking: false,
    detailQuery: () => ({}),
})

const permissions = useOrderPermissions()

const emit = defineEmits<{
    'open-whatsapp': [orderId: number]
    'track-order': [order: OrderListItem]
    'edit-customer': [order: OrderListItem]
    'edit-address': [order: OrderListItem]
    'change-status': [order: OrderListItem]
    'return-to-preparation': [order: OrderListItem]
    'uncancel-order': [order: OrderListItem]
    'assign-delivery': [order: OrderListItem]
    'edit-type': [order: OrderListItem]
    'verify-bank-payment': [order: OrderListItem, payment: OrderBankPaymentDetail]
    'review-bank-payment': [order: OrderListItem, payment: OrderBankPaymentDetail]
    'settle-app-payment': [order: OrderListItem, payment: OrderAppPaymentDetail]
    'edit-bank-payment': [order: OrderListItem, payment: OrderBankPaymentDetail]
    'remove-bank-payment': [order: OrderListItem, payment: OrderBankPaymentDetail]
    'quick-bank-transfer': [order: OrderListItem, bankId: number]
    'add-deposit': [order: OrderListItem]
    'edit-reservation-deposit': [order: OrderListItem, deposit: ReservationDeposit]
    'remove-reservation-deposit': [order: OrderListItem, deposit: ReservationDeposit]
    'paid-in-store-updated': [order: OrderListItem]
    'edit-paid-in-store-cash': [order: OrderListItem]
    'remove-paid-in-store-cash': [order: OrderListItem]
    sort: [column: 'id' | 'total' | 'createdAt']
}>()

const { formatCurrency } = useFormatting()
const { success, error } = useToast()

const savingPaidInStoreId = ref<number | null>(null)

const canEditReservationDeposit = (order: OrderListItem, deposit: ReservationDeposit): boolean =>
    permissions.canEditPayments(order) &&
    order.status !== 'delivered' && order.status !== 'cancelled' &&
    !order.appPayments.some(payment => payment.sourceReservationDepositId === deposit.id &&
        (payment.isSettled || payment.isReversed))

const showPaidInStoreQuickButton = (order: OrderListItem): boolean =>
    props.enablePaidInStoreQuickAction &&
    order.status !== 'cancelled' &&
    permissions.canEditPayments(order) &&
    order.paidInStoreCash !== true &&
    orderCashToCollect(
        order.total,
        { bankPayments: order.bankPayments, appPayments: order.appPayments, reservationDeposits: order.reservationDeposits },
        { floorAtZero: true },
    ) > 0

const showQuickPaymentActions = (order: OrderListItem): boolean =>
    order.paidInStoreCash !== true &&
    order.status !== 'cancelled' &&
    permissions.canEditPayments(order) &&
    orderCashToCollect(
        order.total,
        { bankPayments: order.bankPayments, appPayments: order.appPayments, reservationDeposits: order.reservationDeposits },
        { floorAtZero: true },
    ) > 0

async function quickMarkPaidInStore(order: OrderListItem) {
    if (!showPaidInStoreQuickButton(order)) return
    savingPaidInStoreId.value = order.id
    try {
        const updated = await orderApi.setPaidInStoreCash(order.id, true, undefined, order)
        const u = updated as unknown as {
            paidInStoreCash?: boolean
            paidInStoreCashAt?: string | null
            paidInStoreCashAmount?: number | null
            updatedAt?: string
        }
        const patched: OrderListItem = {
            ...order,
            paidInStoreCash: Boolean(u.paidInStoreCash),
            paidInStoreCashAt: u.paidInStoreCashAt ?? null,
            paidInStoreCashAmount:
                typeof u.paidInStoreCashAmount === 'number' ? u.paidInStoreCashAmount : null,
            updatedAt: u.updatedAt ?? order.updatedAt,
        }
        emit('paid-in-store-updated', patched)
        success('Pagó en tienda', 3500, 'Pedido marcado como pagado en efectivo en sucursal')
    } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'No se pudo actualizar'
        error('Error', msg)
    } finally {
        savingPaidInStoreId.value = null
    }
}

async function copyCustomerContact(order: OrderListItem) {
    const contact = orderCustomerContact(order)
    if (!contact) return
    try {
        await navigator.clipboard.writeText(contact.value)
        success(contact.isPhone ? 'Teléfono copiado' : 'Usuario WhatsApp copiado', 2500, contact.value)
    } catch {
        error('No se pudo copiar', 'Permite el acceso al portapapeles o copia el contacto manualmente.')
    }
}

const canViewDeliveryLocation = (order: OrderListItem): boolean =>
    order.type === 'delivery' && order.status === 'on_the_way'

const deliveryLocationRoute = (order: OrderListItem) => ({
    name: 'DeliverymenManagement',
    query: {
        orderId: String(order.id),
        branchId: String(order.branchId),
        date: defaultBusinessCalendar.formatYmd(order.createdAt),
    },
})

const canCopyDeliveryInquiry = (order: OrderListItem): boolean =>
    order.type === 'delivery'
    && order.status === 'on_the_way'
    && Boolean(order.deliveryManName?.trim())

async function copyDeliveryInquiry(order: OrderListItem) {
    const deliverymanName = order.deliveryManName?.trim()
    if (!deliverymanName) return
    const message = buildDeliveryInquiryMessage({
        deliverymanName,
        orderId: order.id,
        addressDescription: order.addressDescription,
        addressAdditionalInfo: order.addressAdditionalInfo,
    })
    try {
        await navigator.clipboard.writeText(message)
        success('Mensaje copiado', 2500, `Pedido #${order.id}`)
    } catch {
        error('No se pudo copiar', 'Permite el acceso al portapapeles o copia el mensaje manualmente.')
    }
}

const formatDate = (dateString: string): string => defaultBusinessCalendar.formatDateShort(dateString)

const formatTime = (dateString: string): string => defaultBusinessCalendar.formatTime12h(dateString)

const showVerifyBankAction = (order: OrderListItem): boolean =>
    permissions.canVerifyPayments() && order.status !== 'cancelled'

const showUnverifyBankAction = (order: OrderListItem): boolean =>
    permissions.canUnverifyPayments() && order.status !== 'cancelled'

const showSettleAppActions = (order: OrderListItem): boolean =>
    props.enableAppSettleQuickAction &&
    permissions.canSettleAppPayments() &&
    order.status !== 'cancelled'

const showUnsettleAppAction = (order: OrderListItem): boolean =>
    props.enableAppSettleQuickAction &&
    permissions.canUnsettleAppPayments() &&
    order.status !== 'cancelled'

// Valida si se puede asignar domiciliario al pedido
const canAssignDeliveryman = (order: OrderListItem): boolean => {
    const typeOk = order.type === 'delivery' || order.type === 'onsite'
    return typeOk && ['ready', 'on_the_way', 'delivered'].includes(order.status)
}

// Obtiene la fecha del estado actual del pedido
const getStatusTime = (order: OrderListItem): string | undefined => {
    return getStatusTimeFromRecord(order.statusTimes, order.status)
}

const formatQuickLabel = (bankName: string): string => {
    const base = `Transf ${bankName}`
    return base.length > 13 ? base.slice(0, 13) : base
}

function paidInStoreCashCap(order: OrderListItem): number {
    const bank = sumPaymentsAmounts(order.bankPayments)
    const app = sumPaymentsAmounts(order.appPayments)
    return Math.max(0, order.total - bank - app)
}

</script>

<style scoped>
.contextual-hover-action {
    opacity: 1;
}

.order-row-move,
.order-row-enter-active,
.order-row-leave-active {
    transition: transform 460ms cubic-bezier(0.22, 1, 0.36, 1), opacity 460ms ease-out;
}

.order-row-leave-active {
    position: absolute;
    display: table;
    width: 100%;
    z-index: 0;
}

.order-row-leave-to {
    opacity: 0;
    transform: translateX(2rem);
}

@media (hover: hover) and (pointer: fine) {
    .contextual-hover-action {
        opacity: 0;
    }

    .contextual-action-group:hover .contextual-hover-action,
    .contextual-action-group:focus-within .contextual-hover-action {
        opacity: 1;
    }
}
</style>
