import type { WhatsAppMessage } from '@/types/whatsapp'

export function whatsAppSuggestionText(message: WhatsAppMessage) {
  if (message.direction !== 'inbound' || message.hiddenSource || message.isHistorical) return undefined
  if (message.type === 'text') return message.textBody.trim()
  if (message.type === 'audio' && message.audioTranscription?.status === 'completed')
    return message.audioTranscription.text?.trim()
}
