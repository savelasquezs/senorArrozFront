// src/types/order.ts

// Importar tipos existentes para evitar duplicación
import type { PagedResult } from './common'
import type { BankPayment, AppPayment } from './bank'
import type { ReservationDeposit } from './reservationDeposit'

import type { Product, ProductCategory } from './product'

// ===== TIPOS BÁSICOS =====
export type OrderType = 'onsite' | 'delivery' | 'reservation'
export type OrderStatus = 'awaiting_payment' | 'taken' | 'in_preparation' | 'ready' | 'on_the_way' | 'delivered' | 'cancelled'
export type AppliedBenefitType = 'DailyPromotion' | 'Loyalty' | 'DiscountCode' | 'Manual' | 'None'

export interface OrderItem {
    whatsAppProductChoice?: WhatsAppProductChoice
    whatsAppSuggestionMessageId?: number
    tempId: string
    productId: number
    productName: string
    productPrice: number
    quantity: number
    unitPrice: number
    /** Descuento manual (UI porcentaje). */
    discount: number
    /** Descuento automatico de promo del dia. */
    dailyPromotionDiscount?: number
    /** Porcentaje usado para recalcular la promo al cambiar cantidad/precio. */
    dailyPromotionDiscountPercentage?: number | null
    /** Linea agregada automaticamente por promo del dia. */
    isDailyPromotionGift?: boolean
    /** Descuento automatico de fidelizacion. */
    loyaltyDiscount?: number
    /** Porcentaje usado para recalcular fidelizacion al cambiar cantidad/precio. */
    loyaltyDiscountPercentage?: number | null
    /** Linea agregada automaticamente por fidelizacion. */
    isLoyaltyGift?: boolean
    /** Descuento automatico de codigo promocional. */
    discountCodeDiscount?: number
    /** Porcentaje usado para recalcular codigo promocional al cambiar cantidad/precio. */
    discountCodeDiscountPercentage?: number | null
    /** Linea agregada automaticamente por codigo promocional. */
    isDiscountCodeGift?: boolean
    /** Linea agregada por un regalo discrecional de administrador. */
    isManualBenefitGift?: boolean
    /** Descuento automático por “domicilio gratis” (reparto en líneas). */
    freeDeliveryDiscount: number
    subtotal: number
    notes: string
}

// ===== TIPOS DE PEDIDOS ACTIVOS (Sistema Existente) =====
export interface ActiveOrder {
    id: string
    branchId: number
    takenById: number
    customerId?: number
    addressId?: number
    /** Texto de premio fidelidad si aplica (p. ej. pedido persistido reabierto). */
    loyaltyRuleName?: string
    appliedBenefitLabel?: string | null
    appliedBenefitType?: AppliedBenefitType | null
    type: OrderType
    deliveryFee?: number
    reservedFor?: Date
    prepareAt?: Date
    notes?: string
    orderDetails: OrderDetail[]
    bankPayments: OrderBankPayment[]
    appPayments: OrderAppPayment[]
    subtotal: number
    discountTotal: number
    total: number
    createdAt: string
    isDirty: boolean
}

export interface OrderDetail {
    id: string
    productId: number
    productName: string
    quantity: number
    unitPrice: number
    discount: number
    notes?: string
    subtotal: number
}

export interface OrderBankPayment {
    tempId: string  // Local identifier
    bankId: number
    bankName: string
    amount: number
    manuallyEdited?: boolean  // Indica si fue editado manualmente por el usuario
}

export interface OrderAppPayment {
    tempId: string  // Local identifier
    appId: number
    appName: string
    bankId: number
    bankName: string
    amount: number
    manuallyEdited?: boolean  // Indica si fue editado manualmente por el usuario
}

