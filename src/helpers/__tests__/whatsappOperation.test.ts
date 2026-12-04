import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatWhatsAppOperationError, resolveWhatsAppOperation } from '../whatsappOperation'

const pending = { isSuccess: true, errors: [], message: 'Aceptado', data: { operationId: 81, pending: true as const } }
const sent = { isSuccess: true, errors: [], message: 'Enviado', data: { id: 10 } }

describe('WhatsApp operations', () => {
  afterEach(() => vi.useRealTimers())

  it('shows a short message for direct and already saved Meta 131000 failures', () => {
    const body = '{"error":{"code":131000,"fbtrace_id":"trace-123"}}'
    const expected = 'WhatsApp no pudo enviar el mensaje en este momento.'
    expect(formatWhatsAppOperationError(`Meta WhatsApp HTTP 500: (#131000) Something went wrong [type=OAuthException, code=131000] | body: ${body}`)).toBe(expected)
    expect(formatWhatsAppOperationError(`WhatsApp Meta HTTP 500: (#131000) Something went wrong | body: ${body}`)).toBe(expected)
  })

  it('keeps local validation and tells the operator when to use a template', () => {
    expect(formatWhatsAppOperationError('El mensaje no puede estar vacío.')).toBe('El mensaje no puede estar vacío.')
    expect(formatWhatsAppOperationError('Meta WhatsApp HTTP 400: (#131047) Re-engagement message')).toBe(
      'La ventana de atención terminó. Envía una plantilla aprobada.',
    )
  })

  it('preserves the embedded response without polling', async () => {
    const poll = vi.fn()
    expect(await resolveWhatsAppOperation(async () => sent, poll)).toEqual(sent)
    expect(poll).not.toHaveBeenCalled()
  })

  it('polls the accepted operation and sends the command once', async () => {
    vi.useFakeTimers()
    const start = vi.fn().mockResolvedValue(pending)
    const poll = vi.fn().mockResolvedValueOnce(pending).mockResolvedValueOnce(sent)
    const result = resolveWhatsAppOperation(start, poll)
    await vi.runAllTimersAsync()
    expect(await result).toEqual(sent)
    expect(start).toHaveBeenCalledTimes(1)
    expect(poll.mock.calls).toEqual([[81], [81]])
  })

  it('does not resubmit a send after a review or a polling error', async () => {
    vi.useFakeTimers()
    const start = vi.fn().mockResolvedValue(pending)
    const poll = vi.fn().mockRejectedValue(new Error('Resultado incierto'))
    const result = resolveWhatsAppOperation(start, poll)
    const rejected = expect(result).rejects.toThrow('Resultado incierto')
    await vi.runAllTimersAsync()
    await rejected
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('leaves a pending operation intact when the waiting budget expires', async () => {
    vi.useFakeTimers()
    const start = vi.fn().mockResolvedValue(pending)
    const result = resolveWhatsAppOperation(start, vi.fn().mockResolvedValue(pending), 1000)
    const rejected = expect(result).rejects.toThrow('envío 81 sigue pendiente')
    await vi.runAllTimersAsync()
    await rejected
    expect(start).toHaveBeenCalledTimes(1)
  })
})
