import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OrderDetailView } from '@/types/order'
import { usePersistedOrderPayments } from '../usePersistedOrderPayments'

const mocks = vi.hoisted(() => ({
    create: vi.fn(), update: vi.fn(), success: vi.fn(), error: vi.fn(),
}))
vi.mock('@/services/MainAPI/bankPaymentApi', () => ({
    bankPaymentApi: { createBankPayment: mocks.create, update: mocks.update },
}))
vi.mock('@/services/MainAPI/appPaymentApi', () => ({ appPaymentApi: {} }))
vi.mock('@/composables/useToast', () => ({
    useToast: () => ({ success: mocks.success, error: mocks.error }),
}))

function setup() {
    const order = ref<OrderDetailView | null>({
        id: 42, total: 10000, bankPayments: [{ id: 7, amount: 3000 }],
        appPayments: [], reservationDeposits: [],
    } as unknown as OrderDetailView)
    const onUpdate = vi.fn()
    return { ...usePersistedOrderPayments(order, onUpdate), order, onUpdate }
}

describe('persisted bank payment save guard', () => {
    beforeEach(() => vi.resetAllMocks())

    it('sends only one create while pending and permits a later equal payment', async () => {
        const ctx = setup()
        let resolve!: (payment: { id: number; amount: number }) => void
        mocks.create.mockReturnValueOnce(new Promise(done => { resolve = done }))
        const first = ctx.addBankPayment(2, 1000)
        expect(ctx.isSavingBankPayment.value).toBe(true)
        expect(await ctx.addBankPayment(2, 1000)).toBeNull()
        expect(mocks.create).toHaveBeenCalledTimes(1)
        resolve({ id: 8, amount: 1000 })
        await first
        expect(ctx.onUpdate).toHaveBeenCalledTimes(1)
        expect(ctx.isSavingBankPayment.value).toBe(false)
        mocks.create.mockResolvedValueOnce({ id: 9, amount: 1000 })
        await ctx.addBankPayment(2, 1000)
        expect(mocks.create).toHaveBeenCalledTimes(2)
    })

    it('blocks another bank save during update and releases the guard after rejection', async () => {
        const ctx = setup()
        let reject!: (error: Error) => void
        mocks.update.mockReturnValueOnce(new Promise((_done, fail) => { reject = fail }))
        const first = ctx.updateBankPayment(7, 4000)
        expect(await ctx.updateBankPayment(7, 4000)).toBeNull()
        expect(await ctx.addBankPayment(2, 1000)).toBeNull()
        expect(mocks.update).toHaveBeenCalledTimes(1)
        expect(mocks.create).not.toHaveBeenCalled()
        reject(new Error('network failure'))
        expect(await first).toBeNull()
        expect(ctx.isSavingBankPayment.value).toBe(false)
        expect(ctx.onUpdate).not.toHaveBeenCalled()
        mocks.update.mockResolvedValueOnce({ id: 7, amount: 4000 })
        await ctx.updateBankPayment(7, 4000)
        expect(mocks.update).toHaveBeenCalledTimes(2)
        expect(ctx.onUpdate).toHaveBeenCalledTimes(1)
    })
})