// ===== TIPOS DE PEDIDOS EN BORRADOR (Sistema Nuevo) =====
export interface DraftOrder {
    billingRecipient?: import('./electronicInvoicing').BillingRecipient | null
    billingOwnerUserId?: number
    requestElectronicInvoice?: boolean
    tabId: string
    /** UUID estable por intento de creación, persistido para reintentos tras errores de red. */
    posCreationKey?: string
    tabName: string
    workspaceBranchId?: number | null
    branchId?: number | null
    source?: 'WhatsApp' | null
    whatsappConversationId?: number | null
    whatsAppAssistanceSourceBranchId?: number | null
    whatsAppAssistanceTariffBranchId?: number | null
    type: OrderType
    customerId: number | null
    customerName: string | null
    customerPhone: string | null
    guestName: string | null
    addressId: number | null
    addressDescription: string | null
    addressAdditionalInfo?: string | null
    deliveryFee: number
    /** Si está activo, reparte descuento equivalente al domicilio (hasta tope de sucursal) en las líneas. */
    freeDeliveryRequested: boolean
    reservedFor: Date | null
    prepareAt: Date | null
    isLater: boolean
    notes: string
    orderItems: OrderItem[]
    bankPayments: OrderBankPayment[]
    appPayment: OrderAppPayment | null
    subtotal: number
    total: number
    discountTotal: number
    createdAt: Date
    updatedAt: Date
    /** Efectivo cobrado en tienda antes de enviar el pedido. */
    paidInStoreCash?: boolean
    /** Monto COP en tienda (borrador avanzado; opcional). */
    paidInStoreCashAmount?: number | null
    appliedDailyPromotionId?: number | null
    appliedDailyPromotionType?: string | null
    appliedDailyPromotionGiftProductId?: number | null
    appliedDailyPromotionGiftProductName?: string | null
    appliedDailyPromotionDiscountPercentage?: number | null
    appliedDailyPromotionDiscountScope?: string | null
    ignoredDailyPromotionId?: number | null
    selectedBenefitType?: AppliedBenefitType | null
    appliedBenefitType?: AppliedBenefitType | null
    appliedBenefitSourceId?: number | null
    appliedBenefitCode?: string | null
    appliedBenefitLabel?: string | null
    appliedBenefitRewardType?: string | null
    appliedBenefitAmount?: number | null
    appliedBenefitSnapshot?: string | null
    manualBenefitReason?: string | null
    manualBenefitGiftProductId?: number | null
    manualBenefitGrantedByUserId?: number | null
    manualBenefitGrantedByUserName?: string | null
    manualBenefitGrantedAt?: string | null
    appliedLoyaltyStepId?: number | null
    appliedLoyaltyStepIndex?: number | null
    appliedLoyaltyRewardType?: string | null
    appliedLoyaltyGiftProductId?: number | null
    appliedLoyaltyGiftProductName?: string | null
    appliedLoyaltyDiscountPercentage?: number | null
    ignoredLoyaltyStepId?: number | null
    discountCodeInput?: string | null
    activeDiscountCode?: import('./discountCode').DiscountCode | null
    discountCodeError?: string | null
    appliedDiscountCodeId?: number | null
    appliedDiscountCodeCode?: string | null
    appliedDiscountCodeType?: string | null
    appliedDiscountCodeGiftProductId?: number | null
    appliedDiscountCodeGiftProductName?: string | null
    appliedDiscountCodeDiscountPercentage?: number | null
}

// ===== TIPOS DE PEDIDOS COMPLETADOS =====
export interface Order {
    allowedStatusTransitions?: OrderStatus[]
    statusTimes?: Record<string, string>
    typeDisplayName?: string
    originBranchId?: number | null
    managementVersion?: number
    id: number
    branchId: number
    branchName: string
    takenById: number
    takenByName: string
    customerId?: number
    customerName?: string
    customerPhone?: string
    customerWhatsAppUsername?: string | null
    guestName?: string
    addressId?: number
    addressDescription?: string
    addressAdditionalInfo?: string | null
    loyaltyRuleName?: string
    loyaltyCycleStepId?: number | null
    loyaltyRewardSnapshot?: string | null
    appliedBenefitType?: AppliedBenefitType | null
    appliedBenefitSourceId?: number | null
    appliedBenefitCode?: string | null
    appliedBenefitLabel?: string | null
    appliedBenefitRewardType?: string | null
    appliedBenefitAmount?: number | null
    appliedBenefitSnapshot?: string | null
    type: OrderType
    status: OrderStatus
    wasAutomaticallyDelivered?: boolean
    deliveryFee?: number
    reservedFor?: Date
    prepareAt?: Date
    notes?: string
    orderDetails: OrderDetail[]
    bankPayments: BankPayment[]
    appPayments: AppPayment[]
    subtotal: number
    discountTotal: number
    total: number
    createdAt: string
    updatedAt: string
}

