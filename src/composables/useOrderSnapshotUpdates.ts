import { computed, onUnmounted, ref, watch, type Ref } from 'vue'
import { useOrderManagementUpdates } from './useOrderManagementUpdates'
import { orderApi } from '@/services/MainAPI/orderApi'
import { isOrderMutationPending, type OrderMutationSnapshot } from '@/services/MainAPI/orderMutation'
import { useNetworkActivityManager } from './useNetworkActivityManager'
import { createRefreshRetry } from '@/utils/serialRefresh'
import type { OrderDetailView } from '@/types/order'

export function useOrderSnapshotUpdates(
    order: Ref<OrderMutationSnapshot | null>,
    automatic?: { canApply: Readonly<Ref<boolean>>; apply: (latest: OrderDetailView) => void },
) {
    const latestVersion = ref(0)
    const conflictVersion = ref<number | null>(null)
    const { isOnline, isPageVisible } = useNetworkActivityManager()
    let generation = 0
    let pendingCheck: Promise<void> | undefined

    watch(() => order.value?.id, () => {
        generation++
        latestVersion.value = 0
        conflictVersion.value = null
        pendingCheck = undefined
    }, { flush: 'sync' })
    onUnmounted(() => { generation++; retry.reset() })

    const staleSnapshot = computed(() => {
        const snapshot = order.value
        if (!snapshot || isOrderMutationPending(snapshot.id)) return false
        const version = snapshot.managementVersion ?? 0
        return latestVersion.value > version || conflictVersion.value === version
    })

    const shouldRefresh = computed(() =>
        staleSnapshot.value && automatic?.canApply.value && isOnline.value && isPageVisible.value,
    )
    const retry = createRefreshRetry(() => { if (shouldRefresh.value) void checkForChanges() })
    watch(shouldRefresh, refresh => {
        retry.reset()
        if (refresh) void checkForChanges()
    })

    function checkForChanges(): Promise<void> {
        if (pendingCheck) return pendingCheck
        const snapshot = order.value
        if (!snapshot) return Promise.resolve()
        const requestGeneration = generation
        const check = orderApi.fetchDetail(snapshot.id).then(latest => {
            if (requestGeneration !== generation || latest.id !== order.value?.id) return
            const version = latest.managementVersion ?? 0
            latestVersion.value = Math.max(latestVersion.value, version)
            if (automatic && shouldRefresh.value && version >= latestVersion.value
                && version >= (order.value?.managementVersion ?? 0)) {
                automatic.apply(latest)
                markRefreshed()
            }
        }).catch(() => {
            // Un fallo de red no confirma un cambio; el API sigue validando la versión al guardar.
        }).finally(() => {
            if (pendingCheck !== check) return
            pendingCheck = undefined
            if (shouldRefresh.value) retry.schedule()
        })
        pendingCheck = check
        return check
    }

    useOrderManagementUpdates(
        event => {
            if (event.orderId === order.value?.id) {
                latestVersion.value = Math.max(latestVersion.value, event.managementVersion)
            }
        },
        () => { void checkForChanges() },
        id => {
            if (id === order.value?.id) conflictVersion.value = order.value.managementVersion ?? 0
        },
    )

    function markRefreshed() {
        conflictVersion.value = null
    }

    return { staleSnapshot, checkForChanges, markRefreshed }
}
