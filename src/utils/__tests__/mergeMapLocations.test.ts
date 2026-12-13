import { describe, expect, it } from 'vitest'
import { mergeMapLocations } from '../mergeMapLocations'
import type { DriverLocation } from '@/components/delivery/DeliveryMap.vue'
import type { DeliverymanLastLocationDto } from '@/services/MainAPI/deliverymanApi'

const at = (seconds: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, seconds))
const point = (deliverymanId: number, seconds: number, deliveryRouteId: number | null): DeliverymanLastLocationDto => ({
    deliverymanId, recordedAt: at(seconds).toISOString(), latitude: seconds, longitude: 2, deliveryRouteId,
})

describe('mergeMapLocations', () => {
    it('preserves newer SignalR positions, removes out-of-scope drivers and does not mutate the old snapshot', () => {
        const live: DriverLocation = { lat: 20, lng: 2, updatedAt: at(20), deliveryRouteId: 5 }
        const previous = Object.freeze({ 1: live, 3: live })
        const result = mergeMapLocations(previous, new Map([[1, 'A'], [2, 'B']]), [
            point(1, 10, 4), point(2, 15, null), point(3, 30, 6),
        ])
        expect(result).toEqual({
            1: live,
            2: { lat: 15, lng: 2, updatedAt: at(15), name: 'B', deliveryRouteId: null },
        })
        expect(result[1]).toBe(live)
        expect(previous).toEqual({ 1: live, 3: live })
        expect(result).not.toBe(previous)
    })

    it('keeps the existing equal-timestamp overwrite rule and processes later rows in order', () => {
        const previous = { 1: { lat: 5, lng: 2, updatedAt: at(10), deliveryRouteId: 4 } }
        const result = mergeMapLocations(previous, new Map([[1, 'A']]), [
            point(1, 10, 8), point(1, 20, 9), point(1, 19, 7),
        ])
        expect(result[1]).toEqual({ lat: 20, lng: 2, updatedAt: at(20), name: 'A', deliveryRouteId: 9 })
        expect(mergeMapLocations(previous, new Map([[1, 'A']]), [point(1, 10, 8)])[1]?.deliveryRouteId).toBe(8)
    })

    it('retains in-scope previous positions when the server returns no locations', () => {
        const live = { lat: 1, lng: 2, updatedAt: at(20) }
        expect(mergeMapLocations({ 1: live, 2: live }, new Map([[1, 'A']]), [])).toEqual({ 1: live })
        expect(mergeMapLocations({ 1: live }, new Map(), [])).toEqual({})
    })
})