// ===== TIPOS PARA TABS =====
export interface OrderTab {
    tabId: string
    tabName: string
    itemCount: number
    total: number
    type: OrderType
    /** Nombre de quien recibe (incl. sync con cliente registrado); etiqueta de pestaña prioritaria. */
    guestName?: string
    isActive: boolean
}

// ===== TIPOS DE ESTADO DEL STORE =====
export interface OrdersState {
    // Sistema existente
    list: PagedResult<Order> | null
    current: Order | null
    activeOrders: Map<string, ActiveOrder>
    activeOrderId: string | null
    products: Product[]
    categories: ProductCategory[]

    // Sistema nuevo de múltiples tabs
    draftOrders: Map<string, DraftOrder>
    currentTabId: string | null
    maxTabs: number
    nextTabNumber: number

    // Estados de carga
    loading: boolean
    error: string | null
    submitting: boolean
}

// Re-exportar tipos de otros archivos
export type { Product, ProductCategory } from './product'
export type { Customer, CustomerAddress } from './customer'
export type { BankPayment, AppPayment } from './bank'
export type { User } from './user'

// ===== TIPOS PARA PERSISTENCIA =====
export interface StoredOrdersState {
    draftOrders: DraftOrder[]
    currentTabId: string | null
    nextTabNumber: number
    lastSaved: string
}

// ===== TIPOS PARA VALIDACIÓN =====
export interface ValidationResult {
    isValid: boolean
    errors: string[]
}

// ===== TIPOS PARA FILTROS =====
export interface OrderFilters {
    branchId?: number
    customerId?: number
    type?: OrderType
    status?: OrderStatus
    fromDate?: string
    toDate?: string
    forKitchen?: boolean
    page: number
    pageSize: number
    sortBy?: string
    sortOrder?: 'asc' | 'desc'
}

// ===== TIPOS PARA VISTA DE LISTA =====
/** Resumen de pedidos asignados por sucursal (historial domiciliario) */
export interface DeliverymanHistoryBranchSummary {
    branchId: number
    branchName: string
    orderCount: number
}

/** Barrios con al menos un pedido en el historial del domiciliario (mismo rango/fecha/sucursal) */
export interface DeliverymanHistoryNeighborhood {
    id: number
    name: string
}

export type ReservationVerificationStatus =
    | 'reconfirm' | 'awaitingReply' | 'reviewSend' | 'changesRequested' | 'verifiedWhatsApp' | 'verifiedPhone'

