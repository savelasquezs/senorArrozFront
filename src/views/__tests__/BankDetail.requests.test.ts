import { shallowMount, flushPromises } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import BankDetail from '../BankDetail.vue'

const mocks = vi.hoisted(() => ({ detail: vi.fn(), apps: vi.fn(), payments: vi.fn(), verify: vi.fn(), unverify: vi.fn(), error: vi.fn() }))
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { id: '7' } }) }))
vi.mock('@/store/banks', () => ({ useBanksStore: () => ({ fetchDetail: mocks.detail, isLoading: false,
    currentDetail: { id: 7, name: 'Banco', branchName: 'Sucursal', active: true } }) }))
vi.mock('@/store/apps', () => ({ useAppsStore: () => ({ fetchByBank: mocks.apps, byBank: [] }) }))
vi.mock('@/store/bankPayments', () => ({ useBankPaymentsStore: () => ({ verify: mocks.verify, unverify: mocks.unverify }) }))
vi.mock('@/store/auth', () => ({ useAuthStore: () => ({ isAdmin: true }) }))
vi.mock('@/services/MainAPI/bankPaymentApi', () => ({ bankPaymentApi: { getBankPayments: mocks.payments } }))
vi.mock('@/composables/useToast', () => ({ useToast: () => ({ error: mocks.error, success: vi.fn() }) }))
vi.mock('@/composables/useDialog', () => ({ useDialog: () => ({ confirmDialog: vi.fn() }) }))

it('starts payments independently of the detail and exposes pages beyond the first 100 rows', async () => {
    let finish!: () => void
    mocks.detail.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve }))
    mocks.apps.mockResolvedValue(undefined)
    mocks.payments.mockResolvedValue({ items: [], totalCount: 151 })
    const wrapper = shallowMount(BankDetail, { global: { stubs: {
        BaseCard: { template: '<section><slot name="header" /><slot /></section>' },
        BasePagination: { emits: ['change'], template: '<button data-test="next" @click="$emit(\'change\', 3)">Next</button>' },
    } } })
    await flushPromises()
    expect(mocks.payments).toHaveBeenCalledWith({ bankId: 7, page: 1, pageSize: 50 }, expect.any(AbortSignal))
    expect(wrapper.text()).toContain('Información del Banco')
    await wrapper.get('[data-test="next"]').trigger('click')
    await flushPromises()
    expect(mocks.payments).toHaveBeenLastCalledWith({ bankId: 7, page: 3, pageSize: 50 }, expect.any(AbortSignal))
    finish(); wrapper.unmount()
})

const paymentRows = [
    { id: 11, amount: 1000, isVerified: false, createdAt: '2026-12-26T12:00:00Z' },
    { id: 12, amount: 2000, isVerified: true, createdAt: '2026-12-26T12:00:00Z' },
]

async function mountVerificationDetail() {
    vi.resetAllMocks()
    mocks.detail.mockResolvedValue(undefined)
    mocks.apps.mockResolvedValue(undefined)
    mocks.payments.mockResolvedValue({ items: paymentRows, totalCount: 2 })
    const wrapper = shallowMount(BankDetail, { global: { stubs: {
        BaseCard: { template: '<section><slot name="header" /><slot /></section>' },
    } } })
    await flushPromises()
    const button = (label: string) => wrapper.findAll('button').find(b => b.text() === label)!
    return { wrapper, button }
}

it('blocks overlapping verification actions until the mutation and refresh finish', async () => {
    const { wrapper, button } = await mountVerificationDetail()
    let finish!: () => void
    mocks.verify.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve }))
    mocks.unverify.mockResolvedValue(undefined)
    // Dispatch before Vue updates disabled attributes: the handler must also guard.
    button('Verificar').element.click()
    button('Verificar').element.click()
    button('Desverificar').element.click()
    await flushPromises()
    expect(mocks.verify).toHaveBeenCalledTimes(1)
    expect(mocks.verify).toHaveBeenCalledWith(11)
    expect(mocks.unverify).not.toHaveBeenCalled()
    expect(button('Verificar').element.disabled).toBe(true)
    expect(button('Desverificar').element.disabled).toBe(true)
    expect(mocks.payments).toHaveBeenCalledTimes(1)
    finish()
    await flushPromises()
    expect(mocks.payments).toHaveBeenCalledTimes(2)
    expect(mocks.detail).toHaveBeenCalledTimes(2)
    expect(button('Desverificar').element.disabled).toBe(false)
    await button('Desverificar').trigger('click')
    await flushPromises()
    expect(mocks.unverify).toHaveBeenCalledTimes(1)
    expect(mocks.unverify).toHaveBeenCalledWith(12)
    wrapper.unmount()
})

it('allows retry after failed unverification without success refreshes', async () => {
    const { wrapper, button } = await mountVerificationDetail()
    mocks.unverify.mockRejectedValueOnce(new Error('fallo')).mockResolvedValueOnce(undefined)
    await button('Desverificar').trigger('click')
    await flushPromises()
    expect(mocks.error).toHaveBeenCalled()
    expect(mocks.payments).toHaveBeenCalledTimes(1)
    expect(button('Desverificar').element.disabled).toBe(false)
    await button('Desverificar').trigger('click')
    await flushPromises()
    expect(mocks.unverify).toHaveBeenCalledTimes(2)
    expect(mocks.payments).toHaveBeenCalledTimes(2)
    wrapper.unmount()
})
