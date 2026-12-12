export function isLikelyPhoneNumber(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed || !/^\+?[\d\s().-]+$/.test(trimmed)) return false

  const digits = trimmed.replace(/\D/g, '')
  return digits.length === 10 || (digits.length === 12 && digits.startsWith('57'))
}

export function normalizePhoneForSearch(value: string): string {
  const digits = value.replace(/\D/g, '')
  return digits.length === 12 && digits.startsWith('57')
    ? digits.slice(2)
    : digits
}

/** WhatsApp click-to-chat accepts country code + subscriber number, without punctuation. */
export function supplierWhatsAppUrl(phone?: string | null): string | undefined {
  const value = phone?.trim()
  if (!value || !/^\+?[\d\s().-]+$/.test(value)) return
  const digits = value.replace(/\D/g, '')
  if (!value.startsWith('+') && /^[36]\d{9}$/.test(digits)) return `https://wa.me/57${digits}`
  const international = digits.replace(/^00/, '')
  if (international.startsWith('57') && !/^57[36]\d{9}$/.test(international)) return
  const explicitCode = value.startsWith('+') || digits.startsWith('00') || digits.length > 10
  if (explicitCode && /^[1-9]\d{7,14}$/.test(international)) return `https://wa.me/${international}`
}
