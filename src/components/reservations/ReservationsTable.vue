<template>
    <div class="min-h-0 h-full overflow-x-auto">
        <table class="min-w-[93rem] w-full table-fixed divide-y divide-gray-200">
            <thead class="sticky top-0 z-10 bg-gray-50 shadow-sm">
                <tr>
                    <th scope="col"
                        class="w-[7%] px-2.5 py-2 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-500 cursor-pointer hover:bg-gray-100"
                        @click="$emit('sort', 'id')">
                        <div class="flex items-center gap-1">
                            <span>ID</span>
                            <ArrowsUpDownIcon v-if="sortBy !== 'id'" class="w-3 h-3" />
                            <ChevronUpIcon v-else-if="sortOrder === 'asc'" class="w-3 h-3" />
                            <ChevronDownIcon v-else class="w-3 h-3" />
                        </div>
                    </th>
                    <th scope="col"
                        class="w-[14%] px-2.5 py-2 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-500">
                        Productos
                    </th>
                    <th scope="col"
                        class="w-[14%] px-2.5 py-2 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-500">
                        Cliente / tel.
                    </th>
                    <th scope="col"
                        class="w-[14%] px-2.5 py-2 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-500">
                        Dirección
                    </th>
                    <th scope="col"
                        class="w-[11%] px-2.5 py-2 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-500 cursor-pointer hover:bg-gray-100"
                        @click="$emit('sort', 'reservedFor')">
                        <div class="flex items-center gap-1">
                            <CalendarDaysIcon class="w-3.5 h-3.5 text-amber-500" />
                            <span>Evento</span>
                            <ArrowsUpDownIcon v-if="sortBy !== 'reservedFor'" class="w-3 h-3" />
                            <ChevronUpIcon v-else-if="sortOrder === 'asc'" class="w-3 h-3" />
                            <ChevronDownIcon v-else class="w-3 h-3" />
                        </div>
                    </th>
                    <th scope="col"
                        class="w-[11%] px-2.5 py-2 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-500 cursor-pointer hover:bg-gray-100"
                        @click="$emit('sort', 'prepareAt')">
                        <div class="flex items-center gap-1">
                            <span>Preparación</span>
                            <ArrowsUpDownIcon v-if="sortBy !== 'prepareAt'" class="w-3 h-3" />
                            <ChevronUpIcon v-else-if="sortOrder === 'asc'" class="w-3 h-3" />
                            <ChevronDownIcon v-else class="w-3 h-3" />
                        </div>
                    </th>
                    <th scope="col"
                        class="w-[10%] px-2.5 py-2 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-500">
                        Total
                    </th>
                    <th scope="col"
                        class="w-[12%] px-2.5 py-2 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-500">
                        Abonos
                    </th>
                    <th scope="col"
                        class="w-[12%] px-2.5 py-2 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-500">
                        Verificación
                    </th>
                    <th scope="col"
                        class="w-[7%] px-2.5 py-2 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-500">
                        Registro
                    </th>
                </tr>
            </thead>
            <tbody class="bg-white divide-y divide-gray-100">
                <tr v-if="loading">
                    <td colspan="10" class="px-4 py-10 text-center text-gray-500">
                        <div class="flex justify-center">
                            <BaseLoading size="md" />
                        </div>
                    </td>
                </tr>
                <tr v-else-if="!reservations || reservations.length === 0">
                    <td colspan="10" class="px-4 py-10 text-center text-gray-500">
                        No se encontraron reservas
                    </td>
                </tr>
                <tr v-else v-for="reservation in reservations" :key="reservation.id"
                    class="hover:bg-gray-50/80 transition-colors">
                    <td class="px-2.5 py-2 align-top">
                        <router-link :to="{ name: 'OrderDetail', params: { id: reservation.id } }"
                            class="text-sm font-medium text-emerald-600 hover:text-emerald-700 hover:underline tabular-nums">
                            #{{ reservation.id }}
                        </router-link>
                    </td>

                    <td class="px-2.5 py-2 align-top">
                        <OrderSummaryLines :lines="reservation.summaryLines" :max-lines="2" />
                    </td>

                    <td class="px-2.5 py-2 align-top">
                        <button class="block w-full min-w-0 text-left hover:text-emerald-600 transition-colors"
                            @click.stop="$emit('edit-customer', reservation)">
                            <div class="truncate text-xs text-gray-600 tabular-nums hover:underline"
                                :title="orderListRecipientDisplayTitle(reservation)">
                                <span v-if="orderListRecipientDisplayName(reservation)" class="font-medium text-gray-900">
                                    {{ orderListRecipientDisplayName(reservation) }}
                                </span>
                                <span v-else class="italic">Sin nombre</span>
                                <span v-if="reservation.customerPhone"> · {{ reservation.customerPhone }}</span>
                            </div>
                        </button>
                    </td>

                    <td class="px-2.5 py-2 align-top">
                        <button v-if="reservation.addressDescription"
                            class="block w-full min-w-0 text-left hover:text-emerald-600 transition-colors"
                            @click.stop="$emit('edit-address', reservation)">
                            <div class="truncate text-xs text-gray-900 hover:underline">
                                {{ reservation.addressDescription || '-' }}
                            </div>
                        </button>
                        <span v-else class="text-xs text-gray-600">
                            {{ reservation.addressId ? 'Sin descripción' : 'Recogida en sede' }}
                        </span>
                    </td>

                    <td class="px-2.5 py-2 align-top">
                        <div v-if="reservation.reservedFor">
                            <div :class="[
                                'truncate text-xs font-semibold leading-tight',
                                isUpcoming(reservation.reservedFor) ? 'text-amber-700' : 'text-gray-700',
                            ]">
                                {{ formatDate(reservation.reservedFor) }} · <span class="text-gray-500">{{ formatTime(reservation.reservedFor) }}</span>
                            </div>
                        </div>
                        <span v-else class="text-xs text-gray-400 italic">-</span>
                    </td>

                    <td class="px-2.5 py-2 align-top">
                        <div v-if="reservation.prepareAt">
                            <div class="truncate text-xs text-gray-700 leading-tight">
                                {{ formatDate(reservation.prepareAt) }} · <span class="text-gray-500">{{ formatTime(reservation.prepareAt) }}</span>
                            </div>
                        </div>
                        <span v-else class="text-xs text-gray-400 italic">-</span>
                    </td>

                    <td class="px-2.5 py-2 align-top">
                        <div class="space-y-0.5">
                            <div class="text-sm font-semibold tabular-nums text-gray-900">
                                {{ formatCurrency(reservation.total) }}
                            </div>
                            <div class="text-[10px] uppercase tracking-wide text-gray-400">
                                total
                            </div>
                        </div>
                    </td>

                    <td class="px-2.5 py-2 align-top">
                        <div class="space-y-1">
                            <div v-if="(reservation.reservationDeposits?.length ?? 0) > 0" class="space-y-1">
                                <ReservationDepositCompactRow
                                    v-for="d in (reservation.reservationDeposits ?? [])"
                                    :key="d.id"
                                    :deposit="d"
                                    :show-edit-remove="permissions.canEditPayments(reservation)"
                                    @edit="(dep) => $emit('edit-reservation-deposit', reservation, dep)"
                                    @remove="(dep) => $emit('remove-reservation-deposit', reservation, dep)"
                                />
                            </div>
                            <div class="flex items-center justify-between gap-2 min-w-0">
                                <div class="text-[11px] font-medium tabular-nums whitespace-nowrap"
                                    :class="pendingAmount(reservation) > 0 ? 'text-amber-700' : 'text-emerald-700'">
                                    Saldo {{ formatCurrency(pendingAmount(reservation)) }}
                                </div>
                                <button v-if="pendingAmount(reservation) > 0 && reservation.status !== 'cancelled' && reservation.status !== 'delivered'"
                                    type="button"
                                    class="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 transition-colors hover:border-emerald-300 hover:bg-emerald-100 hover:text-emerald-800"
                                    :title="'Agregar abono'"
                                    @click.stop="$emit('add-deposit', reservation)">
                                    <PlusIcon class="w-3.5 h-3.5" />
                                    <span class="hidden xl:inline">Abono</span>
                                </button>
                            </div>
                        </div>
                    </td>

                    <td class="px-2.5 py-2 align-top">
                        <div v-if="isActiveReservation(reservation) || reservation.reservationVerification"
                            class="flex flex-col items-start gap-1.5">
                            <span class="inline-flex rounded-full px-2 py-1 text-xs font-semibold"
                                :class="verificationBadge(reservation).color"
                                :title="verificationTime(reservation)">
                                {{ verificationBadge(reservation).label }}
                            </span>
                            <a v-if="shouldCall(reservation) && telephoneUrl(reservation)" :href="telephoneUrl(reservation)"
                                class="text-xs font-semibold text-red-800 underline underline-offset-2">
                                Llamar al cliente
                            </a>
                            <span v-else-if="shouldCall(reservation)" class="text-xs font-semibold text-red-800">
                                Revisar contacto
                            </span>
                            <button v-if="canVerify && isActiveReservation(reservation) && !isVerified(reservation)
                                    && reservation.managementVersion !== undefined"
                                type="button" class="text-left text-xs font-medium text-emerald-700 underline underline-offset-2
                                    disabled:cursor-wait disabled:opacity-50"
                                :disabled="verifyingId != null" @click="$emit('verify-by-phone', reservation)">
                                {{ verifyingId === reservation.id ? 'Registrando…' : 'Marcar verificada por llamada' }}
                            </button>
                        </div>
                    </td>

                    <td class="px-2.5 py-2 align-top">
                        <div>
                            <div class="truncate text-xs text-gray-700 tabular-nums">
                                {{ formatDate(reservation.createdAt) }} · <span class="text-gray-500">{{ formatTime(reservation.createdAt) }}</span>
                            </div>
                        </div>
                    </td>
                </tr>
            </tbody>
        </table>
    </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import type { OrderListItem, ReservationVerificationStatus } from '@/types/order'
