import { onScopeDispose, shallowRef, watch, watchEffect, type Ref } from 'vue'
import { whatsappApi } from '@/services/MainAPI/whatsappApi'
import { formatWhatsAppOperationError, whatsAppPollDelay } from '@/helpers/whatsappOperation'
import { generatePosCreationKey } from '@/utils/posCreationKey'
import { fileDigest, forgetMedia, loadMedia, mediaKind, purgeMedia, recoveryWindow, storeMedia } from '@/helpers/whatsappPendingMedia'
import type { WhatsAppRecovery, WhatsAppMessage, WhatsAppPreparedQuickReplyOrigin } from '@/types/whatsapp'

interface TextIntent {
  conversationId: number
  text: string
  replyToMessageId?: number
  quickReplyId?: number
  suggestionReplies?: { sent: string[]; edited: string[] }
  quickReplyOrigin?: WhatsAppPreparedQuickReplyOrigin
}

type QueuedText = TextIntent & {
  recovery?: WhatsAppRecovery
  createdAt?: number
  missing?: boolean
  fileMissing?: boolean
  media?: { name: string; size: number; type: string; digest?: string; key: string }
  requestId: string
  operationId?: number
  state: 'queued' | 'submitting' | 'pending' | 'failed' | 'unknown'
  error?: string
}

type QueueError = Error & { status?: number; serverCode?: string }

const requestKey = () => generatePosCreationKey().replace(/-/g, '')
const definite = (error: QueueError) => [400, 403, 409, 413, 422].includes(error.status ?? 0)
  && error.serverCode !== 'send_review'

