import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {flushPromises,mount} from '@vue/test-utils'
import {createPinia,setActivePinia} from 'pinia'
import {discipline as api,root} from '@/services/MainAPI/discipline'
import Cases from '@/views/DisciplinaryCasesView.vue'

const route=vi.hoisted(()=>({query:{employee:'2' as string|undefined},fullPath:'/faltas'}))
vi.mock('vue-router',()=>({useRoute:()=>route,onBeforeRouteLeave:vi.fn()}))
vi.mock('@/store/branchContext',()=>({useBranchContextStore:()=>({revision:0,selectedBranchId:1,markDirty:vi.fn()})}))
beforeEach(()=>{
  route.query.employee='2'
  setActivePinia(createPinia())
  vi.spyOn(api,'get').mockResolvedValue({branchId:1,people:[{id:2,name:'Persona de prueba'}],rules:[{code:'117.1',text:'Puntualidad',page:27}]})
})
afterEach(()=>vi.restoreAllMocks())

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
