import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {flushPromises,mount,RouterLinkStub} from '@vue/test-utils'
import {createPinia,setActivePinia} from 'pinia'
import {discipline as api,root} from '@/services/MainAPI/discipline'
import {validateEvidence} from '@/composables/useDisciplinaryDraft'
import Cases from '@/views/DisciplinaryCasesView.vue'

const route=vi.hoisted(()=>({query:{caseId:undefined as string|undefined,employee:'2' as string|undefined,incident:undefined as string|undefined},fullPath:'/faltas'}))
vi.mock('vue-router',()=>({useRoute:()=>route,onBeforeRouteLeave:vi.fn()}))
vi.mock('@/store/branchContext',()=>({useBranchContextStore:()=>({revision:0,selectedBranchId:1,markDirty:vi.fn()})}))
beforeEach(()=>{
  route.query.caseId=undefined
  route.query.employee='2'
  route.query.incident=undefined
  setActivePinia(createPinia())
  vi.spyOn(api,'get').mockResolvedValue({branchId:1,people:[{id:2,name:'Persona de prueba'}],rules:[{code:'117.1',text:'Puntualidad',page:27}]})
})
afterEach(()=>vi.restoreAllMocks())

it('valida por formato el límite de videos y documentos del hecho',()=>{
  const file=(name:string,type:string,size:number)=>({name,type,size:size*1024*1024}) as File
  expect(()=>validateEvidence(file('celular.MP4','video/mp4',54))).not.toThrow()
  expect(()=>validateEvidence(file('camara.mov','video/quicktime',100))).not.toThrow()
  expect(()=>validateEvidence(file('video.mp4','video/mp4',101))).toThrow()
  expect(()=>validateEvidence(file('video.mp4','image/png',5))).toThrow()
  expect(()=>validateEvidence(file('prueba.pdf','application/pdf',6))).toThrow()
})

it('muestra la continuidad del mismo numeral sin cambiar el borrador hasta elegir',async()=>{
  const id='01234567-0000-1234-5678-012345678901'
  route.query.caseId=id
  const prior={day:'2026-12-01',deliveredAt:'2026-12-02T17:00:00Z',articles:['124.3'],warning:true}
  const draft={id,state:'draft',employee:'Prueba',userId:2,branchId:1,version:8,files:[],history:[],
    facts:[{id:'uno',day:'2026-12-09',story:'Uso de celular',articles:['124.3']}]}
  vi.mocked(api.get).mockResolvedValueOnce({people:[],rules:[{code:'124.3',writtenFirst:true,text:'Uso personal'}]})
    .mockResolvedValueOnce(draft).mockResolvedValueOnce([prior,{...prior,articles:['124.16']},{...prior,articles:['124.20']},{...prior,day:'2024-12-09'},{...prior,deliveredAt:'2026-12-10T15:00:00Z'}])
  const put=vi.spyOn(api,'put').mockResolvedValue({...draft,version:9})
  const view=mount(Cases)
  await flushPromises()
  expect(view.text().match(/Hecho del/g)).toHaveLength(2)
  expect(view.text()).not.toContain('borrador de apertura')
  expect(put).not.toHaveBeenCalled()
  await view.findAll('button').find(b=>b.text()==='Llamado de atención escrito')!.trigger('click')
  expect(view.text()).toContain('borrador de llamado')
  await view.findAll('button').find(b=>b.text()==='Guardar borrador')!.trigger('click')
  await flushPromises()
  expect(put.mock.calls[0]?.[1]).toMatchObject({version:8,draftKind:'warn',guidance:expect.stringContaining('celular')})
  view.unmount()
})

