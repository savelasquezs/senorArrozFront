import { afterEach, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { discipline, root } from '@/services/MainAPI/discipline'
import { useDisciplinaryAlerts } from '../useDisciplinaryAlerts'

afterEach(() => vi.restoreAllMocks())

const items = ['a','b','c'].map(caseId => ({
  caseId, eventKey: caseId, kind: 'response' as const, employee: 'Prueba', eventAt: new Date().toISOString(),
}))

it('muestra tres avisos y registra únicamente el texto abierto sin pedir PDF', async () => {
  const get = vi.spyOn(discipline,'get').mockResolvedValueOnce({items,totalCount:3})
    .mockResolvedValueOnce({publications:[{id:'b',kind:'response',text:'Mi respuesta'}]})
    .mockResolvedValue({items:[items[0],items[2]],totalCount:2})
  const post = vi.spyOn(discipline,'post').mockResolvedValue({})
  const inbox = useDisciplinaryAlerts(ref('1:1'))
  await flushPromises()
  expect(inbox.total.value).toBe(3)
  expect(post).not.toHaveBeenCalled()
  await inbox.show(items[1]!)
  expect(inbox.body.value).toBe('Mi respuesta')
  expect(post).toHaveBeenCalledExactlyOnceWith(root+'/b/alerts/read',{eventKey:'b'})
  expect(inbox.total.value).toBe(2)
  expect(get.mock.calls.map(([path])=>path)).toEqual([root+'/alerts',root+'/b',root+'/alerts'])
})

it('no registra lectura si falta el documento o cambia la sede', async () => {
  const get = vi.spyOn(discipline,'get').mockResolvedValue({items,totalCount:3})
  const post = vi.spyOn(discipline,'post')
  const scope = ref('1:1')
  const inbox = useDisciplinaryAlerts(scope)
  await flushPromises()
  await inbox.show(items[0]!)
  expect(inbox.error.value).toBeTruthy()
  get.mockResolvedValueOnce({publications:[{id:'a',kind:'response',text:'Privado'}]})
  const opening = inbox.show(items[0]!)
  scope.value = ''
  await opening
  expect(inbox.body.value).toBe('')
  expect(inbox.total.value).toBe(0)
  expect(post).not.toHaveBeenCalled()
})
