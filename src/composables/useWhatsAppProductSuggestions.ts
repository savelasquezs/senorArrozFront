import { computed, onScopeDispose, shallowRef, watch, type ObjectDirective, type Ref } from 'vue'
import { useDebouncedCallback } from '@/composables/useDebouncedCallback'
import { whatsappApi } from '@/services/MainAPI/whatsappApi'
import { whatsAppSuggestionText } from '@/helpers/whatsappSuggestionText'
import type { WhatsAppMessage, WhatsAppProductSuggestion, WhatsAppProductSuggestions } from '@/types/whatsapp'

export function useWhatsAppProductSuggestions(
  conversationId: Readonly<Ref<number | undefined>>,
  scope: Readonly<Ref<string>>,
  version: Readonly<Ref<number | null | undefined>>,
  messages: Readonly<Ref<WhatsAppMessage[]>>,
) {
  const result = shallowRef<WhatsAppProductSuggestions | null>(null)
  const recent = computed(() => messages.value
    .filter(message => !message.draftProductApplied && whatsAppSuggestionText(message))
    .slice(-10))
  const signature = computed(() => JSON.stringify(recent.value.map(message => [message.id, whatsAppSuggestionText(message)])))
  const byMessage = computed(() => new Map(result.value?.messages.map(row => [row.messageId, row.suggestions])))
  let controller: AbortController | undefined
  const shown = new Set<string>()
  const observed = new WeakMap<Element, { chatId: number; ids: string[] }>()
  const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    const chatId = conversationId.value
    if (!chatId || document.visibilityState === 'hidden') return
    const ids = entries.filter(entry => entry.isIntersecting)
      .flatMap(entry => {
        const row = observed.get(entry.target)
        return row?.chatId === chatId ? row.ids : []
      }).filter(id => !shown.has(id))
    ids.forEach(id => shown.add(id))
    for (let offset = 0; offset < ids.length; offset += 100) {
      void whatsappApi.recordProductSuggestionActivity(chatId, 'shown', ids.slice(offset, offset + 100))
    }
  })

  function observe(element: HTMLElement, suggestions: WhatsAppProductSuggestion[]) {
    const chatId = conversationId.value
    if (!observer || !chatId) return
    const ids = suggestions.flatMap(suggestion => suggestion.auditId ? [suggestion.auditId] : [])
    const prior = observed.get(element)
    if (prior?.chatId === chatId && prior.ids.join() === ids.join()) return
    observer.unobserve(element)
    observed.set(element, { chatId, ids })
    if (ids.some(id => !shown.has(id))) observer.observe(element)
  }
  const visible: ObjectDirective<HTMLElement, WhatsAppProductSuggestion[]> = {
    mounted: (element, binding) => observe(element, binding.value),
    updated: (element, binding) => observe(element, binding.value),
    unmounted: element => observer?.unobserve(element),
  }
  onScopeDispose(() => observer?.disconnect())

  const delayed = useDebouncedCallback(() => void reload(), 200)
  async function reload() {
    delayed.cancel()
    controller?.abort()
    const id = conversationId.value
    if (!id || !recent.value.length) {
      result.value = null
      return
    }
    const request = new AbortController()
    controller = request
    try {
      const response = await whatsappApi.getProductSuggestions(id, recent.value.map(message => message.id), request.signal)
      if (!request.signal.aborted && conversationId.value === id) result.value = response.data ?? null
    } catch {
      if (!request.signal.aborted) result.value = null
    }
  }
  watch([conversationId, scope], () => {
    result.value = null
    shown.clear()
  }, { flush: 'sync' })
  watch(signature, () => { result.value = null }, { flush: 'sync' })
  watch([conversationId, scope, signature, version], ([id, key, text], [oldId, oldKey, oldText]) => {
    if (id && recent.value.length && id === oldId && key === oldKey && text === oldText) {
      delayed.schedule()
    } else void reload()
  }, { immediate: true })
  onScopeDispose(() => controller?.abort())
  return { byMessage, branchId: computed(() => result.value?.branchId), reload, visible }
}
