import {mount,flushPromises} from '@vue/test-utils'
import {afterEach,it,expect,vi} from 'vitest'
import Procedure from '@/components/users/DisciplinaryProcedure.vue'
import {discipline,type RecordData} from '@/services/MainAPI/discipline'
const item={id:'demo',state:'approved',facts:[],version:2} as unknown as RecordData
afterEach(()=>vi.restoreAllMocks())
it('el aviso requiere contacto y confirmación y no inicia la entrega',async()=>{
  const record={...item,publications:[{id:'doc',version:2,kind:'approve',at:'2026-12-10T15:00:00Z',text:''}]}
  vi.spyOn(discipline,'get').mockResolvedValue({enabled:true,ending:'1234',documentId:'doc',notices:[]})
  const post=vi.spyOn(discipline,'post').mockResolvedValue({...record,version:3})
  const view=mount(Procedure,{props:{item:record,signer:true,disabled:false}})
  await flushPromises()
  const button=view.findAll('button').find(b=>b.text().includes('Enviar aviso'))!
  expect(button.attributes('disabled')).toBeDefined()
  expect(post).not.toHaveBeenCalled()
  await view.get('input[type=checkbox]').setValue(true)
  await button.trigger('click')
  await flushPromises()
  expect(post.mock.calls[0]?.[1]).toEqual({version:2,confirmed:true,documentId:'doc',ending:'1234'})
  expect(post.mock.calls[0]?.[0]).toMatch(/notices$/)
  expect(view.find('option[value=deliverDigital]').exists()).toBe(false)
  view.unmount()
})
it('separa aprobación y entrega, conserva el inicio pendiente y envía hora colombiana',async()=>{
  const post=vi.spyOn(discipline,'post').mockResolvedValue({...item,state:'waiting',version:3})
  const view=mount(Procedure,{props:{item,signer:true,disabled:false}})
  await view.get('select').setValue('deliver')
  await view.get('input[type=datetime-local]').setValue('2026-12-09T14:10')
  await view.get('textarea').setValue('Recibido en persona')
  expect(view.get('button').attributes('disabled')).toBeDefined()
  await view.get('input[type=checkbox]').setValue(true)
  await view.get('button').trigger('click')
  await flushPromises()
  expect(post.mock.calls[0]?.[1]).toMatchObject({version:2,at:'2026-12-09T19:10:00.000Z',until:null,action:'deliver'})
  expect(view.emitted('update')).toHaveLength(1)
})
it('oculta las decisiones al preparador y el cierre al existir una impugnación',async()=>{
  const view=mount(Procedure,{props:{item,signer:false,disabled:false}})
  expect(view.find('select').exists()).toBe(false)
  await view.setProps({item:{...item,state:'appealed'},signer:true})
  expect(view.text()).toContain('Resolver impugnación')
  expect(view.text()).not.toContain('Cerrar expediente')
})