it('guarda el vínculo y permite volver a la misma incidencia desde el expediente',async()=>{
  route.query.incident='71'
  const source={day:'2026-12-01',story:'Permanencia',userId:2,branchId:1,context:''}
  const context={branchId:1,people:[{id:2,name:'Persona de prueba'}],rules:[]}
  vi.mocked(api.get).mockResolvedValueOnce(context).mockResolvedValueOnce(source)
  const event=vi.fn()
  window.addEventListener('delivery-review-saved',event)
  const put=vi.spyOn(api,'put').mockImplementation(async(url,data)=>({...data,id:url.split('/').pop(),state:'draft',version:1,history:[],files:[]}))
  const options={global:{stubs:{RouterLink:RouterLinkStub}}}
  const view=mount(Cases,options)
  await flushPromises()
  await view.findAll('button').find(b=>b.text()==='Guardar borrador')!.trigger('click')
  await flushPromises()
  expect(put).toHaveBeenCalledTimes(1)
  expect(put.mock.calls[0]?.[1]).toMatchObject({userId:2,branchId:1,facts:[{incidentId:71}]})
  expect(event).toHaveBeenCalledTimes(1)
  expect(view.getComponent(RouterLinkStub).props('to')).toEqual({path:'/delivery-incidents',query:{incident:71}})
  view.unmount()
  window.removeEventListener('delivery-review-saved',event)
  const saved=await put.mock.results[0]!.value
  route.query.incident=undefined
  route.query.caseId=saved.id
  vi.mocked(api.get).mockResolvedValueOnce(context).mockResolvedValueOnce(saved)
  const reopened=mount(Cases,options)
  await flushPromises()
  expect(api.get).toHaveBeenLastCalledWith(root+'/'+saved.id)
  expect(reopened.text()).toContain('Ver incidente #71')
  expect(put).toHaveBeenCalledTimes(1)
  reopened.unmount()
})

it('abre la incidencia desde el expediente y ofrece continuar sin crear otra apertura',async()=>{
  const {default:Tracking}=await import('@/views/DeliveryTrackingIncidentsView.vue')
  const {deliveryTrackingIncidentsApi:tracking}=await import('@/services/MainAPI/deliveryTrackingIncidentsApi')
  const {useDisciplineAccess}=await import('@/services/MainAPI/discipline')
  route.query.incident='71'
  const item={id:71,branchId:1,deliverymanId:2,deliverymanName:'Persona de prueba',incidentType:'stay',
    reviewStatus:'pending',durationSeconds:1200,startedAt:'2026-12-01T18:00:00Z',endedAt:'2026-12-01T18:20:00Z',
    disciplinaryCaseId:crypto.randomUUID(),disciplinaryState:'draft',locations:[],deviceEvents:[],
    stayContext:{orders:[],startedAt:'2026-12-01T18:00:00Z',endedAt:'2026-12-01T18:20:00Z'}}
  vi.spyOn(tracking,'getFilterOptions').mockResolvedValue({data:{deliverymen:[],typesByDeliveryman:[]}} as any)
  vi.spyOn(tracking,'getAll').mockResolvedValue({data:{items:[item],totalCount:1}} as any)
  vi.spyOn(tracking,'getById').mockResolvedValue({data:item} as any)
  const view=mount(Tracking,{global:{stubs:{RouterLink:RouterLinkStub,DeliveryStaySummary:true,
    BaseDialog:{props:['modelValue'],template:'<div v-if="modelValue"><slot /></div>'},
    BaseYmdDateRangePicker:true,DeliveryIncidentEvidenceMap:true,DeliveryRoutePlayback:true}}})
  await flushPromises()
  useDisciplineAccess().staff=true
  await flushPromises()
  expect(tracking.getById).toHaveBeenCalledWith(71,expect.anything())
  expect(tracking.getAll).toHaveBeenCalledWith(expect.objectContaining({reviewStatus:'with_case'}),expect.anything())
  expect(view.text()).toContain('Expediente · Borrador privado')
  expect(view.text()).not.toContain('Preparar expediente')
  expect(useDisciplineAccess().staff).toBe(true)
  expect(view.text()).toContain('Incidente vinculado al expediente.')
  expect(view.text()).toContain('Abrir expediente')
  const open=view.findAllComponents(RouterLinkStub).find(link=>link.text()==='Abrir expediente')
  expect(open?.props('to')).toEqual({path:'/faltas',query:{caseId:item.disciplinaryCaseId,branch:1}})
  view.unmount()
})

