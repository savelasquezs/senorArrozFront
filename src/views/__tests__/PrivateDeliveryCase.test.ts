import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import PrivateDeliveryCase from '@/views/PrivateDeliveryCase.vue'

const id = 'a8eb44ba-d6d2-4b98-821b-538c3d532438'
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('Consulta privada', () => {
  it('confirma la entrega de un llamado sin presentar plazos ni formulario disciplinario',async()=>{
    history.replaceState(null,'','/mi-caso#d-'+id)
    const doc={id:'aviso',kind:'warn',version:2,at:'2026-12-31T19:00:00Z'}
    const record={employee:'Prueba',branch:'Sede',version:2,docs:[doc],facts:[],files:[],status:'approved',defenseDays:3,receiptFor:doc.id,guidance:'Use el celular en los descansos.'}
    const request=vi.fn()
      .mockResolvedValueOnce({ok:true,status:204})
      .mockResolvedValueOnce({ok:true,status:200,json:async()=>({record,session:'test',serverTime:doc.at,expiresAt:'2026-12-31T19:20:00Z'})})
      .mockResolvedValueOnce({ok:true,status:200,json:async()=>({...record,version:3,status:'closed',receiptFor:null,docs:[{...doc,deliveredAt:doc.at}]})})
    vi.stubGlobal('fetch',request)
    const view=mount(PrivateDeliveryCase)
    await view.get('form').trigger('submit')
    await flushPromises()
    await view.get('input').setValue('123456')
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(request).toHaveBeenCalledTimes(3)
    expect(view.text()).toContain('Recibido el')
    expect(view.text()).toContain(record.guidance)
    expect(view.text()).not.toMatch(/descargos|plazo|días hábiles/i)
    expect(view.find('textarea').exists()).toBe(false)
    view.unmount()
  })
  it.each(['','/correo','/evidencia/1'])('registra una única entrega al mostrar la apertura %s y responde con la versión recibida',async suffix=>{
    history.replaceState(null,'','/mi-caso#d-'+id+suffix)
    const doc={id:'documento',kind:'approve',version:2,at:'2026-12-31T19:00:00Z'}
    const record={employee:'Prueba',branch:'Sede',version:2,docs:[doc],facts:[],files:[],status:'approved',defenseDays:3,receiptFor:doc.id}
    const delivered={...record,status:'waiting',receiptFor:null,version:3,docs:[{...doc,deliveredAt:'2026-12-31T19:01:00Z'}],deadline:'2027-01-07T04:59:59.999Z'}
    const request=vi.fn()
      .mockResolvedValueOnce({ok:true,status:204})
      .mockResolvedValueOnce({ok:true,status:200,json:async()=>({record,session:'test',serverTime:doc.at,expiresAt:'2026-12-31T19:20:00Z'})})
      .mockResolvedValueOnce({ok:false,status:409})
      .mockResolvedValueOnce({ok:true,status:200,json:async()=>delivered})
      .mockResolvedValueOnce({ok:true,status:200,json:async()=>({...delivered,version:4})})
    vi.stubGlobal('fetch',request)
    const view=mount(PrivateDeliveryCase)
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(view.text()).toContain('registrará el recibido')
    expect(request).toHaveBeenCalledTimes(1)
    await view.get('input').setValue('123456')
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(request.mock.calls[2]![0]).toContain('/disciplinary-portal/receipt')
    expect(JSON.parse(request.mock.calls[2]![1].body)).toEqual({id,session:'test',fileId:doc.id})
    expect(view.text()).toContain('No pudimos confirmar')
    expect(view.text()).not.toContain('Apertura recibida')
    await view.get('[role=status] button').trigger('click')
    await flushPromises()
    expect(view.text()).toContain('Apertura recibida el')
    expect(view.text()).toContain('Plazo inicial de 3 días hábiles')
    expect(view.text()).toContain('Plazo hasta el')
    expect(view.text()).not.toContain('pendiente de confirmar')
    document.dispatchEvent(new Event('visibilitychange'))
    await view.get('textarea').setValue('Mi versión')
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(request.mock.calls[4]![1].body.get('version')).toBe('3')
    expect(request).toHaveBeenCalledTimes(5)
    view.unmount()
  })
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
  it.each(['','/evidencia/1','/correo'])('autentica el enlace privado %s y abre el hecho solicitado',async suffix=>{
    history.replaceState(null,'','/mi-caso#d-'+id+suffix)
    const record={employee:'Persona de prueba',branch:'Demo',version:3,docs:[],files:[],status:'waiting',
      defenseDays:3,deadline:suffix?'2026-12-28T22:00:00Z':null,facts:[{id:'1',incidentId:10,articles:['118.22'],stayContext:{
        lunch:'12:00 a 12:30',leave:'Aprobado · 15:00 a 15:30',assessment:'Coincidencia parcial',
        centerLatitude:6.2,centerLongitude:-75.5,orders:[{orderId:23,role:'before',label:'Entrega anterior · #23 · 12:50',address:'Carrera 20 # 5-12'}]
      }}]}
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
    const byEmail=suffix==='/correo'
    expect(JSON.parse(request.mock.calls[0]![1].body)).toEqual({id,code:null,email:byEmail||undefined})
    expect(view.text()).toContain(byEmail?'correo registrado':'WhatsApp registrado')
    await view.get('input').setValue('123456')
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(view.text()).toContain('Persona de prueba')
    expect(view.text()).toContain('12:00 a 12:30')
    expect(view.text()).toContain('Aprobado · 15:00')
    expect(view.text()).toContain('Entrega anterior · #23')
    expect(view.text()).toContain('Carrera 20 # 5-12')
    expect(view.text()).toContain(suffix.startsWith('/evidencia/')?'Ocultar mapa':'Ver permanencia y pedidos en el mapa')
    expect(JSON.parse(request.mock.calls[1]![1].body)).toEqual({id,code:'123456',email:byEmail||undefined})
    expect(view.text()).toContain(suffix?'Plazo hasta el':'3 días hábiles')
    expect(view.text()).not.toContain('cinco días')
    expect(view.text()).toContain('decidiremos con las pruebas comunicadas')
    expect(request).toHaveBeenCalledTimes(2)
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
  it('indica cómo confirmar el teléfono para usar el QR sin mostrar el expediente', async () => {
    history.replaceState(null, '', '/mi-caso#d-' + id + '/evidencia/1')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 409, json: async () => ({ reason: 'confirm_phone' }) }))
    const view = mount(PrivateDeliveryCase)
    await view.get('form').trigger('submit')
    await flushPromises()
    expect(view.get('[role=alert]').text()).toContain('Confirmar mi WhatsApp')
    expect(view.find('input').exists()).toBe(false)
    expect(view.text()).not.toContain('Mi expediente')
    view.unmount()
  })

  it('rechaza enlaces incompletos sin enviar datos', () => {
    history.replaceState(null,'','/mi-caso#otro')
    const view=mount(PrivateDeliveryCase)
    expect(view.find('button').exists()).toBe(false)
    view.unmount()
  })
})
