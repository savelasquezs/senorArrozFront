import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Modal from '@/components/cashRegister/CashVaultMovementHistoryModal.vue'

const api = vi.hoisted(() => ({ getCashVaultMovements: vi.fn() }))
vi.mock('@/services/MainAPI/cashRegisterApi', () => ({ cashRegisterApi: api }))

function result(note: string, page = 1) {
  return {
    items: [{ id: page, kind: 'abono_to_vault', amount: 1000, note,
      createdAt: '2027-01-01T15:00:00Z', createdById: 1 }],
    page, totalCount: 30, totalPages: 2,
  }
}

function pending() {
  let resolve!: (value: ReturnType<typeof result>) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<ReturnType<typeof result>>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function openModal(modelValue = true) {
  return mount(Modal, {
    props: { modelValue, branchId: 7 },
    global: { stubs: {
      BaseDialog: { template: '<div><slot /><slot name="footer" /></div>' },
      BaseButton: { props: ['disabled'], template: '<button :disabled="disabled"><slot /></button>' },
    } },
  })
}

describe('CashVaultMovementHistoryModal', () => {
  beforeEach(() => {
    api.getCashVaultMovements.mockReset().mockResolvedValue(result('Movimiento inicial'))
  })

  it('consulta al montar abierto y no solicita datos estando cerrado', async () => {
    const closed = openModal(false)
    await flushPromises()
    expect(api.getCashVaultMovements).not.toHaveBeenCalled()
    closed.unmount()
    const wrapper = openModal()
    await flushPromises()
    expect(api.getCashVaultMovements.mock.calls).toEqual([[7, 1, 15]])
    expect(wrapper.text()).toContain('Movimiento inicial')
    wrapper.unmount()
  })

  it('reinicia paginación al cambiar sucursal e ignora una respuesta anterior', async () => {
    const previous = pending()
    api.getCashVaultMovements.mockReturnValueOnce(previous.promise)
      .mockResolvedValueOnce(result('Nueva sucursal'))
    const wrapper = openModal()
    await wrapper.setProps({ branchId: 8 })
    await flushPromises()
    previous.resolve(result('Sucursal anterior', 2))
    await flushPromises()
    expect(api.getCashVaultMovements.mock.calls).toEqual([[7, 1, 15], [8, 1, 15]])
    expect(wrapper.text()).toContain('Nueva sucursal')
    expect(wrapper.text()).not.toContain('Sucursal anterior')
    expect(wrapper.text()).toContain('Pagina 1 de 2')
    wrapper.unmount()
  })

  it('ignora el error y finally obsoletos tras cerrar y reabrir', async () => {
    const previous = pending()
    const current = pending()
    api.getCashVaultMovements.mockReturnValueOnce(previous.promise)
      .mockReturnValueOnce(current.promise)
    const wrapper = openModal()
    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true })
    previous.reject(new Error('Error obsoleto'))
    await flushPromises()
    expect(wrapper.text()).toContain('Cargando...')
    expect(wrapper.text()).not.toContain('Error obsoleto')
    current.resolve(result('Movimiento vigente'))
    await flushPromises()
    expect(wrapper.text()).toContain('Movimiento vigente')
    expect(api.getCashVaultMovements).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it('bloquea dos eventos de paginación en el mismo turno y permite volver', async () => {
    const next = pending()
    const wrapper = openModal()
    await flushPromises()
    api.getCashVaultMovements.mockReturnValueOnce(next.promise)
    const button = wrapper.findAll('button').find(b => b.text() === 'Siguiente')!
    const click1 = button.trigger('click')
    const click2 = button.trigger('click')
    await Promise.all([click1, click2])
    expect(api.getCashVaultMovements.mock.calls).toEqual([[7, 1, 15], [7, 2, 15]])
    next.resolve(result('Segunda página', 2))
    await flushPromises()
    expect(wrapper.text()).toContain('Segunda página')
    await wrapper.findAll('button').find(b => b.text() === 'Anterior')!.trigger('click')
    await flushPromises()
    expect(api.getCashVaultMovements.mock.calls).toEqual([[7, 1, 15], [7, 2, 15], [7, 1, 15]])
    wrapper.unmount()
  })

  it('muestra el error vigente y permite recuperar al reabrir', async () => {
    api.getCashVaultMovements.mockRejectedValueOnce(new Error('Error vigente'))
    const wrapper = openModal()
    await flushPromises()
    expect(wrapper.text()).toContain('Error vigente')
    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true })
    await flushPromises()
    expect(wrapper.text()).toContain('Movimiento inicial')
    expect(wrapper.text()).not.toContain('Error vigente')
    wrapper.unmount()
  })
})
