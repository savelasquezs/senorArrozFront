import {mount,flushPromises} from '@vue/test-utils'
import {afterEach,it,expect,vi} from 'vitest'
import Procedure from '@/components/users/DisciplinaryProcedure.vue'
import {discipline,type RecordData} from '@/services/MainAPI/discipline'
const item={draftKind:'approve',id:'demo',state:'approved',facts:[],version:2} as unknown as RecordData
afterEach(()=>vi.restoreAllMocks())

it('exige elegir la comunicación y confirma el llamado sin imponer un plazo',async()=>{
  const draft={...item,state:'draft',draftKind:null,defenseDays:3,publications:[],facts:[
    {id:'1',day:'2026-12-01',story:'Uso ocasional',articles:['124.3'],incidentId:1}
  ]}
  vi.spyOn(discipline,'get').mockResolvedValue({enabled:false,notices:[]})
  const post=vi.spyOn(discipline,'post').mockResolvedValue(draft)
  const view=mount(Procedure,{props:{item:draft,signer:true,disabled:false,canWarn:true}})
  expect(view.text()).not.toContain('borrador de apertura')
  await view.setProps({item:{...draft,draftKind:'warn',guidance:'Guarde el celular.'}})
  expect(view.text()).toContain('borrador de llamado')
  expect(view.text()).not.toContain('Descargos')
  await view.get('select').setValue('warn')
  await flushPromises()
  expect(view.find('input[type=date]').exists()).toBe(false)
  await view.get('input[type=checkbox]').setValue(true)
  await view.get('button.primary').trigger('click')
  expect(post.mock.calls[0]?.[1]).toMatchObject({action:'warn',confirmed:true,until:null})
  await view.setProps({item:{...item,publications:[{kind:'warn',id:'w',text:'Oriente',version:1,at:'2026-12-10T19:30:00Z'}]}})
  await view.get('select').setValue('deliver')
  expect(view.text()).not.toContain('traslado')
  expect(view.text()).not.toContain('Descargos')
  expect(view.findAll('input[type=datetime-local]')).toHaveLength(1)
  view.unmount()
})
it.each(['approve','deadline'])('permite indicar vacaciones al guardar %s sin inventar una hora de entrega',async action=>{
  const record={...item,defenseDays:3,state:action==='approve'?'draft':'waiting',publications:action==='approve'?[]:[
    {id:'doc',kind:'approve',at:'2026-12-31T19:00:00Z',deliveredAt:'2026-12-31T19:03:00Z',version:2,text:''}
  ]}
  vi.spyOn(discipline,'get').mockResolvedValue({enabled:false,notices:[]})
  const post=vi.spyOn(discipline,'post').mockResolvedValue(record)
  const view=mount(Procedure,{props:{item:record,signer:true,disabled:false}})
  await flushPromises()
  await view.get('select').setValue(action)
  await flushPromises()
  await view.get('input[type=date]').setValue('2027-01-19')
  expect(view.find('input[type=datetime-local]').exists()).toBe(false)
  expect(view.text()).toContain('3 días hábiles después')
  await view.get('input[type=checkbox]').setValue(true)
  await view.get('button.primary').trigger('click')
  await flushPromises()
  expect(post.mock.calls[0]?.[1]).toMatchObject({vacationUntil:'2027-01-19',until:null,at:null,action})
  view.unmount()
})
it('corrige el plazo antes de entregar y conserva la apertura anterior sin aprobar ni notificar',async()=>{
  const doc={id:'doc',version:8,kind:'approve',at:'2026-12-27T21:32:00Z',text:''}
  const record={...item,version:8,publications:[doc],defenseDays:5}
  vi.spyOn(discipline,'get').mockResolvedValue({enabled:false,documentId:'doc',notices:[],correctionDays:3})
  const draft={...record,version:9,state:'draft',defenseDays:3,replacedOpenings:[doc],publications:[]}
  const post=vi.spyOn(discipline,'post').mockResolvedValue(draft)
  const view=mount(Procedure,{props:{item:record,signer:true,disabled:false}})
  await flushPromises()
  expect(view.text()).toContain('5 días hábiles')
  await view.get('select').setValue('correctTerm')
  expect(view.text()).toContain('3 días hábiles')
  const save=view.findAll('button').find(b=>b.text()==='Guardar corrección en borrador')!
  await view.get('input[type=checkbox]').setValue(true)
  expect(save.attributes('disabled')).toBeDefined()
  await view.get('textarea').setValue('Plazo de acuerdo con el RIT.')
  await save.trigger('click')
  await flushPromises()
  expect(post).toHaveBeenCalledTimes(1)
  expect(post.mock.calls[0]?.[1]).toMatchObject({version:8,action:'correctTerm',confirmed:true})
  await view.setProps({item:draft})
  const preview=view.findAll('button').find(b=>b.text()==='Ver borrador de apertura · v9 (PDF)')!
  await preview.trigger('click')
  expect(view.emitted('download')).toEqual([['pdf','apertura-borrador-v9.pdf']])
  const previous=view.get('details')
  expect(previous.attributes('open')).toBeUndefined()
  expect(previous.text()).toContain('Apertura sustituida · v8')
  expect(previous.text()).toContain('no entregar')
  await previous.get('button').trigger('click')
  expect(view.emitted('download')?.[1]).toEqual(['documents/doc','apertura-sustituida-v8-no-entregar.pdf'])
  expect(post).toHaveBeenCalledTimes(1)
  expect(view.text()).toContain('Descargos · 3 días hábiles')
  expect(view.find('option[value=correctTerm]').exists()).toBe(false)
  view.unmount()
})
it.each([true,false])('confirma la apertura y controla ambos avisos (%s)',async send=>{
  const draft={...item,state:'draft',publications:[]}
  vi.spyOn(discipline,'get').mockResolvedValue({enabled:false,notifyBoth:true,notices:[],pair:{ending:'4321',email:'p•••@example.org',key:'ficha'}})
  const post=vi.spyOn(discipline,'post').mockResolvedValue(item)
  const view=mount(Procedure,{props:{item:draft,signer:true,disabled:false}})
  expect(post).not.toHaveBeenCalled()
  await view.get('select').setValue('approve')
  await flushPromises()
  expect(view.text()).toContain('Avisar por WhatsApp y correo')
  expect(view.text()).toContain('4321')
  expect(view.text()).toContain('p•••@example.org')
  const [notify,confirm]=view.findAll('input[type=checkbox]')
  const approve=()=>view.findAll('button').find(b=>b.text().startsWith('Aprobar apertura'))!
  expect(approve().attributes('disabled')).toBeDefined()
  await confirm!.setValue(true)
  if(!send){
    await notify!.setValue(false)
    expect(approve().attributes('disabled')).toBeDefined()
    await confirm!.setValue(true)
    expect(view.text()).toContain('sin enviar avisos')
  }
  expect(approve().text()).toBe(send?'Aprobar apertura y avisar':'Aprobar apertura')
  await approve().trigger('click')
  expect(post).toHaveBeenCalledTimes(1)
  expect(post.mock.calls[0]?.[1]).toMatchObject({action:'approve',confirmed:true,notifyContact:send?'ficha':undefined})
  view.unmount()
})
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
  expect(view.find('option[value=correctTerm]').exists()).toBe(false)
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
it('crea un par de pregunta y respuesta para el acta y conserva la transcripción',async()=>{
  const view=mount(Procedure,{props:{item:{...item,state:'waiting'},signer:true,disabled:false}})
  await view.get('select').setValue('verbal')
  await view.get('textarea').setValue('Participantes de la diligencia')
  await view.findAll('button').find(b=>b.text()==='Añadir pregunta y respuesta')!.trigger('click')
  expect(view.get('textarea').element.value).toBe('Participantes de la diligencia\nPregunta: \nRespuesta: ')
  view.unmount()
})
it('exige que el firmante decida el resultado y el antecedente al resolver',async()=>{
  const post=vi.spyOn(discipline,'post').mockResolvedValue({...item,state:'resolved',version:3})
  const view=mount(Procedure,{props:{item:{...item,state:'appealed'},signer:true,disabled:false}})
  await view.get('select').setValue('resolve')
  await view.get('textarea').setValue('Se revoca la medida.')
  await view.get('input[type=checkbox]').setValue(true)
  expect(view.get('button').attributes('disabled')).toBeDefined()
  await view.findAll('select')[1]!.setValue('archive')
  await view.get('input[type=checkbox]').setValue(true)
  await view.get('button').trigger('click')
  await flushPromises()
  expect(post.mock.calls[0]?.[1]).toMatchObject({action:'resolve',outcome:'archive'})
  view.unmount()
})
it('muestra el resultado elegido al entregar la resolución sin volver a pedirlo',async()=>{
  const record={...item,state:'resolved',publications:[{
    id:'doc',kind:'resolve',at:'2026-12-21T14:10:00Z',version:11,text:'Archivo',outcome:'archive',
  }]}
  vi.spyOn(discipline,'get').mockResolvedValue({enabled:false,notices:[]})
  const view=mount(Procedure,{props:{item:record,signer:true,disabled:false}})
  await view.get('select').setValue('deliver')
  expect(view.findAll('select')).toHaveLength(1)
  expect(view.text()).toContain('Archivo sin sanción ni antecedente')
  view.unmount()
})
it('muestra la copia integrada y permite recuperar el original',async()=>{
  const record={...item,state:'closed',closure:'Archivo sin sanción ni antecedente',publications:[{
    id:'doc',kind:'resolve',at:'2026-12-21T14:10:00Z',version:11,text:'Archivo',delivery:{channel:'Personal'},deliveredAt:'2026-12-21T14:45:00Z',
  }]}
  const view=mount(Procedure,{props:{item:record,signer:false,disabled:false}})
  expect(view.text()).toContain(record.closure)
  const buttons=view.findAll('button')
  await buttons[0]!.trigger('click')
  await buttons[1]!.trigger('click')
  expect(view.emitted('download')?.map(e=>e[0])).toEqual(['documents/doc','documents/doc?original=true'])
  view.unmount()
})
it('oculta las decisiones al preparador y el cierre al existir una impugnación',async()=>{
  const view=mount(Procedure,{props:{item,signer:false,disabled:false}})
  expect(view.find('select').exists()).toBe(false)
  await view.setProps({item:{...item,state:'appealed'},signer:true})
  expect(view.text()).toContain('Resolver impugnación')
  expect(view.text()).not.toContain('Cerrar expediente')
})
