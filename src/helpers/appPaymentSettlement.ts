import { useDialog } from '@/composables/useDialog'

export interface SettlementAmountRequestOptions {
  description?: string
  grossAmount?: number
  bankName?: string
}

export const isWompiPayment = (payment: { appName?: string }) =>
  payment.appName?.trim().toLowerCase() === 'wompi'

export const wompiSettlementOptions = (payment: { appName?: string; amount: number; bankName?: string | null }): SettlementAmountRequestOptions =>
  isWompiPayment(payment) ? { grossAmount: payment.amount, bankName: payment.bankName ?? undefined } : {}

export function parseSettlementAmount(input: string): number | null {
  if (!input.trim()) return null
  const normalized = input.replace(/[.$\s]/g, '').replace(',', '.')
  if (!normalized) return null
  const parsed = Number(normalized)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

export async function requestActualSettlementAmount(
  expectedAmount: number,
  formatCurrency: (value: number) => string,
  options: SettlementAmountRequestOptions = {},
): Promise<number | null> {
  const { promptDialog } = useDialog()
  const isWompi = options.grossAmount != null
  const expectedMessage = isWompi
    ? `Importe original de Wompi: ${formatCurrency(options.grossAmount!)}. Ingresa lo que realmente llegó${options.bankName ? ` a ${options.bankName}` : ' al banco'}. La diferencia se registrará como gasto de Comisión Wompi ligado a esa cuenta al liquidar.`
    : `Neto esperado: ${formatCurrency(expectedAmount)}. Ingresa el valor real consignado.`
  const input = await promptDialog({
    title: 'Registrar liquidación',
    message: options.description
      ? `${options.description}\n${expectedMessage}`
      : expectedMessage,
    inputLabel: 'Valor real consignado',
    defaultValue: isWompi ? '' : String(Math.round(expectedAmount)),
    confirmLabel: 'Liquidar',
    tone: 'default',
    validate: value => {
      const amount = parseSettlementAmount(value)
      if (amount == null || amount <= 0) return 'Ingresa un valor válido mayor que cero.'
      if (isWompi && (!Number.isInteger(amount) || amount > options.grossAmount!))
        return 'Ingresa pesos enteros sin superar el importe original de Wompi.'
      return null
    },
  })

  return input == null ? null : parseSettlementAmount(input)
}
