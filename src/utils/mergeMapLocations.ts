import type { DriverLocation } from '@/components/delivery/DeliveryMap.vue'
import type { DeliverymanLastLocationDto } from '@/services/MainAPI/deliverymanApi'

/** Merge a first-page snapshot in one pass without mutating the previous reactive record. */
export function mergeMapLocations(
    previous: Record<number, DriverLocation>,
    names: ReadonlyMap<number, string>,
    locations: readonly DeliverymanLastLocationDto[],
): Record<number, DriverLocation> {
    const next = Object.fromEntries(Object.entries(previous).filter(([id]) => names.has(Number(id))))
    for (const location of locations) {
        if (!names.has(location.deliverymanId)) continue
        const updatedAt = new Date(location.recordedAt)
        const current = next[location.deliverymanId]
        if (current && current.updatedAt.getTime() > updatedAt.getTime()) continue
        next[location.deliverymanId] = {
            lat: location.latitude,
            lng: location.longitude,
            updatedAt,
            name: names.get(location.deliverymanId),
            deliveryRouteId: location.deliveryRouteId ?? null,
        }
    }
    return next
}