export interface OrderListItem {
    reservationVerification?: { status: ReservationVerificationStatus; respondedAt: string | null; revision: number } | null
    allowedStatusTransitions?: OrderStatus[]
    whatsAppAssistanceSourceBranchId?: number | null
    whatsAppAssistanceSurcharge?: number
    /** Complete lines supplied only by kitchen list, legacy backend omits field. */
    kitchenDetails?: OrderDetailItem[] | null
    originBranchId?: number | null
    managementVersion?: number
    id: number
    branchId: number
    branchName: string
    takenById: number
    takenByName: string
    customerId: number | null
    customerName: string | null
    customerPhone: string | null
    customerWhatsAppUsername?: string | null
    hasWhatsAppConversation?: boolean
    addressId: number | null
    addressDescription: string | null
    /** Referencia / apto / info adicional de la dirección (API: addressAdditionalInfo) */
    addressAdditionalInfo?: string | null
    neighborhoodId: number | null
    neighborhoodName: string | null
    latitude?: number | null
    longitude?: number | null
    deliveryManId: number | null
    /** Ruta de domicilio (backend); null si no aplica o legado. */
    deliveryRouteId?: number | null
    /** Avisos al consolidar la ruta (saltos de línea), desde delivery_route.planning_warnings. */
    deliveryRoutePlanningWarnings?: string | null
    deliveryRouteStartedAtUtc?: string | null
    deliveryRouteCompletedAtUtc?: string | null
    deliveryRouteMetaDurationSeconds?: number | null
    deliveryRouteActualDurationSeconds?: number | null
    wasAutomaticallyDelivered?: boolean
    deliveryManName: string | null
    guestName: string | null
    deliveryAppConnectionId?: number | null
    externalOrderId?: string | null
    orderSource?: string | null
    externalFulfillmentProvider?: string | null
    externalStoreName?: string | null
    externalCustomerPhone?: string | null
    externalDeliveryAddress?: string | null
    externalTotalDiscounts?: number | null
    externalDiscountByRappi?: number | null
    externalDiscountByPartner?: number | null
    externalCharges?: number | null
    type: OrderType
    typeDisplayName: string
    deliveryFee: number | null
    /** Flag de promo "domicilio gratis" para recalcular descuentos en líneas. */
    freeDeliveryRequested?: boolean
    reservedFor: string | null
    prepareAt: string | null
    inventoryIssue?: string | null
    status: OrderStatus
    statusDisplayName: string
    statusTimes: Record<string, string>
    subtotal: number
    total: number
    discountTotal: number
    loyaltyRuleName?: string | null
    notes: string | null
    cancelledReason: string | null
    createdAt: string
    updatedAt: string
    // ✅ NUEVO: Campos de pagos para la tabla
    bankPayments: OrderBankPaymentDetail[]
    appPayments: OrderAppPaymentDetail[]
    totalDeposited: number
    /** Abonos de anticipo (reservas); viene en búsqueda/listado enriquecido. */
    reservationDeposits?: ReservationDeposit[]
    /** Efectivo ya cobrado en sucursal; el domiciliario no cobra en entrega. */
    paidInStoreCash?: boolean
    paidInStoreCashAt?: string | null
    paidInStoreCashAmount?: number | null
    /** Resumen de líneas desde el API (search/list con detalles cargados). */
    appliedBenefitType?: AppliedBenefitType | null
    appliedBenefitSourceId?: number | null
    appliedBenefitCode?: string | null
    appliedBenefitLabel?: string | null
    appliedBenefitRewardType?: string | null
    appliedBenefitAmount?: number | null
    appliedBenefitSnapshot?: string | null
    manualBenefitReason?: string | null
    manualBenefitGiftProductId?: number | null
    manualBenefitGrantedByUserId?: number | null
    manualBenefitGrantedByUserName?: string | null
    manualBenefitGrantedAt?: string | null
    summaryLines?: OrderLineSummary[]
}

export interface OrderLineSummary {
    productName: string
    quantity: number
}

// ===== TIPOS PARA VISTA DE DETALLE =====
export interface OrderDetailView extends OrderListItem {
    orderDetails: OrderDetailItem[]
    bankPayments: OrderBankPaymentDetail[]
    appPayments: OrderAppPaymentDetail[]
}

/** Lightweight kitchen summary; only fields needed by the hourly/category aggregators. */
export interface KitchenSummaryOrder {
    id: number
    status: OrderStatus
    prepareAt: string | null
    createdAt: string
    kitchenDetails: OrderDetailItem[]
}

export interface OrderDetailItem {
    id: number
    orderId: number
    productId: number
    /** Categoría del producto (API: primera línea para agrupar en cocina). */
    productCategoryId?: number | null
    productCategoryName?: string | null
    productName: string
    productDescription: string | null
    quantity: number
    unitPrice: number
    discount: number
    subtotal: number
    notes: string | null
    createdAt: string
    updatedAt: string
}

export type OrderProductAddition = Pick<OrderDetailItem, 'productId' | 'productName' | 'productDescription' | 'quantity' | 'unitPrice' | 'discount' | 'notes'> & { id: 0 }

export interface OrderBankPaymentDetail {
    id: number
    orderId: number
    bankId: number
    sourceReservationDepositId?: number | null
    isAppSettlement?: boolean
    bankName: string
    branchId: number
    branchName: string
    amount: number
    createdAt?: string
    verifiedAt: string | null
    isVerified: boolean
}

export interface OrderAppPaymentDetail {
    sourceReservationDepositId?: number | null
    id: number
    orderId: number
    appId: number
    appName: string
    bankId: number | null
    bankName: string | null
    branchId: number
    branchName: string
    amount: number
    estimatedCommissionRate?: number
    estimatedCommissionAmount?: number
    expectedNetAmount?: number
    actualSettledAmount?: number
    settlementVariance?: number
    isReversed?: boolean
    reversedAt?: string
    reversalReason?: string
    isSettled: boolean
    settledAt: string | null
    /** Alias del API (`IsSetted` → camelCase). Opcional si ya se normalizó a `isSettled`. */
    isSetted?: boolean
}