it('vincula la revisión a la incidencia sin enviar horarios del cliente ni marcar artículos',async()=>{
  route.query.incident='71'
  const story='El GPS registró una permanencia. Ruta #47.'
  vi.mocked(api.get).mockResolvedValueOnce({branchId:1,people:[{id:2,name:'Persona de prueba'}],rules:[{code:'118.22',text:'Regla de ruta',page:30}]})
    .mockResolvedValueOnce({day:'2026-12-01',story,userId:2,branchId:1,context:'',stayContext:{
      startedAt:'2026-12-01T18:00:00Z',endedAt:'2026-12-01T18:20:00Z',orders:[],lunch:'12:00 a 12:30',
      leave:'Sin registro',assessment:'Fuera de horarios',centerLatitude:null,centerLongitude:null,radiusMeters:20}})
  const post=vi.spyOn(api,'post').mockResolvedValue({mode:'ai',items:[{code:'118.22',reason:'Relación con la ruta',question:'¿Qué motivó la parada?'}]})
  const view=mount(Cases)
  await flushPromises()
  await view.findAll('button').find(b=>b.text()==='Revisar con IA')!.trigger('click')
  await flushPromises()
  expect(post.mock.calls[0]?.slice(0,2)).toEqual([root+'/suggest',{story,incidentId:71}])
  expect(view.text()).toContain('12:00 a 12:30')
  expect(view.text()).toContain('¿Qué motivó la parada?')
  expect(view.get<HTMLInputElement>('input[type="checkbox"][value="118.22"]').element.checked).toBe(false)
  view.unmount()
})

it('permite probar la IA sin elegir empleado ni guardar una novedad',async()=>{
  route.query.employee=undefined
  vi.mocked(api.get).mockResolvedValueOnce({branchId:1,people:[],rules:[{code:'117.1',text:'Puntualidad',page:27}]}).mockResolvedValueOnce({items:[]})
  const put=vi.spyOn(api,'put')
  const post=vi.spyOn(api,'post').mockResolvedValue({mode:'ai',items:[{code:'117.1',reason:'Horario',question:'¿Se modificó el turno?'}]})
  const view=mount(Cases)
  await flushPromises()
  expect(post).not.toHaveBeenCalled()
  await view.get('details button').trigger('click')
  await flushPromises()
  expect(view.text()).toContain('Sugerencias de IA')
  expect(view.text()).toContain('Art. 117.1 · pág. 27')
  expect(post.mock.calls[0]?.slice(0,2)).toEqual([root+'/suggest',{story:expect.stringContaining('18 minutos')}])
  expect(put).not.toHaveBeenCalled()
  view.unmount()
})

it('guarda el texto aunque el proveedor falle, sin remitir el caso',async()=>{
  const put=vi.spyOn(api,'put').mockImplementation(async(url,data)=>({...data,id:url.split('/').pop(),version:1,history:[]}))
  const post=vi.spyOn(api,'post').mockRejectedValue(new Error('sin conexión'))
  const view=mount(Cases)
  await flushPromises()
  expect(view.text()).toContain('Persona de prueba')
  await view.get('textarea').setValue('Se reportó un retraso')
  await view.findAll('button').find(b=>b.text()==='Revisar con IA')!.trigger('click')
  await flushPromises()
  expect(view.text()).toContain('búsqueda manual')
  await view.findAll('button').find(b=>b.text()==='Guardar borrador')!.trigger('click')
  await flushPromises()
  expect(put).toHaveBeenCalledTimes(1)
  expect(put.mock.calls[0]?.[1]).toMatchObject({userId:2,branchId:1,version:0})
  expect(post.mock.calls.map(c=>c[0])).toEqual([root+'/suggest'])
  expect(view.text()).toContain('Guardado')
  view.unmount()
})

it('descarta las sugerencias cuando se edita el relato',async()=>{
  vi.spyOn(api,'post').mockResolvedValue({mode:'ai',items:[{code:'117.1',reason:'Horario inicial',question:'¿Cambió el turno?'}]})
  const view=mount(Cases)
  await flushPromises()
  await view.get('textarea').setValue('Llegada tarde')
  await view.findAll('button').find(b=>b.text()==='Revisar con IA')!.trigger('click')
  await flushPromises()
  expect(view.text()).toContain('¿Cambió el turno?')
  expect((view.get('input[type=checkbox]').element as HTMLInputElement).checked).toBe(false)
  await view.get('textarea').setValue('Se corrigió la marcación')
  expect(view.text()).not.toContain('¿Cambió el turno?')
  view.unmount()
})
