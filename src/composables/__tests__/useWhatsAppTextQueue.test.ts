import { effectScope, ref, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { useWhatsAppTextQueue } from '../useWhatsAppTextQueue'
import type { WhatsAppMessage } from '@/types/whatsapp'

const api = vi.hoisted(() => ({ startQueuedText: vi.fn(), startQueuedMedia: vi.fn(), getQueuedText: vi.fn() }))
vi.mock('@/services/MainAPI/whatsappApi', () => ({ whatsappApi: api }))

const accepted = (operationId: number) => ({ data: { operationId, pending: true } })
let scope: EffectScope
const owner = ref('tenant-1:cashier-7')

function mount(messages = ref<WhatsAppMessage[]>([]), recovery = false, connected = false) {
  scope = effectScope()
  const confirmed = vi.fn()
  const queue = scope.run(() => useWhatsAppTextQueue(owner, () => messages.value, confirmed, undefined,
    recovery ? () => ({ scope: 'session', revision: 2, lineId: 42 }) : undefined, undefined, undefined, ref(connected)))!
  return { ...queue, messages, confirmed }
}

beforeEach(() => {
  vi.resetAllMocks()
  sessionStorage.clear()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
})
afterEach(() => {
  scope.stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('WhatsApp text queue', () => {
  it('skips the status request when SignalR confirms the outgoing message', async () => {
    api.startQueuedText.mockResolvedValueOnce(accepted(21))
    const queue = mount(undefined, true, true)
    queue.enqueue({ conversationId: 11, text: 'Hola' })
    await vi.advanceTimersByTimeAsync(1400)
    queue.messages.value = [{ clientRequestId: queue.entries.value[0]!.requestId } as WhatsAppMessage]
    await vi.advanceTimersByTimeAsync(2000)
    expect(queue.entries.value).toEqual([])
    expect(api.getQueuedText).not.toHaveBeenCalled()
    expect(api.startQueuedText).toHaveBeenCalledTimes(1)
  })

  it.each([[true, 1600], [false, 850]] as const)('checks a missing confirmation without resending, connected=%s', async (connected, delay) => {
    api.startQueuedText.mockResolvedValueOnce(accepted(21))
    api.getQueuedText.mockResolvedValueOnce(accepted(21)).mockResolvedValueOnce({
      data: { conversationId: 11, whatsAppMessageId: 'wamid.local' },
    })
    const queue = mount(undefined, true, connected)
    queue.enqueue({ conversationId: 11, text: 'Hola' })
    await vi.advanceTimersByTimeAsync(delay)
    expect(api.getQueuedText).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(650)
    expect(queue.confirmed).toHaveBeenCalledTimes(1)
    expect(api.startQueuedText).toHaveBeenCalledTimes(1)
  })

  it('keeps the prepared quick reply origin when retrying a failed send', async () => {
    const quickReplyOrigin = { preparedQuickReplyId: 6, quickReplyMessageId: 71 }
    sessionStorage.setItem(`whatsapp:text-queue:${owner.value}`, JSON.stringify([{
      requestId: 'original', conversationId: 11, text: 'Con chicharrón: $66.000', quickReplyOrigin, state: 'failed',
    }]))
    api.startQueuedText.mockResolvedValueOnce(accepted(21))
    const queue = mount()
    queue.retry(queue.entries.value[0]!)
    await flushPromises()
    expect(api.startQueuedText).toHaveBeenCalledExactlyOnceWith(11, expect.any(String),
      'Con chicharrón: $66.000', undefined, undefined, quickReplyOrigin)
  })

  it('restores a failed draft with a short error and ignores a second retry click', async () => {
    sessionStorage.setItem(`whatsapp:text-queue:${owner.value}`, JSON.stringify([{
      requestId: 'original', conversationId: 11, text: 'Hola', replyToMessageId: 7,
      state: 'failed', error: 'Meta WhatsApp HTTP 500: (#131000) Something went wrong | body: {"fbtrace_id":"trace-123"}',
    }]))
    api.startQueuedText.mockResolvedValueOnce(accepted(21))
    const queue = mount()
    const failed = queue.entries.value[0]!
    expect(failed.error).toBe('WhatsApp no pudo enviar el mensaje en este momento.')

    queue.retry(failed)
    queue.retry(failed)
    await flushPromises()

    expect(api.startQueuedText).toHaveBeenCalledExactlyOnceWith(11, expect.any(String), 'Hola', 7, undefined)
    expect(queue.entries.value).toHaveLength(1)
    expect(queue.entries.value[0]?.requestId).not.toBe(failed.requestId)
  })

  it('accepts identical texts locally and serializes admission until each request has an operation id', async () => {
    let accept!: (value: ReturnType<typeof accepted>) => void
    api.startQueuedText.mockReturnValueOnce(new Promise(resolve => { accept = resolve })).mockResolvedValueOnce(accepted(22))
    const queue = mount()
    queue.enqueue({ conversationId: 11, text: 'Hola' })
    queue.enqueue({ conversationId: 11, text: 'Hola' })
    expect(queue.entries.value.map(item => item.state)).toEqual(['submitting', 'queued'])
    expect(api.startQueuedText).toHaveBeenCalledTimes(1)
    accept(accepted(21))
    await flushPromises()
    expect(queue.entries.value.map(item => item.operationId)).toEqual([21, 22])
    expect(new Set(queue.entries.value.map(item => item.requestId)).size).toBe(2)
  })

  it('looks up a lost acknowledgement and recovers a pending message after reload', async () => {
    api.startQueuedText.mockRejectedValueOnce(new Error('Sin conexión'))
    api.getQueuedText.mockResolvedValueOnce(accepted(21))
    const queue = mount()
    queue.enqueue({ conversationId: 11, text: 'Hola' })
    await flushPromises()
    const id = queue.entries.value[0]!.requestId
    expect(api.getQueuedText).toHaveBeenCalledWith(id, undefined)
    expect(queue.entries.value[0]!.operationId).toBe(21)
    scope.stop()
    const afterReload = mount()
    const message = { id: 1, conversationId: 11, whatsAppMessageId: 'wamid.local', clientRequestId: id } as WhatsAppMessage
    api.getQueuedText.mockResolvedValueOnce({ data: message })
    await vi.advanceTimersByTimeAsync(800)
    expect(afterReload.entries.value).toEqual([])
    expect(afterReload.confirmed).toHaveBeenCalledExactlyOnceWith(message)
    expect(api.startQueuedText).toHaveBeenCalledTimes(1)
  })

  it('continues draining when a realtime confirmation arrives before the submission response', async () => {
    let accept!: (value: ReturnType<typeof accepted>) => void
    api.startQueuedText.mockReturnValueOnce(new Promise(resolve => { accept = resolve })).mockResolvedValueOnce(accepted(22))
    const queue = mount()
    queue.enqueue({ conversationId: 11, text: 'Primero' })
    queue.enqueue({ conversationId: 11, text: 'Segundo' })
    queue.messages.value = [{ clientRequestId: queue.entries.value[0]!.requestId } as WhatsAppMessage]
    await flushPromises()
    accept(accepted(21))
    await flushPromises()
    expect(queue.entries.value.map(item => item.operationId)).toEqual([22])
  })
})

describe('recuperación de WhatsApp', () => {
  it('reuses one request after confirmed absence and lets another chat run first', async () => {
    api.startQueuedText.mockRejectedValueOnce(new Error('timeout')).mockResolvedValue(accepted(4))
    api.getQueuedText.mockImplementation(async id => ({ data: { missing: true, requestId: id } }))
    const queue = mount(undefined, true)
    queue.enqueue({ conversationId: 1, text: 'primero' })
    queue.enqueue({ conversationId: 1, text: 'segundo' })
    queue.enqueue({ conversationId: 2, text: 'otro' })
    await flushPromises()
    expect(api.startQueuedText.mock.calls.map(args => args[2])).toEqual(['primero', 'otro'])
    await vi.advanceTimersByTimeAsync(1600)
    expect(api.startQueuedText.mock.calls.map(args => args[2])).toEqual(['primero', 'otro', 'primero', 'segundo'])
    expect(api.startQueuedText.mock.calls[2]).toEqual(api.startQueuedText.mock.calls[0])
  })

  it.each([404, 401, 403, 409, 410])('requires review instead of posting again on %i', async status => {
    api.startQueuedText.mockRejectedValue(new Error('timeout'))
    api.getQueuedText.mockRejectedValue(Object.assign(new Error('Revisar'), { status }))
    const queue = mount(undefined, true)
    queue.enqueue({ conversationId: 1, text: 'prueba' })
    queue.enqueue({ conversationId: 1, text: 'en espera' })
    await flushPromises()
    queue.retry(queue.entries.value[0]!)
    await vi.advanceTimersByTimeAsync(3000)
    expect(queue.entries.value.map(x => x.state)).toEqual(['unknown', 'queued'])
    expect(api.startQueuedText).toHaveBeenCalledTimes(1)
    queue.discard(queue.entries.value[0]!)
    expect(api.startQueuedText).toHaveBeenCalledTimes(2)
  })

  it('retains the original five-minute deadline on reload and accepts late confirmations', async () => {
    api.startQueuedText.mockRejectedValueOnce(new Error('timeout'))
    api.getQueuedText.mockRejectedValue(new Error('red'))
    const queue = mount(undefined, true)
    queue.enqueue({ conversationId: 1, text: 'primer texto' })
    const id = queue.entries.value[0]!.requestId
    await flushPromises()
    await vi.advanceTimersByTimeAsync(298000)
    scope.stop()
    const reloaded = mount(undefined, true)
    await vi.advanceTimersByTimeAsync(1999)
    expect(reloaded.entries.value[0]?.state).toBe('pending')
    await vi.advanceTimersByTimeAsync(1)
    expect(reloaded.entries.value[0]?.state).toBe('unknown')
    expect(api.startQueuedText).toHaveBeenCalledTimes(1)
    reloaded.messages.value = [{ clientRequestId: id } as WhatsAppMessage]
    await flushPromises()
    expect(reloaded.entries.value).toHaveLength(0)
  })

  it('does not resubmit after a session change or a lost acknowledgement', async () => {
    api.startQueuedText.mockRejectedValueOnce(new Error('timeout'))
    api.getQueuedText.mockResolvedValue(accepted(7))
    const queue = mount(undefined, true)
    queue.enqueue({ conversationId: 1, text: 'texto' })
    await flushPromises()
    expect(queue.entries.value[0]?.operationId).toBe(7)
    owner.value = 'another'
    expect(queue.entries.value).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(5000)
    owner.value = 'tenant-1:cashier-7'
    await vi.advanceTimersByTimeAsync(1000)
    expect(api.startQueuedText).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['image/jpeg', 'image'], ['audio/ogg', 'audio'], ['video/mp4', 'video'],
    ['application/pdf', 'document'], ['image/webp', 'sticker'],
  ])('keeps %s usable in memory when IndexedDB is unavailable', async (mime, kind) => {
    vi.stubGlobal('indexedDB', undefined)
    const { File } = await import('node:buffer')
    api.startQueuedMedia.mockResolvedValueOnce(accepted(11))
    const queue = mount(undefined, true)
    const file = new File(['original'], 'file', { type: mime }) as unknown as globalThis.File
    queue.enqueue({ conversationId: 3, text: '' }, file, kind === 'sticker')
    await vi.waitFor(() => expect(api.startQueuedMedia).toHaveBeenCalledTimes(1))
    expect(api.startQueuedMedia.mock.calls[0]![1]).toMatchObject({ kind, conversationId: 3 })
    expect(JSON.stringify(queue.entries.value)).not.toContain('original')
  })

  it('requires explicit authorization after expiry and reuses the key even then', async () => {
    api.startQueuedText.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(accepted(7))
    api.getQueuedText.mockRejectedValue(new Error('offline'))
    const queue = mount(undefined, true)
    queue.enqueue({ conversationId: 2, text: 'pendiente' })
    await flushPromises()
    const original = queue.entries.value[0]!
    await vi.advanceTimersByTimeAsync(300000)
    api.getQueuedText.mockResolvedValue({ data: { missing: true, requestId: original.requestId } })
    queue.retry(queue.entries.value[0]!)
    await flushPromises()
    expect(api.startQueuedText).toHaveBeenCalledTimes(1)
    queue.retry(queue.entries.value[0]!)
    await flushPromises()
    expect(api.startQueuedText).toHaveBeenCalledTimes(2)
    expect(api.startQueuedText.mock.calls[1]![1]).toBe(original.requestId)
    expect(api.startQueuedText.mock.calls[1]![6]).toMatchObject({ startedAt: original.recovery!.startedAt, authorizedAt: expect.any(String) })
  })

  it('keeps an expired submission under review if its timeout arrives late', async () => {
    let fail!: (error: Error) => void
    api.startQueuedText.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject }))
    const queue = mount(undefined, true)
    queue.enqueue({ conversationId: 1, text: 'mensaje' })
    await vi.advanceTimersByTimeAsync(300000)
    fail(new Error('timeout'))
    await flushPromises()
    expect(queue.entries.value[0]?.state).toBe('unknown')
    expect(api.getQueuedText).not.toHaveBeenCalled()
  })

  it('recovers at 4:59 with the original key and never after 5:00', async () => {
    api.startQueuedText.mockRejectedValue(new Error('timeout'))
    api.getQueuedText.mockImplementation(async id => ({ data: { missing: true, requestId: id } }))
    const queue = mount(undefined, true)
    queue.enqueue({ conversationId: 1, text: 'mensaje' })
    vi.setSystemTime(Date.now() + 297500)
    await flushPromises()
    await vi.advanceTimersByTimeAsync(1500)
    expect(api.startQueuedText).toHaveBeenCalledTimes(2)
    expect(api.startQueuedText.mock.calls[1]).toEqual(api.startQueuedText.mock.calls[0])
    await vi.advanceTimersByTimeAsync(1500)
    expect(api.startQueuedText).toHaveBeenCalledTimes(2)
    expect(queue.entries.value[0]?.state).toBe('unknown')
  })

  it('imports old undated entries only for manual review without exposing old content', () => {
    sessionStorage.setItem('whatsapp:text-queue:legacy', JSON.stringify([
      { requestId: 'old', conversationId: 2, text: 'private', state: 'queued' },
    ]))
    scope = effectScope()
    const queue = scope.run(() => useWhatsAppTextQueue(owner, () => [], vi.fn(), undefined, undefined, undefined, ref('legacy')))!
    expect(queue.entries.value[0]).toMatchObject({ requestId: 'old', state: 'unknown' })
    expect(JSON.stringify(queue.entries.value)).not.toContain('private')
    expect(sessionStorage.getItem('whatsapp:text-queue:legacy')).toBeNull()
    expect(api.startQueuedText).not.toHaveBeenCalled()
  })

  it('checks the original file after losing browser storage and rejects a different selection', async () => {
    vi.stubGlobal('indexedDB', undefined)
    const { File } = await import('node:buffer')
    const file = (content: string) => new File([content], 'file.jpg', { type: 'image/jpeg' }) as unknown as globalThis.File
    api.startQueuedMedia.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(accepted(12))
    api.getQueuedText.mockImplementation(async requestId => ({ data: { missing: true, requestId } }))
    const queue = mount(undefined, true)
    queue.enqueue({ conversationId: 1, text: 'archivo' }, file('a'))
    await vi.waitFor(() => expect(api.getQueuedText).toHaveBeenCalledTimes(1))
    scope.stop()
    const reload = mount(undefined, true)
    await vi.waitFor(() => expect(reload.entries.value[0]?.fileMissing).toBe(true))
    await reload.reselect(reload.entries.value[0]!, file('b'))
    expect(reload.entries.value[0]?.error).toContain('no coincide')
    await reload.reselect(reload.entries.value[0]!, file('a'))
    await flushPromises()
    expect(api.startQueuedMedia).toHaveBeenCalledTimes(1)
    reload.retry(reload.entries.value[0]!)
    await vi.waitFor(() => expect(api.startQueuedMedia).toHaveBeenCalledTimes(2))
    expect(api.startQueuedMedia.mock.calls[0]![0]).toBe(api.startQueuedMedia.mock.calls[1]![0])
  })

  it('recovers only the interrupted file in a batch with its original key', async () => {
    const { IDBFactory, IDBKeyRange } = await import('fake-indexeddb')
    vi.stubGlobal('indexedDB', new IDBFactory())
    vi.stubGlobal('IDBKeyRange', IDBKeyRange)
    const { File } = await import('node:buffer')
    vi.stubGlobal('File', File)
    const queue = mount(undefined, true)
    api.startQueuedMedia.mockResolvedValueOnce(accepted(1)).mockResolvedValueOnce(accepted(2))
      .mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(accepted(3))
    api.getQueuedText.mockImplementation(async (id, op) => op
      ? { data: { conversationId: 5, whatsAppMessageId: 'wamid.' + op } }
      : { data: { missing: true, requestId: id } })
    for (const i of [1, 2, 3]) queue.enqueue({ conversationId: 5, text: i === 1 ? 'foto' : '' },
      new File([String(i)], i + '.jpg', { type: 'image/jpeg' }) as unknown as globalThis.File)
    await vi.waitFor(() => expect(api.startQueuedMedia).toHaveBeenCalledTimes(3))
    await flushPromises()
    scope.stop()
    mount(undefined, true)
    await vi.advanceTimersByTimeAsync(2500)
    await vi.waitFor(() => expect(api.startQueuedMedia).toHaveBeenCalledTimes(4))
    expect(api.startQueuedMedia.mock.calls.map(call => call[3])).toEqual(['foto', '', '', ''])
    expect(api.startQueuedMedia.mock.calls[2]![0]).toBe(api.startQueuedMedia.mock.calls[3]![0])
  })
})