import type { ReservationDeposit } from '@/types/reservationDeposit'
import BaseLoading from '@/components/ui/BaseLoading.vue'
import ReservationDepositCompactRow from '@/components/reservations/ReservationDepositCompactRow.vue'
import OrderSummaryLines from '@/components/orders/OrderSummaryLines.vue'
import { useFormatting } from '@/composables/useFormatting'
import { useOrderPermissions } from '@/composables/useOrderPermissions'
import { defaultBusinessCalendar, todayYmd } from '@/utils/datetime'
import {
    orderListRecipientDisplayName,
    orderListRecipientDisplayTitle,
} from '@/utils/orderRecipientDisplay'
import {
    ArrowsUpDownIcon,
    ChevronUpIcon,
    ChevronDownIcon,
    CalendarDaysIcon,
    PlusIcon,
} from '@heroicons/vue/24/outline'

interface Props {
    reservations: OrderListItem[]
    loading?: boolean
    sortBy?: string
    sortOrder?: 'asc' | 'desc'
    canVerify?: boolean
    verifyingId?: number | null
}

defineProps<Props>()

defineEmits<{
    'edit-customer': [order: OrderListItem]
    'edit-address': [order: OrderListItem]
    'add-deposit': [order: OrderListItem]
    'edit-reservation-deposit': [order: OrderListItem, deposit: ReservationDeposit]
    'remove-reservation-deposit': [order: OrderListItem, deposit: ReservationDeposit]
    'verify-by-phone': [order: OrderListItem]
    sort: [column: string]
}>()

