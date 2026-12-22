import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import PrivateDeliveryCase from '@/views/PrivateDeliveryCase.vue'

const id = 'a8eb44ba-d6d2-4b98-821b-538c3d532438'
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('Consulta privada', () => {
  it('no solicita códigos durante la vista previa y limita la consulta a un caso', async () => {
    history.replaceState(null, '', '/mi-caso#' + id)
    const request = vi.fn().mockResolvedValueOnce({ok:true,status:204}).mockResolvedValueOnce({
      ok:true,status:200,json:async () => ({
        serverTime:'2026-12-20T13:00:00Z',expiresAt:'2026-12-20T13:00:01Z',
        startedAt:'2026-12-14T15:00:00Z',endedAt:'2026-12-14T15:18:00Z',
        from:'2026-12-14T14:55:00Z',to:'2026-12-14T15:23:00Z',points:[],isStay:true,
      })
    })
    vi.stubGlobal('fetch',request)
    vi.useFakeTimers({toFake:['setInterval','Date','clearInterval']})
    const view = mount(PrivateDeliveryCase)
    expect(request).not.toHaveBeenCalled()
    expect(location.hash).toBe('')
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(request).toHaveBeenCalledTimes(1)
    expect(JSON.parse(request.mock.calls[0]![1].body)).toEqual({id,code:null})
    await view.get('input').setValue('123456')
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(view.text()).toContain('Permanencia registrada')
    expect(view.findAll('select,input')).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(1100)
    expect(view.text()).toContain('Consulta no disponible')
    view.unmount()
  })
  it('rechaza enlaces incompletos sin enviar datos', () => {
    history.replaceState(null,'','/mi-caso#otro')
    const view=mount(PrivateDeliveryCase)
    expect(view.find('button').exists()).toBe(false)
    view.unmount()
  })
})
