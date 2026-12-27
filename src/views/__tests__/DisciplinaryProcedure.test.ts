import {mount,flushPromises} from '@vue/test-utils'
import {afterEach,it,expect,vi} from 'vitest'
import Procedure from '@/components/users/DisciplinaryProcedure.vue'
import {discipline,type RecordData} from '@/services/MainAPI/discipline'
const item={id:'demo',state:'approved',facts:[],version:2} as unknown as RecordData
afterEach(()=>vi.restoreAllMocks())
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
