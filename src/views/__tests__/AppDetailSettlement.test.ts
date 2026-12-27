import { shallowMount, flushPromises } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import AppDetail from '../AppDetail.vue'

const mocks = vi.hoisted(() => ({
    detail: vi.fn(), payments: vi.fn(), settle: vi.fn(), settleMultiple: vi.fn(),
    unsettle: vi.fn(), remove: vi.fn(), confirm: vi.fn(), error: vi.fn(),
}))
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { id: '7' } }) }))
vi.mock('@/store/apps', () => ({ useAppsStore: () => ({
    fetchById: mocks.detail, isLoading: false,
    current: { id: 7, name: 'App', branchName: 'Sucursal', active: true },
}) }))
vi.mock('@/store/appPayments', () => ({ useAppPaymentsStore: () => ({
    settle: mocks.settle, settleMultiple: mocks.settleMultiple, unsettle: mocks.unsettle, remove: mocks.remove,
}) }))
vi.mock('@/store/auth', () => ({ useAuthStore: () => ({ isAdmin: true }) }))
vi.mock('@/services/MainAPI/appPaymentApi', () => ({ appPaymentApi: { getAppPayments: mocks.payments } }))
vi.mock('@/composables/useToast', () => ({ useToast: () => ({ success: vi.fn(), error: mocks.error }) }))
vi.mock('@/composables/useDialog', () => ({ useDialog: () => ({ confirmDialog: mocks.confirm }) }))

async function mountDetail() {
    vi.resetAllMocks()
    mocks.detail.mockResolvedValue(undefined)
    mocks.payments.mockResolvedValue({ totalCount: 2, items: [
        { id: 11, orderId: 21, appName: 'Rappi', amount: 1000, isSetted: false, createdAt: '2026-12-27T12:00:00Z' },
        { id: 12, orderId: 22, appName: 'Rappi', amount: 2000, isSetted: true, createdAt: '2026-12-27T12:00:00Z' },
    ] })
    mocks.confirm.mockResolvedValue(true)
    const wrapper = shallowMount(AppDetail, { global: { stubs: {
        BaseCard: { template: '<section><slot name="header" /><slot /></section>' },
        BaseButton: { template: '<button><slot /></button>' },
    } } })
    await flushPromises()
    const button = (label: string) => wrapper.findAll('button').find(b => b.text() === label)!
    return { wrapper, button }
}

it('blocks overlapping settlement and opposite actions until the refresh completes', async () => {
    const { wrapper, button } = await mountDetail()
    let finish!: () => void
    mocks.settle.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve }))
    button('Liquidar').element.click()
    button('Liquidar').element.click()
    button('Desliquidar').element.click()
    button('Eliminar').element.click()
    await flushPromises()
    expect(mocks.settle).toHaveBeenCalledTimes(1)
    expect(mocks.settle).toHaveBeenCalledWith(11)
    expect(mocks.confirm).not.toHaveBeenCalled()
    expect(button('Liquidar').element.disabled).toBe(true)
    expect(button('Desliquidar').element.disabled).toBe(true)
    expect(mocks.payments).toHaveBeenCalledTimes(1)
    finish()
    await flushPromises()
    expect(mocks.payments).toHaveBeenCalledTimes(2)
    expect(button('Liquidar').element.disabled).toBe(false)
    wrapper.unmount()
})

it('locks during confirmation and releases on cancellation and failed mutation', async () => {
    const { wrapper, button } = await mountDetail()
    let confirm!: (result: boolean) => void
    mocks.confirm.mockImplementationOnce(() => new Promise<boolean>(resolve => { confirm = resolve }))
    button('Desliquidar').element.click()
    button('Desliquidar').element.click()
    button('Liquidar').element.click()
    await flushPromises()
    expect(mocks.confirm).toHaveBeenCalledTimes(1)
    expect(mocks.settle).not.toHaveBeenCalled()
    expect(mocks.unsettle).not.toHaveBeenCalled()
    confirm(false)
    await flushPromises()
    expect(button('Desliquidar').element.disabled).toBe(false)
    mocks.unsettle.mockRejectedValueOnce(new Error('fallo')).mockResolvedValueOnce(undefined)
    await button('Desliquidar').trigger('click')
    await flushPromises()
    expect(mocks.error).toHaveBeenCalled()
    expect(mocks.payments).toHaveBeenCalledTimes(1)
    expect(button('Desliquidar').element.disabled).toBe(false)
    await button('Desliquidar').trigger('click')
    await flushPromises()
    expect(mocks.unsettle).toHaveBeenCalledTimes(2)
    expect(mocks.payments).toHaveBeenCalledTimes(2)
    wrapper.unmount()
})

it('keeps the confirmed selection even if a list refresh clears selection during the dialog', async () => {
    const { wrapper, button } = await mountDetail()
    await wrapper.findAll('tbody input[type="checkbox"]')[0].setValue(true)
    let confirm!: (result: boolean) => void
    mocks.confirm.mockImplementationOnce(() => new Promise<boolean>(resolve => { confirm = resolve }))
    const batch = wrapper.findAll('button').find(b => b.text().includes('Liquidar Seleccionados'))!
    batch.element.click()
    batch.element.click()
    await flushPromises()
    expect(mocks.confirm).toHaveBeenCalledTimes(1)
    expect(mocks.settle).not.toHaveBeenCalled()
    await button('Actualizar').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('button').some(b => b.text().includes('Liquidar Seleccionados'))).toBe(false)
    confirm(true)
    await flushPromises()
    expect(mocks.settle).toHaveBeenCalledTimes(1)
    expect(mocks.settle).toHaveBeenCalledWith(11)
    expect(mocks.settleMultiple).not.toHaveBeenCalled()
    wrapper.unmount()
})
