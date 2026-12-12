import type { WhatsAppMessage } from '@/types/whatsapp'

export interface WhatsAppCustomerAddress {
  messageId: number
  address: string
  neighborhood?: string
  recipient?: string
}
export type WhatsAppCustomerAddressPrefill =
  | { address: WhatsAppCustomerAddress; complement?: never }
  | { address?: WhatsAppCustomerAddress; complement: string }

export const addressAdditionalInfoLimit = 100

const streetAddress = /\b(?:calle|cl\.?|carrera|cra\.?|kr\.?|avenida|av\.?|diagonal|dg\.?|transversal|tv\.?)\s+\d{1,4}[a-z]?(?:\s+(?:bis|sur|norte))?(?:\s*#\s*|\s+(?:n(?:ro|o|[úu]mero)\.?|n[º°])\s*|\s+)\d{1,4}[a-z]?(?:\s+(?:bis|sur|norte))?(?:\s*-\s*|\s+)\d{1,4}[a-z]?\b/gi
const recipientName = /\b(?:recibe|recibir[áa]|a nombre de|(?:mi\s+)?nombre(?:\s+es)?)\s*:?\s*([\p{L}][\p{L}'’-]*(?:[ \t]+[\p{L}][\p{L}'’-]*){1,5}?)(?=\s*(?:[.,;\r\n]|$)|\s+(?:y\s+)?(?:la\s+)?direcci[oó]n\b|\s+(?:en|para)\s*\.)/iu
const unitPattern = /\b(?<unit>piso|apto\.?|apartamento)\s*(?:es\s+(?:el\s+)?)?[:#-]?\s*(?<number>\d{1,6}[a-z]?|[a-z]\d{1,6})\b|\b(?<ordinal>primer[oa]?|segund[oa]|tercer[oa]?|cuart[oa]|quint[oa]|\d{1,2}(?:er|ro|do|to|[°º]))\s+piso\b/gi
const ordinals = ['primer', 'segund', 'tercer', 'cuart', 'quint']

function isCustomerText(message: WhatsAppMessage) {
  return message.direction === 'inbound' && message.type === 'text' && !message.hiddenSource && !message.isHistorical
}

export function findWhatsAppCustomerAddress(messages: readonly WhatsAppMessage[], now: number): WhatsAppCustomerAddress | undefined {
  for (const message of messages.slice(-12).reverse()) {
    if (!isCustomerText(message)) continue
    if (now - Date.parse(message.timestamp) > 24 * 60 * 60 * 1000) break
    const addresses = [...message.textBody.matchAll(streetAddress)]
    if (!addresses.length) continue
    if (addresses.length !== 1 || /\b(?:no\s+es|no\s+era|direcci[oó]n anterior)\b/i.test(message.textBody)) return
    const match = addresses[0]!
    const suffix = message.textBody.slice(match.index! + match[0].length)
    const neighborhood = suffix.match(/^[,;\s]*(barrio\s+[^,.;\r\n]+)/i)?.[1]?.split(/\b(?:piso|apto|apartamento|torre)\b/i)[0]?.trim()
    const recipient = message.textBody.replace(match[0], '.').match(recipientName)?.[1]?.trim()
    return { messageId: message.id, address: match[0], neighborhood, recipient }
  }
}

export function normalizeWhatsAppNeighborhood(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
    .replace(/^barrio\s+/, '').replace(/\s+/g, ' ')
}

function readUnits(text: string) {
  return Array.from(text.matchAll(unitPattern), match => {
    const groups = match.groups!
    const unit = groups.unit?.toLowerCase().startsWith('ap') ? 'Apto' : 'Piso'
    const ordinal = groups.ordinal?.toLowerCase() ?? ''
    const number = groups.number?.toUpperCase()
      ?? (ordinal.match(/^\d+/)?.[0] ?? String(ordinals.findIndex(prefix => ordinal.startsWith(prefix)) + 1))
    return { unit, number, index: match.index!, text: match[0] }
  })
}

export function findWhatsAppAddressComplement(messages: readonly WhatsAppMessage[], now: number, fromMessageId?: number) {
  const units = new Map<string, string>()
  let latest = 0
  let messageId: number | undefined
  const recent = messages.slice(-12)
  const start = recent.findIndex(message => message.id === fromMessageId)
  for (const message of recent.slice(Math.max(start, 0)).reverse()) {
    if (!isCustomerText(message)) continue
    const at = Date.parse(message.timestamp)
    if (!Number.isFinite(at) || now - at > 24 * 60 * 60 * 1000 || latest && latest - at > 3 * 60 * 1000) break
    const text = message.textBody
    if (/\b(?:no\s+es|no\s+era|anterior|equivoqu[eé]|en\s+vez)\b/i.test(text)) break
    const found = readUnits(text)
    if (!found.length) {
      if (units.size) break
      continue
    }
    latest ||= at
    messageId ??= message.id
    for (const { unit, number } of found.reverse()) if (!units.has(unit)) units.set(unit, number)
    if (units.size === 2) break
  }
  if (messageId == null) return
  const text = ['Piso', 'Apto'].filter(unit => units.has(unit)).map(unit => `${unit} ${units.get(unit)}`).join(', ')
  return { messageId, text }
}

export function mergeWhatsAppAddressComplement(current: string, supplement: string) {
  const remaining = new Map(readUnits(supplement).map(({ unit, number }) => [unit, number]))
  let updated = current.trim()
  for (const entry of readUnits(updated).reverse()) {
    const value = remaining.get(entry.unit)
    if (!value) continue
    if (value !== entry.number) updated = updated.slice(0, entry.index) + `${entry.unit} ${value}` + updated.slice(entry.index + entry.text.length)
    remaining.delete(entry.unit)
  }
  return [updated, ...Array.from(remaining, ([unit, number]) => `${unit} ${number}`)].filter(Boolean).join(', ')
}
