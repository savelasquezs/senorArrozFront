import { beforeEach, describe, expect, it } from 'vitest'
import { __resetDialogsForTests, useDialog } from '@/composables/useDialog'
import {
  parseSettlementAmount,
  requestActualSettlementAmount,
  wompiSettlementOptions,
} from '@/helpers/appPaymentSettlement'

describe('appPaymentSettlement', () => {
  beforeEach(() => __resetDialogsForTests())

  it.each([
    ['$ 1.234,50', 1234.5],
    ['1 234', 1234],
    ['0', 0],
  ])('parses supported currency format %s', (input, expected) => {
    expect(parseSettlementAmount(input)).toBe(expected)
  })

  it.each(['', 'texto', '-1', 'Infinity'])(
    'rejects invalid settlement amount %s',
    input => expect(parseSettlementAmount(input)).toBeNull(),
  )

  it('opens the async prompt with context and returns the parsed amount', async () => {
    const dialog = useDialog()
    const result = requestActualSettlementAmount(1234.4, value => `$${value}`, {
      description: 'Vas a liquidar 2 pagos.',
    })

    expect(dialog.activeDialog.value?.type).toBe('prompt')
    expect(dialog.activeDialog.value?.options.message).toContain('Vas a liquidar 2 pagos.')
    expect(dialog.activeDialog.value?.options.defaultValue).toBe('1234')
    dialog.resolveDialog('$ 1.234,50')

    await expect(result).resolves.toBe(1234.5)
  })

  it('returns null when the prompt is cancelled', async () => {
    const dialog = useDialog()
    const result = requestActualSettlementAmount(500, String)
    dialog.cancelDialog()

    await expect(result).resolves.toBeNull()
  })

  it('requests the actual Wompi deposit without pre-filling the estimated net', async () => {
    const dialog = useDialog()
    const result = requestActualSettlementAmount(57340, value => `$${value}`,
      wompiSettlementOptions({ appName: 'Wompi', amount: 61000, bankName: 'Bancolombia' }))
    const options = dialog.activeDialog.value!.options
    expect(options.defaultValue).toBe('')
    expect(options.message).toContain('$61000')
    expect(options.message).toContain('Bancolombia')
    expect(options.message).toContain('gasto de Comisión Wompi')
    expect(options.validate?.('62.000')).toContain('sin superar')
    expect(options.validate?.('57.000,50')).toContain('pesos enteros')
    expect(options.validate?.('0')).toContain('mayor que cero')
    expect(options.validate?.('57.000')).toBeNull()
    dialog.resolveDialog('57.000')
    await expect(result).resolves.toBe(57000)
  })

  it('keeps other app settlements on their existing flow', () => {
    expect(wompiSettlementOptions({ appName: 'Rappi', amount: 61000 })).toEqual({})
  })
})
