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
  it('autentica el enlace privado, permite responder y elimina la sesión al cerrar',async()=>{
    history.replaceState(null,'','/mi-caso#d-'+id)
    const record={employee:'Persona de prueba',branch:'Demo',version:3,docs:[],facts:[],files:[],status:'approved'}
    const request=vi.fn().mockResolvedValueOnce({ok:true,status:204})
      .mockResolvedValueOnce({ok:true,status:200,json:async()=>({
        serverTime:'2026-12-20T13:00:00Z',expiresAt:'2026-12-20T13:20:00Z',session:'solo-memoria',record,
      })})
      .mockResolvedValueOnce({ok:true,status:200,json:async()=>({...record,version:4})})
    vi.stubGlobal('fetch',request)
    const view=mount(PrivateDeliveryCase)
    expect(location.hash).toBe('')
    expect(request).not.toHaveBeenCalled()
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(request.mock.calls[0]?.[0]).toContain('/disciplinary-portal/code')
    await view.get('input').setValue('123456')
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(view.text()).toContain('Persona de prueba')
    await view.get('textarea').setValue('Tengo una explicación')
    await view.get('form').trigger('submit')
    await flushPromises()
    const [url,options]=request.mock.calls[2]!
    expect(url).toContain('/disciplinary-portal/respond')
    expect(options.credentials).toBe('omit')
    expect(options.body.get('action')).toBe('response')
    expect(options.body.get('session')).toBe('solo-memoria')
    expect(options.body.get('version')).toBe('3')
    expect(view.text()).toContain('Se registró tu respuesta')
    expect(JSON.stringify([localStorage,sessionStorage])).not.toContain('solo-memoria')
    await view.get('button').trigger('click')
    expect(view.text()).not.toContain('Persona de prueba')
    view.unmount()
  })
  it('rechaza enlaces incompletos sin enviar datos', () => {
    history.replaceState(null,'','/mi-caso#otro')
    const view=mount(PrivateDeliveryCase)
    expect(view.find('button').exists()).toBe(false)
    view.unmount()
  })
})
