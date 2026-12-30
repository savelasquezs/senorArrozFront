import { ref } from 'vue'
import { useOrdersDataStore } from '@/store/ordersData'
import type { OrderListItem, OrderStatus } from '@/types/order'

export function useKitchenStatusChanges(refresh: () => Promise<void>) {
    const store = useOrdersDataStore()
    const saving = ref(false)
    let pendingId: number | undefined
    let notifiedVersion = 0

    function deferStatusEvent(id: number, version: number) {
        if (id !== pendingId) return false
        notifiedVersion = Math.max(notifiedVersion, version)
        return true
    }

    async function changeStatus(orders: OrderListItem[], status: OrderStatus) {
        if (saving.value || !orders.length) return false
        saving.value = true
        try {
            for (const order of orders) {
                pendingId = order.id
                notifiedVersion = 0
                const result = await store.updateStatus(order.id, status, { order, kitchen: true })
                pendingId = undefined
                if (notifiedVersion > (result.managementVersion ?? 0)) void refresh()
            }
            return true
        } catch (error) {
            void refresh()
            throw error
        } finally {
            pendingId = undefined
            saving.value = false
        }
    }

    return { saving, changeStatus, deferStatusEvent }
}
