import type { ApiResponse, PagedResult } from '@/types/common'
import { BaseApi } from './baseApi'

export type DeliveryStayClassification =
  | 'branch'
  | 'order_destination'
  | 'authorized_place'
  | 'traffic_or_route'
  | 'unexpected_place'
  | 'gps_unreliable'
  | 'pending_review'

export type DeliveryIncidentReviewStatus =
  | 'pending'
  | 'justified'
  | 'not_justified'
  | 'gps_error'
  | 'technical_failure'
  | 'closed_without_action'
  | 'referred_to_disciplinary_process'

export type DeliveryInterruptionCause =
  | 'gps_disabled'
  | 'location_permission_revoked'
  | 'airplane_mode_enabled'
  | 'app_or_tracking_service_stopped'
  | 'wifi_disabled'
  | 'connectivity_interruption'
  | 'device_restarted'
  | 'not_determined'

export type DeliveryInterruptionCertainty = 'confirmed_by_device' | 'technical_evidence' | 'not_determined'

export type DeliveryTrackingIncidentType = 'stay' | 'route_deviation' | 'location_disabled' | 'tracking_interruption'

export interface DeliveryTrackingIncidentFilterOptions {
  deliverymen: Array<{ id: number; name: string }>
  typesByDeliveryman: Array<{ deliverymanId: number; incidentType: DeliveryTrackingIncidentType }>
}

interface DisciplinaryLink {
  disciplinaryCaseId?: string | null
  disciplinaryState?: string | null
}

export interface DeliveryTrackingIncidentListItem extends DisciplinaryLink {
  id: number
  incidentType: DeliveryTrackingIncidentType
  branchId: number
  branchName: string
  deliverymanId: number
  deliverymanName: string
  workSessionId: number
  startedAt: string
  endedAt: string
  durationSeconds: number
  interruptionCause: DeliveryInterruptionCause | null
  interruptionCertainty: DeliveryInterruptionCertainty | null
  automaticClassification: DeliveryStayClassification | null
  finalClassification: DeliveryStayClassification | null
  reviewStatus: DeliveryIncidentReviewStatus
  orderId: number | null
  orderAddress: string | null
  distanceToOrderMeters: number | null
  averageAccuracyMeters: number
  gpsEnabled: boolean | null
  internetAvailable: boolean | null
  evidenceComplete: boolean
}

export interface DeliveryIncidentLocationEvidence {
  sourceLocationId: number
  isCorePoint: boolean
  latitude: number
  longitude: number
  accuracyMeters: number | null
  headingDegrees: number | null
  batteryLevelPercent: number | null
  internetAvailable: boolean | null
  gpsEnabled: boolean | null
  trackingMode: 'light' | 'active_delivery' | 'offline' | 'stopped' | null
  recordedAt: string
  syncedAt: string | null
}

export interface DeliveryIncidentDeviceEventEvidence {
  sourceDeviceEventId: number
  eventType: string
  batteryLevelPercent: number | null
  internetAvailable: boolean | null
  gpsEnabled: boolean | null
  locationPermissionGranted: boolean | null
  details: string | null
  offlineLocationCount: number | null
  offlineStartedAt: string | null
  offlineEndedAt: string | null
  recordedAt: string
  syncedAt: string
}

export interface DeliveryStayOrder {
  orderId: number
  role: 'before' | 'during' | 'after' | 'reference' | 'untimed'
  label: string
  address?: string | null
  latitude: number | null
  longitude: number | null
}

export interface DeliveryStayReview {
  startedAt: string
  endedAt: string
  centerLatitude: number | null
  centerLongitude: number | null
  radiusMeters: number
  orders: DeliveryStayOrder[]
  lunch: string
  leave: string
  assessment: string
}

export interface DeliveryTrackingIncidentDetail extends DisciplinaryLink {
  stayContext?: DeliveryStayReview | null
  id: number
  incidentType: DeliveryTrackingIncidentType
  branchId: number
  branchName: string
  deliverymanId: number
  deliverymanName: string
  workSessionId: number
  deliveryRouteId: number | null
  orderId: number | null
  automaticClassification: DeliveryStayClassification | null
  classificationReason: string | null
  interruptionCause: DeliveryInterruptionCause | null
  interruptionCertainty: DeliveryInterruptionCertainty | null
  finalClassification: DeliveryStayClassification | null
  reviewStatus: DeliveryIncidentReviewStatus
  startedAt: string
  endedAt: string | null
  isActive: boolean
  pointCount: number
  durationSeconds: number
  centerLatitude: number | null
  centerLongitude: number | null
  radiusMeters: number
  averageAccuracyMeters: number
  distanceToBranchMeters: number | null
  distanceToOrderMeters: number | null
  orderAddress: string | null
  orderLatitude: number | null
  orderLongitude: number | null
  orderStatus: string | null
  adminNotes: string | null
  deliverymanExplanation: string | null
  reviewedByUserId: number | null
  reviewedByUserName: string | null
  reviewedAt: string | null
  evidenceComplete: boolean
  evidenceThrough?: string | null
  evidenceRetracted?: boolean
  sampleAgreementPercent?: number | null
  locations: DeliveryIncidentLocationEvidence[]
  deviceEvents: DeliveryIncidentDeviceEventEvidence[]
}

