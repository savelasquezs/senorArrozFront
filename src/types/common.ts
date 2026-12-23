import type { UserRole } from "./user";

export interface BranchBusinessHour {
    id?: number | null
    branchId: number
    dayOfWeek: number | string
    openTime: string | null
    closeTime: string | null
    isClosed: boolean
    displayOrder: number
}

export interface SelectOption {
  value: string | number;
  label: string;
  disabled?: boolean;
}

export interface TableColumn {
  key: string;
  label: string;
  sortable?: boolean;
  width?: string;
  align?: 'left' | 'center' | 'right';
}

// Order related types (matching your backend enums)
export const OrderStatus = {
  AWAITING_PAYMENT: 'awaiting_payment',
  TAKEN: 'taken',
  IN_PREPARATION: 'in_preparation',
  READY: 'ready',
  ON_THE_WAY: 'on_the_way',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled'
} as const

export type OrderStatusType = typeof OrderStatus[keyof typeof OrderStatus]

export const OrderType = {
  ONSITE: 'onsite',
  DELIVERY: 'delivery',
  RESERVATION: 'reservation'
} as const

export type OrderTypeType = typeof OrderType[keyof typeof OrderType]

// API envelope used by backend
export interface ApiResponse<T> {
  isSuccess: boolean;
  message: string;
  data: T;
  errors: string[];
}

export interface PagedResult<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

// Branch domain


export interface BranchUserSummary {
  id: number
  name: string
  email: string
  role: UserRole
  phone: string
  branchId: number
  active: boolean
  webAccessEnabled: boolean
  deliveryAppEnabled?: boolean
  lastLogin?: string
  payrollExpenseId?: number | null
  payrollExpenseName?: string | null
}

// Datos para crear/actualizar usuarios desde el resumen
export interface CreateBranchUserRequest {
  branchId: number
  name: string
  email: string
  role: UserRole
  password: string
  phone?: string
}

export interface UpdateBranchUserRequest {
  name?: string
  email?: string
  role?: UserRole
  phone?: string
}

export interface NeighborhoodSummary {
  id: number;
  branchId: number;
  name: string;
  deliveryFee: number;
  createdAt: string;
  updatedAt: string;
  totalCustomers: number;
  totalAddresses: number;
}

/** Configuración térmica / agente (api/Branches/{id} → printSettings). */
export type KitchenAutoPrintTrigger = 'whenMarkedReady' | 'whenOrderCreated';

export interface BranchPrintSettings {
  branchId: number;
  kitchenHeaderLine1?: string | null;
  kitchenHeaderLine2?: string | null;
  showKitchenOrderNumber: boolean;
  showKitchenTime: boolean;
  showKitchenNotes: boolean;
  deliveryShowLineSubtotals: boolean;
  deliveryShowPayments: boolean;
  deliveryShowLoyaltyFooter: boolean;
  cashierMirrorDeliveryLayout: boolean;
  footerMessageKitchen?: string | null;
  footerMessageDelivery?: string | null;
  footerMessageCashier?: string | null;
  /** Espejo de cocina en API; útil si faltan los campos por cola. */
  paperWidthMm: number;
  paperWidthMmKitchen?: number;
  paperWidthMmDelivery?: number;
  paperWidthMmCashier?: number;
  enableKitchenJobs: boolean;
  enableDeliveryJobs: boolean;
  enableCashierJobs: boolean;
  kitchenAutoPrintTrigger: KitchenAutoPrintTrigger;
  printerQueueKitchen?: string | null;
  printerQueueDelivery?: string | null;
  printerQueueCashier?: string | null;
  /** Ruta relativa servida bajo la raíz del host API (no /api), p. ej. /uploads/branch-print/1/logo.png */
  receiptLogoPath?: string | null;
  agentTokenConfigured: boolean;
  agentTokenUpdatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateBranchPrintSettingsPayload {
  kitchenHeaderLine1: string;
  kitchenHeaderLine2: string;
  showKitchenOrderNumber: boolean;
  showKitchenTime: boolean;
  showKitchenNotes: boolean;
  deliveryShowLineSubtotals: boolean;
  deliveryShowPayments: boolean;
  deliveryShowLoyaltyFooter: boolean;
  cashierMirrorDeliveryLayout: boolean;
  footerMessageKitchen: string;
  footerMessageDelivery: string;
  footerMessageCashier: string;
  paperWidthMmKitchen: number;
  paperWidthMmDelivery: number;
  paperWidthMmCashier: number;
  enableKitchenJobs: boolean;
  enableDeliveryJobs: boolean;
  enableCashierJobs: boolean;
  kitchenAutoPrintTrigger: KitchenAutoPrintTrigger;
  printerQueueKitchen: string;
  printerQueueDelivery: string;
  printerQueueCashier: string;
}

export interface Branch {
    id: number;
    name: string;
    /** Nombre comercial en ticket (opcional). */
    businessName?: string | null;
    /** NIT (opcional). */
    nit?: string | null;
    address: string;
    phone1: string;
    phone2?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    /** Tope COP del descuento “domicilio gratis” en POS (por línea sumada). */
    maxFreeDeliveryDiscount?: number;
    /** Minutos mínimos en la ventana de «Copiar mensaje» (POS). */
    posCopyEtaMinMinutes?: number;
    /** Minutos adicionales al mínimo para el tope (mín + rango → p. ej. 30-45 min). */
    posCopyEtaRangeMinutes?: number;
    businessHours?: BranchBusinessHour[] | null;
    /** Hora local de Colombia para cerrar jornadas de domiciliarios. */
    deliveryTrackingAutoCloseTime?: string;
    deliveryTrackingLightIntervalSeconds?: number;
    deliveryTrackingActiveIntervalSeconds?: number;
    deliveryTrackingStayThresholdMinutes?: number;
    deliveryTrackingStayRadiusMeters?: number;
    deliveryTrackingAllowedDistanceMeters?: number;
    deliveryTrackingLocationRetentionDays?: number;
    deliveryTrackingIncidentRetentionDays?: number;
    deliveryAutoCompleteEnabled?: boolean;
    deliveryAutoCompleteArrivalRadiusMeters?: number;
    deliveryAutoCompleteDepartureRadiusMeters?: number;
    deliveryAutoCompleteMinPresenceSeconds?: number;
    createdAt: string;
  updatedAt: string;
  totalUsers: number;
  totalCustomers: number;
  totalNeighborhoods: number;
  activeUsers: number;
  activeCustomers: number;
  neighborhoods: NeighborhoodSummary[];
  users: BranchUserSummary[];
  printSettings?: BranchPrintSettings | null;
}

export interface BranchFilters {
  Name?: string;
  Address?: string;
  Phone?: string;
  Page?: number;
  PageSize?: number;
  SortBy?: string;
  SortOrder?: string;
}


export interface LocalHour {
  hours: number
  minutes: number
  seconds: number
}
