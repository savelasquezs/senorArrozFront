// src/composables/useOrderPermissions.ts
import { useAuthStore } from '@/store/auth'
import { defaultBusinessCalendar } from '@/utils/datetime'
import { hasOrderDelivery } from '@/helpers/orderDeliveryFee'
import type { OrderListItem, OrderStatus } from '@/types/order'
import type { OrderDetailView } from '@/types/order'

/**
 * Composable para manejar permisos de pedidos basados en rol y fecha
 */
export function useOrderPermissions() {
    const authStore = useAuthStore()
    const isManagementRole = () => authStore.isAdmin || authStore.isSuperadmin || authStore.isCashier
    const canGrantManualGift = isManagementRole
    const canTransferBranch = (order: OrderListItem | OrderDetailView): boolean =>
        isManagementRole() && order.status !== 'delivered' && order.status !== 'cancelled'
        && !(order.status === 'on_the_way' && order.externalFulfillmentProvider === 'rappi')

    /**
     * Verifica si el pedido fue creado el mismo día (hora local de Colombia)
     */
    const isSameDay = (orderDate: string): boolean => {
        const orderCreated = new Date(orderDate)
        const today = new Date()

        return (
            orderCreated.getFullYear() === today.getFullYear() &&
            orderCreated.getMonth() === today.getMonth() &&
            orderCreated.getDate() === today.getDate()
        )
    }

    /** Mismo día calendario que «hoy» en zona de negocio (America/Bogota), alineado al backend. */
    const isSameBusinessDay = (instant: string | Date): boolean =>
        defaultBusinessCalendar.formatYmd(instant) === defaultBusinessCalendar.todayYmd()

    /**
     * Verifica si el usuario puede editar datos básicos del pedido
     */
    const canEditOrder = (order: OrderListItem | OrderDetailView): boolean => {
        if (order.externalFulfillmentProvider === 'rappi') return false
        const role = authStore.userRole

        // Superadmin puede todo
        if (role === 'Superadmin') return true

        // Pedidos cancelados: solo Superadmin
        if (order.status === 'cancelled') return false

        // Admin: puede editar si es mismo día cuando está entregado
        if (role === 'Admin') {
            if (order.status === 'delivered') {
                return isSameDay(order.createdAt)
            }
            return true
        }

        // Cashier: puede editar pedidos no entregados y pedidos entregados del día
        if (role === 'Cashier') {
            return order.status !== 'delivered' || isSameDay(order.createdAt)
        }

        return false
    }

    /**
     * Tarifa de domicilio en detalle: cajero hasta la entrega; administradores conservan correcciones históricas.
     * Mismas reglas de “mismo día” que canEditOrder para pedidos entregados.
     */
    const canEditDeliveryFee = (order: OrderListItem | OrderDetailView): boolean => {
        if (order.externalFulfillmentProvider === 'rappi') return false
        const role = authStore.userRole
        if (!hasOrderDelivery(order)) return false
        if (role === 'Cashier') return !['delivered', 'cancelled', 'awaiting_payment'].includes(order.status)
        if (role !== 'Admin' && role !== 'Superadmin') return false
        if (order.status === 'cancelled') return role === 'Superadmin'
        if (role === 'Superadmin') return true
        if (order.status === 'delivered') return isSameDay(order.createdAt)
        return true
    }

    /**
     * Verifica si el usuario puede editar productos del pedido
     */
    const canEditProducts = (order: OrderListItem | OrderDetailView): boolean => {
        if (order.externalFulfillmentProvider === 'rappi') return false
        const role = authStore.userRole

        // Superadmin puede todo
        if (role === 'Superadmin') return true

        // Pedidos cancelados: solo Superadmin
        if (order.status === 'cancelled') return false

        // Admin: puede editar productos si es mismo día cuando está entregado
        if (role === 'Admin') {
            if (order.status === 'delivered') {
                return isSameDay(order.createdAt)
            }
            return true
        }

        // Cashier: puede modificar productos de pedidos entregados del día
        if (role === 'Cashier') {
            return order.status !== 'delivered' || isSameDay(order.createdAt)
        }

        return false
    }

    /**
     * Verifica si el usuario puede editar pagos del pedido
     */
    const canEditPayments = (order: OrderListItem | OrderDetailView): boolean => {
        if (order.externalFulfillmentProvider === 'rappi') return false
        const role = authStore.userRole

        // Superadmin puede modificar pagos sin restricciones
        if (role === 'Superadmin') return true

        // Admin y Cashier: mismo día (CO) que creación o, si existe, que prepareAt (reservas anticipadas)
        if (role === 'Admin' || role === 'Cashier') {
            const sameDayCreated = isSameBusinessDay(order.createdAt)
            const pa = order.prepareAt
            const sameDayPrepare =
                pa != null && pa !== '' && isSameBusinessDay(pa)
            return sameDayCreated || sameDayPrepare
        }

        return false
    }

    /**
     * Verifica si el usuario puede verificar pagos bancarios
     */
    const canVerifyPayments = (): boolean => {
        const role = authStore.userRole
        return role === 'Superadmin' || role === 'Admin' || role === 'Cashier'
    }

    /**
     * Revertir una verificación sigue siendo una corrección administrativa.
     */
    const canUnverifyPayments = (): boolean => {
        const role = authStore.userRole
        return role === 'Superadmin' || role === 'Admin' || role === 'Cashier'
    }

    /** Reimprimir comanda / ticket térmico desde detalle de pedido (cola por sucursal del pedido). */
    const canReprintThermalTickets = (): boolean => {
        const role = authStore.userRole
        return role === 'Superadmin' || role === 'Admin' || role === 'Cashier'
    }

    /**
     * Verifica si el usuario puede liquidar app payments
     */
    const canSettleAppPayments = (): boolean => {
        const role = authStore.userRole
        return role === 'Superadmin' || role === 'Admin' || role === 'Cashier'
    }

    const canUnsettleAppPayments = (): boolean => {
        const role = authStore.userRole
        return role === 'Superadmin' || role === 'Admin'
    }

    /**
     * Verifica si el usuario puede cancelar el pedido
     */
    const canCancel = (order: OrderListItem | OrderDetailView): boolean => {
        if (order.externalFulfillmentProvider === 'rappi') return false
        const role = authStore.userRole

        if (role !== 'Admin' && role !== 'Superadmin' && role !== 'Cashier') return false
        if (order.status === 'cancelled') return false

        return true
    }

    const canUncancel = (order: OrderListItem | OrderDetailView): boolean => {
        if (order.externalFulfillmentProvider === 'rappi') return false
        const role = authStore.userRole
        return order.status === 'cancelled' && (role === 'Admin' || role === 'Superadmin')
    }

    const canChangeStatus = (order: OrderListItem, status: OrderStatus): boolean =>
        order.allowedStatusTransitions?.includes(status) ?? false

    const getNextAllowedStatus = (order: OrderListItem): OrderStatus | null => {
        const nextByStatus: Partial<Record<OrderStatus, OrderStatus>> = {
            taken: 'in_preparation',
            in_preparation: 'ready',
            ready: order.type === 'onsite' ? 'delivered' : 'on_the_way',
            on_the_way: 'delivered',
        }
        const next = nextByStatus[order.status]
        return next && canChangeStatus(order, next) ? next : null
    }

    return {
        canGrantManualGift,
        canTransferBranch,
        isSameDay,
        canEditOrder,
        canEditDeliveryFee,
        canEditProducts,
        canEditPayments,
        canVerifyPayments,
        canUnverifyPayments,
        canReprintThermalTickets,
        canSettleAppPayments,
        canUnsettleAppPayments,
        canUncancel,
        canChangeStatus,
        canCancel,
        getNextAllowedStatus,
    }
}