export interface DeliveryTrackingIncidentFilters {
  branchId?: number
  deliverymanId?: number
  incidentType?: DeliveryTrackingIncidentType
  reviewStatus?: DeliveryIncidentReviewStatus | 'with_case'
  from?: string
  to?: string
  page?: number
  pageSize?: number
}

export interface ReviewDeliveryTrackingIncident {
  reviewStatus: DeliveryIncidentReviewStatus
  finalClassification: DeliveryStayClassification | null
  adminNotes: string | null
  deliverymanExplanation: string | null
}

export interface DeliveryPlaybackPoint {
  id: number
  deliverymanId: number
  latitude: number
  longitude: number
  recordedAt: string
  syncedAt: string | null
  accuracyMeters: number | null
  headingDegrees: number | null
  batteryLevelPercent: number | null
  internetAvailable: boolean | null
  gpsEnabled: boolean | null
  trackingMode: 'light' | 'active_delivery' | 'offline' | 'stopped' | null
  deliveryRouteId: number | null
  workSessionId: number | null
}

export interface DeliveryPlaybackEvent {
  id: number
  deliverymanId: number
  eventType: string
  recordedAt: string
  syncedAt: string
  batteryLevelPercent: number | null
  internetAvailable: boolean | null
  gpsEnabled: boolean | null
  locationPermissionGranted: boolean | null
  details: string | null
  offlineLocationCount: number | null
  offlineStartedAt: string | null
  offlineEndedAt: string | null
  workSessionId: number
}

export interface TrackingCoverage {
  percent: number
  lastPoint: string | null
  gaps: {from:string, to:string}[]
}

export interface DeliveryPlaybackDeliveryman {
  coverage?: TrackingCoverage
  routes?: { id:number, deliverySeconds:number|null, returnSeconds:number|null, durationSeconds:number|null, targetSeconds:number|null, coverage:TrackingCoverage }[]
  deliverymanId: number
  deliverymanName: string
  branchId: number
  branchName: string
  points: DeliveryPlaybackPoint[]
  events: DeliveryPlaybackEvent[]
  stays: DeliveryPlaybackStay[]
}

export type DeliveryPlaybackOrderRole = 'current_route' | 'previous_route' | 'related'

export interface DeliveryPlaybackOrder {
  orderId: number
  deliveredAt: string | null
  address: string | null
  latitude: number | null
  longitude: number | null
  roles: DeliveryPlaybackOrderRole[]
}

export interface DeliveryPlaybackStay {
  id: number
  workSessionId: number
  deliveryRouteId: number | null
  startedAt: string
  endedAt: string | null
  isActive: boolean
  durationSeconds: number
  centerLatitude: number
  centerLongitude: number
  radiusMeters: number
  averageAccuracyMeters: number
  pointCount: number
  firstLocationId: number
  lastLocationId: number
  distanceToBranchMeters: number | null
  distanceToOrderMeters: number | null
  classification: DeliveryStayClassification
  orders: DeliveryPlaybackOrder[]
}

export interface DeliveryPlaybackResponse {
  from: string
  to: string
  serverTimezone: string
  deliverymen: DeliveryPlaybackDeliveryman[]
}

export interface DeliveryPlaybackFilters {
  deliverymanIds: number[]
  from: string
  to: string
  branchId?: number
}

class DeliveryTrackingIncidentsApi extends BaseApi {
  getAll(filters: DeliveryTrackingIncidentFilters, signal?: AbortSignal): Promise<ApiResponse<PagedResult<DeliveryTrackingIncidentListItem>>> {
    return this.get('/delivery-tracking-incidents', { params: filters, signal })
  }

  getFilterOptions(filters: Pick<DeliveryTrackingIncidentFilters, 'branchId' | 'reviewStatus' | 'from' | 'to'>, signal?: AbortSignal): Promise<ApiResponse<DeliveryTrackingIncidentFilterOptions>> {
    return this.get('/delivery-tracking-incidents/filter-options', { params: filters, signal })
  }

  getById(id: number, signal?: AbortSignal): Promise<ApiResponse<DeliveryTrackingIncidentDetail>> {
    return this.get(`/delivery-tracking-incidents/${id}`, { signal })
  }

  review(id: number, payload: ReviewDeliveryTrackingIncident): Promise<ApiResponse<DeliveryTrackingIncidentDetail>> {
    return this.put(`/delivery-tracking-incidents/${id}/review`, payload)
  }

  getPlayback(filters: DeliveryPlaybackFilters, signal?: AbortSignal): Promise<ApiResponse<DeliveryPlaybackResponse>> {
    const params = new URLSearchParams()
    filters.deliverymanIds.forEach(id => params.append('deliverymanIds', String(id)))
    params.set('from', filters.from)
    params.set('to', filters.to)
    if (filters.branchId) params.set('branchId', String(filters.branchId))
    return this.get(`/delivery-tracking/playback?${params.toString()}`, { signal })
  }
}

export const deliveryTrackingIncidentsApi = new DeliveryTrackingIncidentsApi()
