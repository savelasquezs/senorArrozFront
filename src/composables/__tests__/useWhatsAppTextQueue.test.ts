import { effectScope, ref, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { useWhatsAppTextQueue } from '../useWhatsAppTextQueue'
import type { WhatsAppMessage } from '@/types/whatsapp'

const api = vi.hoisted(() => ({ startQueuedText: vi.fn(), getQueuedText: vi.fn() }))
vi.mock('@/services/MainAPI/whatsappApi', () => ({ whatsappApi: api }))

const accepted = (operationId: number) => ({ data: { operationId, pending: true } })
let scope: EffectScope
const owner = ref('tenant-1:cashier-7')

function mount(messages = ref<WhatsAppMessage[]>([])) {
  scope = effectScope()
  const confirmed = vi.fn()
  const queue = scope.run(() => useWhatsAppTextQueue(owner, () => messages.value, confirmed))!
  return { ...queue, messages, confirmed }
}

beforeEach(() => {
  vi.resetAllMocks()
  sessionStorage.clear()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
})
afterEach(() => {
  scope.stop()
  vi.useRealTimers()
})

describe('WhatsApp text queue', () => {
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
