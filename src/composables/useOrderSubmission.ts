// src/composables/useOrderSubmission.ts
import { useOrderEditorContext } from '@/composables/useOrderEditor'
import { useAuthStore } from '@/store/auth'
import { useOrderEditorStore as useOrdersDraftsStore } from '@/composables/useOrderEditor'
import { useInvoiceTracking } from '@/composables/useInvoiceTracking'
import type { DraftOrder, CreateOrderDto, CreateOrderDetailDto, CreateBankPaymentDto, CreateAppPaymentDto } from '@/types/order'

export function useOrderSubmission() {
    const editor = useOrderEditorContext()
    const authStore = useAuthStore()
    const ordersStore = useOrdersDraftsStore()

    /**
     * Transform DraftOrder to CreateOrderDto for backend submission
     */
    const transformDraftToCreateDto = (draft: DraftOrder, { allowUnassignedWhatsAppBranch = false } = {}): CreateOrderDto => {
        // Get user and branch info
        const takenById = authStore.user?.id
        const branchId = draft.whatsappConversationId ? draft.branchId ?? 0 : draft.branchId || authStore.branchId

        if (!takenById || branchId == null || (!branchId && !(allowUnassignedWhatsAppBranch && draft.whatsappConversationId))) {
            throw new Error('Usuario o sucursal no disponible')
        }

        // Transform order items to orderDetails
        const orderDetails: CreateOrderDetailDto[] = draft.orderItems.map(item => ({
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            discount:
                (item.discount || 0) +
                (item.dailyPromotionDiscount || 0) +
                (item.loyaltyDiscount || 0) +
                (item.discountCodeDiscount || 0) +
                (item.freeDeliveryDiscount || 0),
            notes: item.notes || undefined,
            ...(draft.whatsappConversationId && item.whatsAppProductChoice
                ? { whatsAppProductChoice: item.whatsAppProductChoice } : {}),
            ...(draft.whatsappConversationId && item.whatsAppSuggestionMessageId
                ? { whatsAppSuggestionMessageId: item.whatsAppSuggestionMessageId } : {}),
        }))

        // Transform bank payments
        const bankPayments: CreateBankPaymentDto[] | undefined =
            draft.bankPayments.length > 0
                ? draft.bankPayments.map(bp => ({
                    bankId: bp.bankId,
                    amount: bp.amount
                }))
                : undefined

        // Transform app payment (max 1)
        const appPayments: CreateAppPaymentDto[] | undefined =
            draft.appPayment
                ? [{
                    appId: draft.appPayment.appId,
                    amount: draft.appPayment.amount
                }]
                : undefined

        // Build the DTO
        const dto: CreateOrderDto = {
            ...(draft.requestElectronicInvoice && draft.billingRecipient ? { electronicInvoice: draft.billingRecipient } : {}),
            branchId,
            posCreationKey: draft.posCreationKey ?? undefined,
            whatsappConversationId: draft.whatsappConversationId ?? undefined,
            ...(draft.whatsappConversationId && draft.whatsAppAssistanceSourceBranchId
                ? { whatsAppAssistanceSourceBranchId: draft.whatsAppAssistanceSourceBranchId } : {}),
            takenById,
            type: draft.type,
            status: 'taken',
            notes: draft.notes || undefined,
            guestName: draft.guestName || undefined,
            freeDeliveryRequested:
                draft.freeDeliveryRequested === true &&
                (draft.type === 'delivery' || (draft.type === 'reservation' && draft.addressId != null)),
            appliedBenefitType: draft.appliedBenefitType ?? 'None',
            appliedBenefitSourceId: draft.appliedBenefitSourceId ?? undefined,
            appliedBenefitCode: draft.appliedBenefitCode ?? undefined,
            appliedBenefitLabel: draft.appliedBenefitLabel ?? undefined,
            appliedBenefitRewardType: draft.appliedBenefitRewardType ?? undefined,
            appliedBenefitAmount: draft.appliedBenefitAmount ?? undefined,
            appliedBenefitSnapshot: draft.appliedBenefitSnapshot ?? undefined,
            manualBenefitReason: draft.manualBenefitReason ?? undefined,
            manualBenefitGiftProductId: draft.manualBenefitGiftProductId ?? undefined,
            orderDetails,
            bankPayments,
            appPayments,
            paidInStoreCash: draft.paidInStoreCash === true,
        }
        if (
            draft.paidInStoreCash === true &&
            typeof draft.paidInStoreCashAmount === 'number' &&
            Number.isFinite(draft.paidInStoreCashAmount)
        ) {
            dto.paidInStoreCashAmount = draft.paidInStoreCashAmount
        }

        // Add optional fields based on order type
        if (draft.customerId) {
            dto.customerId = draft.customerId
        }

        if (
            draft.addressId &&
            (draft.type === 'delivery' || draft.type === 'reservation')
        ) {
            dto.addressId = draft.addressId
        }

        if (
            draft.type === 'delivery' ||
            (draft.type === 'reservation' && draft.addressId)
        ) {
            dto.deliveryFee = draft.deliveryFee ?? 0
        }

        // reservedFor y prepareAt para todos los tipos (pedidos programados)
        if (draft.reservedFor) {
            dto.reservedFor = draft.reservedFor
            dto.type = 'reservation' // Si hay fecha de entrega, es reserva
        }
        if (draft.prepareAt) {
            dto.prepareAt = draft.prepareAt
        }

        const bankSumGuard = (draft.bankPayments ?? []).reduce((s, p) => s + Number(p.amount ?? 0), 0)
        const appSumGuard = draft.appPayment ? Number(draft.appPayment.amount ?? 0) : 0
        const remGuard = Math.max(0, draft.total - bankSumGuard - appSumGuard)
        if (remGuard < 1 && dto.paidInStoreCash) {
            dto.paidInStoreCash = false
            dto.paidInStoreCashAmount = undefined
        } else if (
            remGuard >= 1 &&
            dto.paidInStoreCash === true &&
            typeof dto.paidInStoreCashAmount === 'number' &&
            Number.isFinite(dto.paidInStoreCashAmount) &&
            dto.paidInStoreCashAmount > remGuard
        ) {
            dto.paidInStoreCashAmount = remGuard
        }

        return dto
    }

    /**
     * Submit the current draft order
     */
    const submitOrder = async (draft: DraftOrder) => {
        if (editor) return editor.submit(draft)
        // Persist before network I/O so timeouts/reloads reuse the SAME UUID.
        const key = ordersStore.ensurePosCreationKey(draft.tabId)
        const dto = { ...transformDraftToCreateDto(draft), posCreationKey: key }
        const ownerId = authStore.user?.id
        const createdOrder = await ordersStore.create(dto)
        if (dto.electronicInvoice && ownerId === authStore.user?.id) useInvoiceTracking().track(createdOrder.id)

        return createdOrder
    }

    return {
        transformDraftToCreateDto,
        submitOrder
    }
}