export function useWhatsAppTextQueue(owner: Ref<string>, messages: (id: number) => readonly WhatsAppMessage[],
  confirmed: (message: WhatsAppMessage) => void,
  onSuggestionRepliesSent?: (conversationId: number, replies: NonNullable<TextIntent['suggestionReplies']>) => void,
  context?: (id: number) => Pick<WhatsAppRecovery, 'scope' | 'lineId' | 'revision'> | undefined,
  ready?: Readonly<Ref<boolean>>, legacyOwner?: Readonly<Ref<string>>, realtimeConnected?: Readonly<Ref<boolean>>) {
  const files = new Map<string, File>()
  const preparing = new Map<string, Promise<void>>()
  const verifying = new Set<string>()
  const expirations = new Map<string, ReturnType<typeof setTimeout>>()
  const current = (id: string) => entries.value.find(item => item.requestId === id)
  const online = () => !ready || ready.value
  const expired = (item: QueuedText) => !item.createdAt || Date.now() >= item.createdAt + recoveryWindow
  const entries = shallowRef<QueuedText[]>([])
  const submitting = new Set<string>()
  const polling = new Map<string, ReturnType<typeof setTimeout>>()
  let active = true
  const storageKey = (scope: string) => `whatsapp:text-queue:${scope}`

  function write(next: QueuedText[]) {
    entries.value = next
    if (!owner.value) return
    try {
      if (next.length) sessionStorage.setItem(storageKey(owner.value), JSON.stringify(next))
      else sessionStorage.removeItem(storageKey(owner.value))
    } catch {}
  }

  function update(requestId: string, changes: Partial<QueuedText>) {
    write(entries.value.map(item => item.requestId === requestId ? { ...item, ...changes } : item))
  }

  function visible(scope: string, item: QueuedText) {
    return active && owner.value === scope && entries.value.some(row => row.requestId === item.requestId)
  }

  function cancelPoll(key: string) {
    clearTimeout(polling.get(key))
    polling.delete(key)
  }

  function remove(requestId: string) {
    const item = current(requestId)
    if (item) release(item)
    write(entries.value.filter(item => item.requestId !== requestId))
  }

  function release(item: QueuedText) {
    cancelPoll(item.requestId)
    clearTimeout(expirations.get(item.requestId))
    expirations.delete(item.requestId)
    files.delete(item.requestId)
    if (item.media) void forgetMedia(item.media.key)
  }

  function expire(item: QueuedText) {
    if (!current(item.requestId)) return
    release(item)
    update(item.requestId, { state: 'unknown', error: 'Pasaron cinco minutos. Revisa el historial antes de continuar.' })
  }

  function deadline(item: QueuedText) {
    if (expired(item)) { expire(item); return }
    expirations.set(item.requestId, setTimeout(() => expire(item), item.createdAt! + recoveryWindow - Date.now()))
  }

  function poll(item: QueuedText, delay = 700, attempt = 0) {
    const scope = owner.value
    cancelPoll(item.requestId)
    if (!online() || expired(item)) return
    polling.set(item.requestId, setTimeout(() => {
      polling.delete(item.requestId)
      if (visible(scope, item) && online()) void verify(current(item.requestId)!, attempt)
    }, delay))
  }

  function accepted(item: QueuedText, operationId: number, attempt = 0) {
    const next = { ...item, operationId, state: 'pending' as const, error: undefined, missing: false }
    update(item.requestId, next)
    if (expired(item)) expire(next)
    else poll(next, whatsAppPollDelay(attempt, realtimeConnected?.value), attempt)
    void drain(item.conversationId)
  }

  async function verify(item: QueuedText, attempt = 0, manual = false) {
    const scope = owner.value
    const key = item.requestId
    if (!online() || verifying.has(key) || !visible(scope, item)) return
    verifying.add(key)
    cancelPoll(key)
    try {
      const { data } = item.recovery
        ? await whatsappApi.getQueuedText(key, item.operationId, item.recovery)
        : await whatsappApi.getQueuedText(key, item.operationId)
      if (!visible(scope, item)) return
      if (data && 'pending' in data) {
        accepted(item, data.operationId, attempt + 1)
      } else if (data && 'missing' in data && data.missing && data.requestId === key && item.recovery && !item.operationId) {
        if (manual || expired(item) || item.recovery.authorizedAt) {
          update(key, { state: 'unknown', missing: true, error: 'La API confirmó que falta el envío.' })
        } else {
          update(key, { state: 'queued', missing: false, error: undefined })
          scheduleDrain(item)
        }
      } else if (data && 'whatsAppMessageId' in data && data.whatsAppMessageId && data.conversationId === item.conversationId) {
        remove(key)
        confirmed(data)
        if (item.suggestionReplies) onSuggestionRepliesSent?.(item.conversationId, item.suggestionReplies)
        void drain(item.conversationId)
      } else update(key, { state: 'unknown', error: 'Verifica el historial.' })
    } catch (caught) {
      if (!visible(scope, item)) return
      const error = caught as QueueError
      if (!manual && !expired(item) && (!error.status || error.status === 408 || error.status === 429 || error.status >= 500) && !error.serverCode) {
        poll(item, Math.min(15000, 1000 * 2 ** Math.min(attempt, 4)), attempt + 1)
      } else {
        update(key, { state: 'unknown', missing: false, error: error.message })
      }
    } finally { verifying.delete(key) }
  }

  function scheduleDrain(item: QueuedText) {
    const scope = owner.value
    cancelPoll(item.requestId)
    polling.set(item.requestId, setTimeout(() => {
      polling.delete(item.requestId)
      if (visible(scope, item)) void drain(item.conversationId)
    }, 1500))
  }

  async function drain(conversationId: number) {
    const scope = owner.value
    const lock = scope + ':' + conversationId
    if (!active || !scope || !online() || submitting.has(lock)) return
    submitting.add(lock)
    try {
      while (active && owner.value === scope && online()) {
        const item = entries.value.find(row => row.conversationId === conversationId &&
          (!row.operationId || row.state === 'unknown' || row.state === 'failed'))
        if (!item || item.state !== 'queued') return
        const key = item.requestId
        const recovery = item.recovery
        const authorized = recovery?.authorizedAt
        if (!authorized && expired(item)) { expire(item); return }
        if (context && !recovery) { update(key, { state: 'unknown', error: 'Revisa la sesión y la atención.' }); return }
        update(key, { state: 'submitting', missing: false })
        try {
          let response
          if (item.media && recovery) {
            await preparing.get(key)
            let file = files.get(key)
            if (!file) {
              const stored = await loadMedia(item.media.key).catch(() => undefined)
              if (stored && stored.expires > Date.now()) file = new File([stored.file], item.media.name, { type: item.media.type })
            }
            if (!visible(scope, item)) return
            if (!file || !current(key)?.media?.digest || (!files.has(key) && await fileDigest(file) !== current(key)?.media?.digest)) {
              update(key, { state: 'unknown', fileMissing: true, error: 'Selecciona el archivo original para continuar.' })
              return
            }
            if (!visible(scope, item) || !online() || (!authorized && expired(item))) {
              if (visible(scope, item)) update(key, { state: 'unknown', error: 'Verifica el archivo antes de continuar.' })
              return
            }
            response = await whatsappApi.startQueuedMedia(key, recovery, file, item.text, item.replyToMessageId)
          } else {
            const args = [conversationId, key, item.text, item.replyToMessageId, item.quickReplyId] as const
            response = recovery ? await whatsappApi.startQueuedText(...args, item.quickReplyOrigin, recovery)
              : item.quickReplyOrigin ? await whatsappApi.startQueuedText(...args, item.quickReplyOrigin)
              : await whatsappApi.startQueuedText(...args)
          }
          if (!visible(scope, item)) continue
          if (!response.data?.operationId) { update(key, { state: 'unknown' }); return }
          accepted(current(key)!, response.data.operationId)
        } catch (caught) {
          if (!visible(scope, item)) continue
          const error = caught as QueueError
          if (expired(item) || definite(error) || error.serverCode === 'send_review' || error.status === 401) {
            update(key, { state: 'unknown', error: error.message })
          } else {
            update(key, { state: 'pending', error: error.message })
            void verify(current(key)!)
          }
          return
        }
      }
    } finally { submitting.delete(lock) }
  }

  function enqueue(intent: TextIntent, file?: File, sticker = false) {
    const key = requestKey()
    const createdAt = Date.now()
    const origin = context?.(intent.conversationId)
    const recovery: WhatsAppRecovery | undefined = origin && { ...origin, conversationId: intent.conversationId,
      startedAt: new Date(createdAt).toISOString(), kind: file ? mediaKind(file, sticker) : 'text' }
    const media = file && { name: file.name, type: file.type, size: file.size, key: owner.value + ':' + key }
    const item: QueuedText = { ...intent, requestId: key, createdAt, recovery, media, state: 'queued' }
    write([...entries.value, item])
    deadline(item)
    if (file && media) {
      const scope = owner.value
      files.set(key, file)
      preparing.set(key, (async () => {
        const digest = await fileDigest(file)
        if (!visible(scope, item) || expired(item)) return
        update(key, { media: { ...media, digest } })
        await storeMedia({ key: media.key, file, expires: createdAt + recoveryWindow })
      })().catch(() => {
        if (visible(scope, item)) update(key, { error: 'El archivo solo está disponible en esta pestaña.' })
      }).finally(() => preparing.delete(key)))
    }
    void drain(intent.conversationId)
  }

  function retry(item: QueuedText) {
    const saved = current(item.requestId)
    if (!saved || !online() || verifying.has(saved.requestId)) return
    if (saved.state === 'failed' && !saved.recovery && !context) {
      remove(saved.requestId)
      enqueue(saved)
    } else if (saved.state === 'unknown') {
      if (saved.missing && saved.recovery && !saved.operationId) {
        update(saved.requestId, { state: 'queued', missing: false, error: undefined,
          recovery: { ...saved.recovery, authorizedAt: new Date().toISOString() } })
        void drain(saved.conversationId)
      } else void verify(saved, 0, true)
    }
  }

  async function reselect(item: QueuedText, file?: File) {
    if (!file || !item.media) return
    const scope = owner.value
    const digest = await fileDigest(file).catch(() => '')
    if (!visible(scope, item)) return
    if (!digest || digest !== item.media.digest || file.name !== item.media.name || file.type !== item.media.type) {
      update(item.requestId, { error: 'El archivo no coincide con el original.' })
      return
    }
    files.set(item.requestId, file)
    update(item.requestId, { fileMissing: false, error: undefined })
    void verify(current(item.requestId)!, 0, true)
  }

  function discard(item: QueuedText) {
    if (!current(item.requestId)) return
    remove(item.requestId)
    void drain(item.conversationId)
  }

  function stop() {
    for (const key of polling.keys()) cancelPoll(key)
    expirations.forEach(timer => clearTimeout(timer))
    expirations.clear()
    files.clear()
  }

  function resume() {
    if (!online()) return
    purgeMedia()
    for (const item of entries.value) {
      if (item.state === 'queued' && !polling.has(item.requestId)) void drain(item.conversationId)
      else if (item.state === 'pending') poll(item)
    }
  }

  watch(owner, scope => {
    stop()
    try {
      const saved = scope ? JSON.parse(sessionStorage.getItem(storageKey(scope)) ?? '[]') as QueuedText[] : []
      const oldKey = scope && legacyOwner?.value ? storageKey(legacyOwner.value) : undefined
      const legacy = oldKey && sessionStorage.getItem(oldKey)
      if (legacy && oldKey) {
        let previous: QueuedText[] = []
        try { previous = JSON.parse(legacy) } catch {}
        if (!Array.isArray(previous)) previous = []
        for (const { requestId, conversationId, operationId } of previous) {
          if (requestId && conversationId && !saved.some(row => row.requestId === requestId)) {
            saved.push({ requestId, conversationId, operationId, state: 'unknown', text: 'Envío anterior sin confirmar' })
          }
        }
        try {
          sessionStorage.setItem(storageKey(scope), JSON.stringify(saved))
          sessionStorage.removeItem(oldKey)
        } catch {}
      }
      entries.value = saved.map(item => ({
        ...item,
        state: expired(item) ? (item.state === 'failed' && !context ? 'failed' : 'unknown')
          : item.state === 'submitting' || item.state === 'queued' && item.recovery?.authorizedAt ? 'pending' : item.state,
        error: item.error ? formatWhatsAppOperationError(item.error) : undefined,
      }))
    } catch { entries.value = [] }
    for (const item of entries.value) {
      if (!expired(item)) deadline(item)
      else if (item.media) void forgetMedia(item.media.key)
    }
    resume()
  }, { immediate: true, flush: 'sync' })

  if (ready) watch(ready, resume)

  watchEffect(() => {
    for (const item of entries.value) {
      if (messages(item.conversationId).some(message => message.clientRequestId === item.requestId)) {
        remove(item.requestId)
        void drain(item.conversationId)
      }
    }
  })

  onScopeDispose(() => {
    active = false
    stop()
  })

  return { entries, enqueue, retry, discard, reselect, resume }
}
