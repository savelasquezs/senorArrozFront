import type { ApiResponse } from '@/types/common'

type PendingOperation = { operationId: number; pending: true }
type OperationResponse<T> = ApiResponse<T | PendingOperation>

export function formatWhatsAppOperationError(message: string): string {
  const provider = /^(?:Meta WhatsApp|WhatsApp Meta) HTTP \d{3}:\s*([^\r\n]*)/i.exec(message)
  if (provider) {
    const summary = provider[1]?.split(' | body:', 1)[0] ?? ''
    const code = /\bcode=(\d+)\b/.exec(summary)?.[1] ?? /^\(#(\d+)\)/.exec(summary)?.[1]
    switch (code) {
      case '131000':
      case '131016':
        return 'WhatsApp no pudo enviar el mensaje en este momento.'
      case '131047':
        return 'La ventana de atención terminó. Envía una plantilla aprobada.'
      case '131026':
        return 'WhatsApp no pudo entregar el mensaje a este destinatario.'
      default:
        return code ? `Meta no pudo completar la operación (${code}).` : 'Meta no pudo completar la operación.'
    }
  }
  if (/^Meta WhatsApp (?:timeout|network_error|invalid_response):/i.test(message)) {
    return 'WhatsApp no confirmó el resultado. Revisa el historial del chat antes de volver a enviar.'
  }
  return message
}

function pendingId<T>(response: OperationResponse<T>): number | null {
  const value = response.data
  if (value && typeof value === 'object' && 'pending' in value && value.pending === true
    && 'operationId' in value && Number.isInteger(value.operationId) && Number(value.operationId) > 0) {
    return Number(value.operationId)
  }
  return null
}

export function whatsAppPollDelay(attempt: number, realtime = false): number {
  if (attempt === 0) return realtime ? 1600 : 850
  if (attempt === 1) return 650
  return Math.min(600 * attempt, 3000)
}

export async function resolveWhatsAppOperation<T>(
  start: () => Promise<OperationResponse<T>>,
  poll: (operationId: number) => Promise<OperationResponse<T>>,
  maxWaitMs = 180_000,
): Promise<ApiResponse<T>> {
  let response = await start()
  const deadline = Date.now() + maxWaitMs
  let polls = 0
  for (let id = pendingId(response); id !== null; id = pendingId(response)) {
    if (Date.now() >= deadline) {
      throw new Error(`El envío ${id} sigue pendiente. Revisa el chat antes de enviar otra vez.`)
    }
    await new Promise(resolve => setTimeout(resolve, whatsAppPollDelay(polls++)))
    response = await poll(id)
  }
  return response as ApiResponse<T>
}