const permissions = useOrderPermissions()
const { formatCurrency } = useFormatting()
const now = ref(Date.now())
let clock: ReturnType<typeof setInterval>
onMounted(() => { clock = setInterval(() => { now.value = Date.now() }, 15_000) })
onUnmounted(() => clearInterval(clock))

const verificationBadges: Record<ReservationVerificationStatus | 'pending', { label: string; color: string }> = {
    pending: { label: 'Por verificar', color: 'bg-gray-100 text-gray-700' },
    reconfirm: { label: 'Por reconfirmar', color: 'bg-amber-100 text-amber-900' },
    awaitingReply: { label: 'Esperando respuesta', color: 'bg-gray-100 text-gray-700' },
    reviewSend: { label: 'Revisar envío', color: 'bg-red-100 text-red-800' },
    changesRequested: { label: 'Solicitó cambios', color: 'bg-red-100 text-red-800' },
    verifiedWhatsApp: { label: 'Verificada por WhatsApp', color: 'bg-emerald-100 text-emerald-800' },
    verifiedPhone: { label: 'Verificada por llamada', color: 'bg-emerald-100 text-emerald-800' },
}

function verificationBadge(order: OrderListItem) {
    return verificationBadges[order.reservationVerification?.status ?? 'pending']
}

function verificationTime(order: OrderListItem) {
    const response = order.reservationVerification?.respondedAt
    return response ? formatDate(response) + ' · ' + formatTime(response) : undefined
}

function isActiveReservation(order: OrderListItem) {
    return !!order.reservedFor && order.status !== 'delivered' && order.status !== 'cancelled'
}

function isVerified(order: OrderListItem) {
    return order.reservationVerification?.status === 'verifiedPhone'
        || order.reservationVerification?.status === 'verifiedWhatsApp'
}

function shouldCall(order: OrderListItem) {
    if (!order.reservedFor || !isActiveReservation(order) || isVerified(order)) return false
    const delivery = new Date(order.reservedFor).getTime()
    return Number.isFinite(delivery) && todayYmd(delivery) === todayYmd(now.value)
        && delivery - now.value <= 2 * 60 * 60 * 1000
}

function telephoneUrl(order: OrderListItem) {
    const digits = order.customerPhone?.replace(/\D/g, '')
    if (!digits || digits.length < 7) return undefined
    return 'tel:+' + (digits.length === 10 ? '57' + digits : digits)
}

const formatDate = (dateString: string | Date | null): string => {
    if (!dateString) return '-'
    return defaultBusinessCalendar.formatDateShort(dateString as string)
}

const formatTime = (dateString: string | Date | null): string => {
    if (!dateString) return ''
    return defaultBusinessCalendar.formatTime12h(dateString as string)
}

const isUpcoming = (dateString: string | null): boolean => {
    if (!dateString) return false
    return new Date(dateString) > new Date()
}

const pendingAmount = (order: OrderListItem): number => {
    return Math.max(0, order.total - order.totalDeposited)
}
</script>
