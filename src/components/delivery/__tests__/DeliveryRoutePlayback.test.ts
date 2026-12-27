import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { importLibrary } from '@googlemaps/js-api-loader'
import { preloadDeliveryMap } from '@/composables/useDeliveryRoutePlayback'
import type { DeliveryPlaybackResponse } from '@/services/MainAPI/deliveryTrackingIncidentsApi'

const markerInstances = vi.hoisted(() => [] as MarkerMock[])

class MarkerMock {
  title = ''
  options: any
  setMap = vi.fn()
  setPosition = vi.fn()
  setLabel = vi.fn()
  addListener = vi.fn(() => ({ remove: vi.fn() }))

  constructor(options: { title?: string }) {
    this.options = options
    this.title = options.title || ''
    markerInstances.push(this)
  }
}

class PolylineMock {
  static instances: PolylineMock[] = []
  setMap = vi.fn()
  setPath = vi.fn()
  path: { lat: number; lng: number }[]
  getPath = () => this.path
  constructor(options: { path: { lat: number; lng: number }[] }) {
    this.path = options.path
    PolylineMock.instances.push(this)
  }
}

class CircleMock {
  static instances: CircleMock[] = []
  setMap = vi.fn()
  setCenter = vi.fn()
  setRadius = vi.fn()
  addListener = vi.fn(() => ({ remove: vi.fn() }))

  constructor() {
    CircleMock.instances.push(this)
  }
}

class MapMock {
  addListener = vi.fn(() => ({ remove: vi.fn() }))
  panTo = vi.fn()
  fitBounds = vi.fn()
  setZoom = vi.fn()
  getBounds = vi.fn(() => ({ contains: () => true,
    getCenter: () => ({ lat: () => 6.25, lng: () => -75.58 }),
    getNorthEast: () => ({ lat: () => 6.3, lng: () => -75.53 }),
  }))
}

class BoundsMock {
  extend = vi.fn()
  getCenter = vi.fn(() => ({ lat: 6.25, lng: -75.58 }))
}

vi.mock('@googlemaps/js-api-loader', () => ({
  setOptions: vi.fn(),
  importLibrary: vi.fn(async () => ({ Map: MapMock })),
}))

import DeliveryIncidentEvidenceMap from '@/components/delivery/DeliveryIncidentEvidenceMap.vue'
import DeliveryRoutePlayback from '@/components/delivery/DeliveryRoutePlayback.vue'

const data: DeliveryPlaybackResponse = {
  from: '2026-07-26T17:00:00Z',
  to: '2026-07-26T17:01:00Z',
  serverTimezone: 'America/Bogota',
  deliverymen: [{
    deliverymanId: 1,
    deliverymanName: 'Gloria',
    branchId: 1,
    branchName: 'Centro',
    events: [],
    stays: [],
    points: [
      {
        id: 1, deliverymanId: 1, latitude: 6.25, longitude: -75.58,
        recordedAt: '2026-07-26T17:00:00Z', syncedAt: '2026-07-26T17:00:01Z',
        accuracyMeters: 5, headingDegrees: null, batteryLevelPercent: 80,
        internetAvailable: true, gpsEnabled: true, trackingMode: 'active_delivery',
        deliveryRouteId: 2, workSessionId: 3,
      },
      {
        id: 2, deliverymanId: 1, latitude: 6.251, longitude: -75.581,
        recordedAt: '2026-07-26T17:00:30Z', syncedAt: '2026-07-26T17:00:31Z',
        accuracyMeters: 5, headingDegrees: null, batteryLevelPercent: 79,
        internetAvailable: true, gpsEnabled: true, trackingMode: 'active_delivery',
        deliveryRouteId: 2, workSessionId: 3,
      },
    ],
  }],
}

