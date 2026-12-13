import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { whatsappApi } from '@/services/MainAPI/whatsappApi'
import type { WhatsAppAssistanceSnapshot, WhatsAppAssistanceInput, WhatsAppAssistanceRequest, WhatsAppConversation } from '@/types/whatsapp'

export function assistanceCoversChat(agreement: WhatsAppAssistanceRequest, conversation: WhatsAppConversation) {
  return !conversation.isCentralChannel && agreement.sourceBranchId === conversation.branchId
    && (conversation.branchLineId == null ? !agreement.coexistenceEnabled : conversation.branchLineId === agreement.branchLineId)
}

export const useWhatsAppAssistanceStore = defineStore('whatsapp-assistance', () => {
  const data = ref<WhatsAppAssistanceSnapshot | null>(null)
  const error = ref('')
  const busy = ref(false)
  let scope = ''
  let revision = 0

  const requests = computed(() => data.value?.requests ?? [])
  const branch = computed(() => data.value?.branchId)
  const outgoing = computed(() => requests.value.find(r => r.sourceBranchId === branch.value
    && (r.status === 'pending' || r.status === 'active')))
  const incoming = computed(() => requests.value.filter(r => r.receivingBranchId === branch.value && r.status === 'pending'))
  const active = computed(() => requests.value.filter(r => r.status === 'active'))
  const blocked = computed(() => outgoing.value?.status === 'active' && outgoing.value.receiverDispatches ? outgoing.value : null)
  const signature = computed(() => active.value.map(r => r.id).sort((a, b) => a - b).join(','))

  function setScope(next: string) {
    if (scope === next) return
    scope = next
    revision++
    data.value = null
    error.value = ''
  }

  async function refresh() {
    if (!scope) return
    const ticket = ++revision
    try {
      const snapshot = await whatsappApi.getAssistance()
      if (ticket !== revision) return
      data.value = snapshot
      error.value = ''
    } catch (cause) {
      if (ticket === revision) error.value = cause instanceof Error ? cause.message : 'No se pudo consultar el apoyo.'
    }
  }

  async function change(operation: () => Promise<unknown>) {
    if (busy.value) return false
    busy.value = true
    const currentScope = scope
    try {
      await operation()
      return true
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'No se pudo actualizar el apoyo.'
      await refresh()
      if (scope === currentScope) error.value = message
      return false
    } finally {
      busy.value = false
    }
  }

  async function request(input: WhatsAppAssistanceInput) {
    const saved = await change(() => whatsappApi.requestAssistance(input))
    if (saved) await refresh()
    return saved
  }

  async function respond(id: number, action: 'accept' | 'reject' | 'resume' | 'cancel') {
    const saved = await change(() => whatsappApi.respondToAssistance(id, action))
    if (saved) await refresh()
    return saved
  }

  return { data, error, busy, branch, outgoing, incoming, requests, blocked, active, signature, setScope, refresh, request, respond }
})
