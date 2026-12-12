import { describe, expect, it } from 'vitest'
import { isLikelyPhoneNumber, normalizePhoneForSearch, supplierWhatsAppUrl } from '../phoneInput'

describe('phone input helpers', () => {
  it('recognizes and normalizes a Colombian WhatsApp phone number', () => {
    const pasted = '+57 300 123 4567'

    expect(isLikelyPhoneNumber(pasted)).toBe(true)
    expect(normalizePhoneForSearch(pasted)).toBe('3001234567')
  })

  it('normalizes spaces, parentheses and hyphens in phone numbers', () => {
    const pasted = '(601) 234-5678'

    expect(isLikelyPhoneNumber(pasted)).toBe(true)
    expect(normalizePhoneForSearch(pasted)).toBe('6012345678')
  })

  it.each([
    ['(601) 234-5678', 'https://wa.me/576012345678'],
    ['573001234567', 'https://wa.me/573001234567'],
    ['00 34 612 345 678', 'https://wa.me/34612345678'],
    ['+1 (202) 555-0123', 'https://wa.me/12025550123'],
    ['+57 123', undefined], ['+57 300 123', undefined], ['300abc1234567', undefined], [null, undefined],
  ])('builds supplier links only for routable numbers: %s', (phone, url) => {
    expect(supplierWhatsAppUrl(phone)).toBe(url)
  })

  it('does not classify names or WhatsApp usernames as phone numbers', () => {
    expect(isLikelyPhoneNumber('María 300')).toBe(false)
    expect(isLikelyPhoneNumber('@villaa_999')).toBe(false)
    expect(isLikelyPhoneNumber('2026-08-02')).toBe(false)
  })
})