describe('DeliveryRoutePlayback overlays', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  beforeEach(() => {
    markerInstances.length = 0
    CircleMock.instances.length = 0
    PolylineMock.instances.length = 0
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'test-key')
    vi.stubGlobal('google', {
      maps: {
        Map: MapMock,
        Marker: MarkerMock,
        Polyline: PolylineMock,
        Circle: CircleMock,
        LatLng: function (lat: number, lng: number) { return { lat, lng } },
        LatLngBounds: BoundsMock,
        InfoWindow: class {
          setContent = vi.fn()
          open = vi.fn()
          close = vi.fn()
        },
        SymbolPath: { CIRCLE: 0 },
        event: { addListenerOnce: vi.fn((_target, _event, callback) => callback()) },
      },
    })
  })

  it('mantiene el intervalo y el centro GPS cuando no se puede cargar el mapa', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '')
    const evidence = mount(DeliveryIncidentEvidenceMap, { props: { locations: [], showStayRadius: true,
      startedAt: data.from, endedAt: data.to, centerLatitude: 6.25, centerLongitude: -75.51, radiusMeters: 20 } })
    await flushPromises()
    expect(evidence.text()).toContain('Registro GPS')
    expect(evidence.text()).toContain('6.250000, -75.510000 · Radio de 20 m')
    expect(evidence.text()).not.toContain('Estadía agrupada')
    evidence.unmount()
  })

  it('muestra pedidos de la permanencia en ambos mapas incluso antes de reproducir', async () => {
    const orders = [
      { orderId: 31, role: 'before' as const, label: 'Entrega anterior · #31 · 11:55', address: 'Calle 42 # 10-15', latitude: 6.2, longitude: -75.5 },
      { orderId: 32, role: 'after' as const, label: 'Entrega posterior · #32 · 12:20', latitude: 6.3, longitude: -75.5 },
      { orderId: 33, role: 'untimed' as const, label: 'Sin hora de entrega · #33', latitude: null, longitude: null },
    ]
    const stayContext = { orders, startedAt: data.from, endedAt: data.to, centerLatitude: 6.25, centerLongitude: -75.51,
      radiusMeters: 20, lunch: '', leave: '', assessment: '' }
    preloadDeliveryMap()
    const playback = mount(DeliveryRoutePlayback, { props: { data, stayContext } })
    const evidence = mount(DeliveryIncidentEvidenceMap, { props: { locations: [], reviewOrders: orders,
      centerLatitude: 6.25, centerLongitude: -75.51, radiusMeters: 20, showStayRadius: true } })
    await flushPromises()
    expect(importLibrary).toHaveBeenCalledTimes(1)
    const previous = markerInstances.filter(m => m.title.includes('#31'))
    expect(previous).toHaveLength(2)
    expect(previous.every(m => m.title.includes('Calle 42 # 10-15'))).toBe(true)
    expect(previous[0]!.options.label.text).toBe('A')
    expect(markerInstances.filter(m => m.title.includes('#32'))).toHaveLength(2)
    expect(markerInstances.some(m => m.title.includes('#33'))).toBe(false)
    await playback.setProps({ stayContext: { ...stayContext, orders: [orders[0]!, { ...orders[1]!, latitude: 6.2 }] } })
    expect(markerInstances.some(m => m.title.includes('#31') && m.title.includes('#32') && m.options.label.text === 'A/P')).toBe(true)
    playback.unmount()
    evidence.unmount()
    expect(previous.every(m => m.setMap.mock.calls.some(([value]) => value === null))).toBe(true)
  })

  it('anima en cada cuadro sin volver a montar marcadores ni redibujar puntos que no cambiaron', async () => {
    let frame: FrameRequestCallback
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frame = cb; return 1 })
    const wrapper = mount(DeliveryRoutePlayback, { props: { data } })
    await flushPromises()
    const active = markerInstances.find(m => m.title === 'Gloria')!
    const first = markerInstances.find(m => m.title.includes('punto GPS'))!
    await wrapper.findAll('button').find(b => b.text() === 'Reproducir')!.trigger('click')
    for (const ts of [1000, 1016, 1032, 1048]) {
      frame!(ts)
      await nextTick()
    }
    const positions = active.setPosition.mock.calls.map(([position]) => position.lat)
    expect(positions).toHaveLength(3)
    expect(positions[0]).toBeLessThan(positions[1])
    expect(positions[1]).toBeLessThan(positions[2])
    expect(active.setMap).not.toHaveBeenCalled()
    await wrapper.setProps({ evidencePointIds: [2] })
    expect(first.setMap).not.toHaveBeenCalled()
    await wrapper.setProps({ evidencePointIds: [1, 2] })
    expect(first.setMap).toHaveBeenCalledWith(null)
    expect(markerInstances.some(m => m.title === 'Punto del incidente')).toBe(true)
    wrapper.unmount()
  })

  it('interpola la posición y el trazo, y conserva el tramo anterior al avanzar', async () => {
    const driver = data.deliverymen[0]!
    const points = [...driver.points, { ...driver.points[1]!, id: 3, recordedAt: data.to, latitude: 6.252 }]
    const wrapper = mount(DeliveryRoutePlayback, { props: { data: { ...data, deliverymen: [{ ...driver, points }] } } })
    await flushPromises()
    const slider = wrapper.get('input[type="range"]')
    const active = markerInstances.find(m => m.title === 'Gloria')!
    await slider.setValue('250')
    expect(active.setPosition.mock.lastCall![0].lat).toBeCloseTo(6.2505)
    expect(PolylineMock.instances[0]!.setPath.mock.lastCall![0][1].lng).toBeCloseTo(-75.5805)
    await slider.setValue('500')
    const completed = PolylineMock.instances[PolylineMock.instances.length - 1]!
    expect(completed.path).toHaveLength(2)
    await slider.setValue('1000')
    expect(completed.path).toHaveLength(3)
    expect(active.setMap).not.toHaveBeenCalled()
    await slider.setValue('250')
    expect(completed.setMap).toHaveBeenCalledWith(null)
    expect(active.setPosition.mock.lastCall![0].lat).toBeCloseTo(6.2505)
    wrapper.unmount()
  })

  it('oculta el marcador y corta el trazo cuando falta señal', async () => {
    const coverage = { percent: 50, lastPoint: null, gaps: [{ from: data.from, to: data.deliverymen[0]!.points[1]!.recordedAt }] }
    const wrapper = mount(DeliveryRoutePlayback, { props: { data: { ...data, deliverymen: [{ ...data.deliverymen[0]!, coverage }] } } })
    await flushPromises()
    const slider = wrapper.get('input[type="range"]')
    const active = markerInstances.find(m => m.title === 'Gloria')!
    await slider.setValue('250')
    expect(active.setMap).toHaveBeenCalledWith(null)
    expect(active.setPosition).not.toHaveBeenCalled()
    await slider.setValue('500')
    expect(active.setMap).toHaveBeenLastCalledWith(expect.any(MapMock))
    expect(PolylineMock.instances).toHaveLength(0)
    wrapper.unmount()
  })

  it('carga los puntos por lotes, mantiene toda la ruta y cancela al cerrar', async () => {
    let clock = 0
    vi.spyOn(performance, 'now').mockImplementation(() => (clock += 6))
    const frames = new Map<number, FrameRequestCallback>()
    let id = 0
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frames.set(++id, cb); return id })
    vi.stubGlobal('cancelAnimationFrame', (key: number) => frames.delete(key))
    const driver = data.deliverymen[0]!
    const points = Array.from({ length: 12 }, (_, i) => ({
      ...driver.points[0]!, id: i + 1, recordedAt: new Date(Date.parse(data.from) + i * 5000).toISOString(),
    }))
    const wrapper = mount(DeliveryRoutePlayback, { props: { data: { ...data, deliverymen: [{ ...driver, points }] } } })
    await flushPromises()
    const slider = wrapper.get('input[type="range"]')
    await slider.setValue('1000')
    expect(PolylineMock.instances[PolylineMock.instances.length - 1]!.path).toHaveLength(12)
    expect(frames.size).toBe(1)
    for (const [key, cb] of frames) {
      frames.delete(key)
      cb(clock)
    }
    expect(markerInstances.filter(m => m.title.includes('punto GPS'))).toHaveLength(12)
    await slider.setValue('0')
    await slider.setValue('1000')
    expect(frames.size).toBe(1)
    wrapper.unmount()
    expect(frames.size).toBe(0)
  })

  it('conserva los puntos existentes y mueve el marcador activo al avanzar', async () => {
    const wrapper = mount(DeliveryRoutePlayback, {
      props: { data, evidencePointIds: [2] },
    })
    await flushPromises()
    await nextTick()

    const firstPoint = markerInstances.find(marker => marker.title.includes('punto GPS'))
    const activeMarker = markerInstances.find(marker => marker.title === 'Gloria')
    expect(firstPoint).toBeDefined()
    expect(activeMarker).toBeDefined()

    await wrapper.get('input[type="range"]').setValue('1000')
    await nextTick()

    expect(firstPoint!.setMap).not.toHaveBeenCalledWith(null)
    expect(activeMarker!.setPosition).toHaveBeenCalled()
    expect(markerInstances.some(marker => marker.title === 'Punto del incidente')).toBe(true)
  })

  it('reemplaza los puntos agrupados por círculo y marcador de estadía', async () => {
    const groupedData: DeliveryPlaybackResponse = {
      ...data,
      to: '2026-07-26T17:02:00Z',
      deliverymen: [{
        ...data.deliverymen[0]!,
        stays: [{
          id: 9,
          workSessionId: 3,
          deliveryRouteId: 2,
          startedAt: '2026-07-26T17:00:00Z',
          endedAt: '2026-07-26T17:01:00Z',
          isActive: false,
          durationSeconds: 60,
          centerLatitude: 6.2505,
          centerLongitude: -75.5805,
          radiusMeters: 20,
          averageAccuracyMeters: 5,
          pointCount: 2,
          firstLocationId: 1,
          lastLocationId: 2,
          distanceToBranchMeters: 100,
          distanceToOrderMeters: 30,
          classification: 'pending_review',
          orders: [{
            orderId: 701,
            deliveredAt: null,
            address: 'Destino en ruta',
            latitude: 6.251,
            longitude: -75.581,
            roles: ['current_route'],
          }],
        }],
      }],
    }
    const wrapper = mount(DeliveryRoutePlayback, { props: { data: groupedData } })
    await flushPromises()
    await wrapper.get('input[type="range"]').setValue('1000')
    await nextTick()

    expect(markerInstances.some(marker => marker.title.includes('punto GPS'))).toBe(false)
    expect(markerInstances.some(marker => marker.title === 'Ver detalle de la estadía')).toBe(true)
    expect(markerInstances.some(marker => marker.title.includes('Pedido de la ruta en curso #701'))).toBe(true)
    expect(CircleMock.instances).toHaveLength(1)
  })
})
