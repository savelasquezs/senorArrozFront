import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useKitchenStatusChanges } from '../useKitchenStatusChanges'
import type { OrderListItem } from '@/types/order'

const updateStatus = vi.hoisted(() => vi.fn())
vi.mock('@/store/ordersData', () => ({ useOrdersDataStore: () => ({ updateStatus }) }))

const taken = { id: 1, status: 'taken', managementVersion: 5 } as OrderListItem
const preparing = { id: 2, status: 'in_preparation', managementVersion: 2 } as OrderListItem

describe('useKitchenStatusChanges', () => {
    beforeEach(() => { updateStatus.mockReset() })

    it('envía una sola operación por pedido y absorbe el aviso propio', async () => {
        const refresh = vi.fn()
        const kitchen = useKitchenStatusChanges(refresh)
        updateStatus.mockImplementation(async (id: number) => {
            expect(kitchen.deferStatusEvent(id, 8)).toBe(true)
            expect(kitchen.deferStatusEvent(15, 9)).toBe(false)
            return { managementVersion: 8 }
        })
        const saving = kitchen.changeStatus([taken, preparing], 'ready')
        expect(await kitchen.changeStatus([taken], 'ready')).toBe(false)
        expect(await saving).toBe(true)
        expect(updateStatus.mock.calls).toEqual([
            [1, 'ready', { order: taken, kitchen: true }],
            [2, 'ready', { order: preparing, kitchen: true }],
        ])
        expect(refresh).not.toHaveBeenCalled()
        expect(kitchen.saving.value).toBe(false)
        expect(kitchen.deferStatusEvent(2, 9)).toBe(false)
    })

    it('recupera una versión externa posterior aunque su aviso llegue primero', async () => {
        const refresh = vi.fn()
        const kitchen = useKitchenStatusChanges(refresh)
        updateStatus.mockImplementation(async () => {
            kitchen.deferStatusEvent(1, 12)
            kitchen.deferStatusEvent(1, 8)
            return { managementVersion: 8 }
        })
        await kitchen.changeStatus([taken], 'in_preparation')
        expect(refresh).toHaveBeenCalledTimes(1)
    })

    it('sincroniza tras error sin repetir los pedidos ya confirmados', async () => {
        const refresh = vi.fn()
        const kitchen = useKitchenStatusChanges(refresh)
        updateStatus.mockResolvedValueOnce({ managementVersion: 9 }).mockRejectedValueOnce(new Error('Conflicto'))
        await expect(kitchen.changeStatus([taken, preparing], 'ready')).rejects.toThrow('Conflicto')
        expect(refresh).toHaveBeenCalledOnce()
        expect(updateStatus).toHaveBeenCalledTimes(2)
        expect(kitchen.saving.value).toBe(false)
        expect(kitchen.deferStatusEvent(2, 4)).toBe(false)
    })
})
