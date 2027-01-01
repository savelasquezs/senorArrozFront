import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CashClosureHistoryModal from '@/components/cashRegister/CashClosureHistoryModal.vue'

const api = vi.hoisted(() => ({
  getClosures: vi.fn(),
  getClosureAuditSummary: vi.fn(),
}))
vi.mock('@/services/MainAPI/cashRegisterApi', () => ({ cashRegisterApi: api }))

const date = '2026-12-31T20:00:00Z'
function row(id: number, branchId = 7) {
  return { id, branchId, branchName: 'Sede de prueba', closedAt: date, createdAt: date,
    createdById: 1, createdByName: 'Caja', openingCash: 0, closingCash: 0,
    denominationCounts: '{}', auditBusinessDate: '2026-12-31', auditDispatchStatus: 'sent',
    bankReconciliations: [], informalLoans: [] }
}
function page(...items: ReturnType<typeof row>[]) {
  return { items, page: 1, totalCount: items.length, totalPages: 1 }
}
function summary(id: number, branchId = 7) {
  return { cashClosureId: id, branchId, branchName: 'Sede de prueba',
    businessDate: '2026-12-31', dispatchStatus: 'sent', periodStartUtc: date, periodEndUtc: date,
    recipientEmails: [], events: [], groups: [{ key: 'test', title: 'Auditoria ' + id,
      eventCount: 1, netDifference: 0, details: [] }] }
}
function pending<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}
function mountModal() {
  return mount(CashClosureHistoryModal, {
    props: { modelValue: true, branchId: 7 },
    global: { stubs: { BaseDialog: { template: '<div><slot /></div>' }, BaseButton: true } },
  })
}
describe('CashClosureHistoryModal', () => {
  beforeEach(() => {
    api.getClosures.mockReset().mockResolvedValue(page(row(1), row(2), row(3)))
    api.getClosureAuditSummary.mockReset().mockImplementation((id: number) => Promise.resolve(summary(id)))
  })

  it('deduplica clics durante una consulta y permite refrescar al terminar', async () => {
    const wrapper = mountModal()
    await flushPromises()
    const request = pending<ReturnType<typeof summary>>()
    api.getClosureAuditSummary.mockReturnValueOnce(request.promise)
    const rows = () => wrapper.findAll('table')[0].findAll('tbody tr')
    await rows()[1].trigger('click')
    await rows()[1].trigger('click')
    await rows()[1].trigger('click')
    expect(api.getClosureAuditSummary.mock.calls.map(([id]) => id)).toEqual([1, 2])
    request.resolve(summary(2))
    await flushPromises()
    expect(wrapper.text()).toContain('Auditoria 2')
    await rows()[1].trigger('click')
    await flushPromises()
    expect(api.getClosureAuditSummary.mock.calls.map(([id]) => id)).toEqual([1, 2, 2])
    wrapper.unmount()
  })

  it('descarta éxito tardío y conserva la auditoría de la última selección', async () => {
    const wrapper = mountModal()
    await flushPromises()
    const slow = pending<ReturnType<typeof summary>>()
    api.getClosureAuditSummary.mockReturnValueOnce(slow.promise)
    const rows = () => wrapper.findAll('table')[0].findAll('tbody tr')
    await rows()[1].trigger('click')
    await rows()[2].trigger('click')
    await flushPromises()
    slow.resolve(summary(2))
    await flushPromises()
    expect(wrapper.text()).toContain('Detalle del cuadre #3')
    expect(wrapper.text()).toContain('Auditoria 3')
    expect(wrapper.text()).not.toContain('Auditoria 2')
    wrapper.unmount()
  })

  it('ignora error tardío sin apagar el indicador de la selección vigente', async () => {
    const wrapper = mountModal()
    await flushPromises()
    const old = pending<ReturnType<typeof summary>>()
    const current = pending<ReturnType<typeof summary>>()
    api.getClosureAuditSummary.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise)
    const rows = () => wrapper.findAll('table')[0].findAll('tbody tr')
    await rows()[1].trigger('click')
    await rows()[2].trigger('click')
    old.reject(new Error('Error obsoleto'))
    await flushPromises()
    expect(wrapper.text()).toContain('Cargando auditoría...')
    expect(wrapper.text()).not.toContain('Error obsoleto')
    current.reject(new Error('Error vigente'))
    await flushPromises()
    expect(wrapper.text()).toContain('Error vigente')
    await rows()[2].trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Auditoria 3')
    wrapper.unmount()
  })

  it('ignora el historial de la sucursal anterior al cambiar el contexto', async () => {
    const slow = pending<ReturnType<typeof page>>()
    api.getClosures.mockReturnValueOnce(slow.promise).mockResolvedValueOnce(page(row(4, 8)))
    const wrapper = mountModal()
    await wrapper.setProps({ branchId: 8 })
    await flushPromises()
    slow.resolve(page(row(1)))
    await flushPromises()
    expect(api.getClosures.mock.calls).toEqual([[7, 1, 15], [8, 1, 15]])
    expect(api.getClosureAuditSummary.mock.calls).toEqual([[4]])
    expect(wrapper.text()).toContain('Detalle del cuadre #4')
    wrapper.unmount()
  })

  it('al reabrir consulta de nuevo y descarta la auditoría de la sesión cerrada', async () => {
    const wrapper = mountModal()
    await flushPromises()
    const slow = pending<ReturnType<typeof summary>>()
    api.getClosureAuditSummary.mockReturnValueOnce(slow.promise)
    await wrapper.findAll('table')[0].findAll('tbody tr')[1].trigger('click')
    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true })
    await flushPromises()
    slow.resolve(summary(2))
    await flushPromises()
    expect(api.getClosures).toHaveBeenCalledTimes(2)
    expect(api.getClosureAuditSummary.mock.calls).toEqual([[1], [2], [1]])
    expect(wrapper.text()).toContain('Auditoria 1')
    expect(wrapper.text()).not.toContain('Auditoria 2')
    wrapper.unmount()
  })
})