// ===== TIPOS PARA CREACIÓN/ACTUALIZACIÓN =====
export interface CreateOrderDto {
    electronicInvoice?: import('./electronicInvoicing').BillingRecipient
    branchId: number
    posCreationKey?: string
    whatsappConversationId?: number
    whatsAppAssistanceSourceBranchId?: number | null
    takenById: number
    customerId?: number
    addressId?: number
    type: OrderType
    status: OrderStatus
    deliveryFee?: number
    reservedFor?: Date
    prepareAt?: Date
    notes?: string
    guestName?: string
    freeDeliveryRequested?: boolean
    orderDetails: CreateOrderDetailDto[]
    bankPayments?: CreateBankPaymentDto[]
    appPayments?: CreateAppPaymentDto[]
    paidInStoreCash?: boolean
    paidInStoreCashAmount?: number | null
    appliedBenefitType?: AppliedBenefitType | null
    appliedBenefitSourceId?: number | null
    appliedBenefitCode?: string | null
    appliedBenefitLabel?: string | null
    appliedBenefitRewardType?: string | null
    appliedBenefitAmount?: number | null
    appliedBenefitSnapshot?: string | null
    manualBenefitReason?: string | null
    manualBenefitGiftProductId?: number | null
}

export interface CreateOrderDetailDto {
    whatsAppProductChoice?: WhatsAppProductChoice | null
    whatsAppSuggestionMessageId?: number | null
    productId: number
    quantity: number
    unitPrice: number
    discount?: number
    notes?: string
}

export interface WhatsAppProductChoice {
    key: string
    name: string
}

export interface CreateBankPaymentDto {
    bankId: number
    amount: number
}

export interface CreateAppPaymentDto {
    appId: number
    amount: number
}

export interface UpdateOrderDto {
    customerId?: number
    addressId?: number
    type?: OrderType
    deliveryFee?: number
    reservedFor?: Date
    prepareAt?: Date
    notes?: string
    status?: OrderStatus
    guestName?: string
    subtotal?: number
    total?: number
    discountTotal?: number
    orderDetails?: UpdateOrderDetailDto[]
    freeDeliveryRequested?: boolean
    appliedBenefitType?: AppliedBenefitType | null
    appliedBenefitSourceId?: number | null
    appliedBenefitCode?: string | null
    appliedBenefitLabel?: string | null
    appliedBenefitRewardType?: string | null
    appliedBenefitAmount?: number | null
    appliedBenefitSnapshot?: string | null
    manualBenefitReason?: string | null
    manualBenefitGiftProductId?: number | null
    deleteReservationAssociatedPayments?: boolean
}

export interface UpdateOrderDetailDto {
    id?: number
    productId: number
    quantity: number
    unitPrice: number
    discount: number
    notes?: string
}

// ===== TIPOS PARA FORMULARIOS =====
export interface OrderFormData {
    customerId?: number
    addressId?: number
    type: OrderType
    deliveryFee?: number
    reservedFor?: Date
    prepareAt?: Date
    notes?: string
}

// ===== TIPOS PARA ESTADÍSTICAS =====
export interface OrderStats {
    totalOrders: number
    totalRevenue: number
    averageOrderValue: number
    ordersByType: Record<OrderType, number>
    ordersByStatus: Record<OrderStatus, number>
    revenueByType: Record<OrderType, number>
}

// ===== TIPOS PARA REPORTES =====
export interface OrderReport {
    period: string
    totalOrders: number
    totalRevenue: number
    averageOrderValue: number
    topProducts: Array<{
        productId: number
        productName: string
        quantity: number
        revenue: number
    }>
    ordersByHour: Array<{
        hour: number
        count: number
        revenue: number
    }>
}

// ===== TIPOS PARA DASHBOARD =====
export interface OrderDashboard {
    todayOrders: number
    todayRevenue: number
    pendingOrders: number
    recentOrders: Order[]
    topCustomers: Array<{
        customerId: number
        customerName: string
        orderCount: number
        totalSpent: number
    }>
    ordersByStatus: Record<OrderStatus, number>
}
