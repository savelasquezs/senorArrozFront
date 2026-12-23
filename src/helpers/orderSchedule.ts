import { TZDate } from '@date-fns/tz'
import { defaultBusinessCalendar } from '@/utils/datetime'
import type { BranchBusinessHour, LocalHour } from '@/types/common'
import type { DraftOrder } from '@/types/order'

export function parseOrderTime(value: string | number | null): LocalHour | null {
    if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value)) return null
    const [hours, minutes] = value.split(':').map(Number)
    return hours! < 24 && minutes! < 60 ? { hours: hours!, minutes: minutes!, seconds: 0 } : null
}

export function orderScheduleDate(day: string, time: string): Date | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) return null
    const [year, month, date] = day.split('-').map(Number)
    const [hours, minutes] = time.split(':').map(Number)
    const result = new Date(new TZDate(year!, month! - 1, date!, hours!, minutes!, 0, 0, defaultBusinessCalendar.timeZone).getTime())
    return defaultBusinessCalendar.formatYmd(result) === day && defaultBusinessCalendar.formatTime(result) === time ? result : null
}

export function suggestedOrderDelivery(prepareAt: Date): Date | null {
    const delivery = new Date(prepareAt.getTime() + 60 * 60 * 1000)
    return defaultBusinessCalendar.formatYmd(delivery) === defaultBusinessCalendar.formatYmd(prepareAt) ? delivery : null
}

export function orderScheduleError(prepareAt: Date | null, reservedFor: Date | null): string {
    if (!prepareAt || !reservedFor) return 'Indica la hora de preparación y de entrega.'
    if (defaultBusinessCalendar.formatYmd(prepareAt) !== defaultBusinessCalendar.formatYmd(reservedFor)) return 'La preparación y la entrega deben ser el mismo día.'
    if (reservedFor.getTime() - prepareAt.getTime() < 40 * 60 * 1000) return 'Deja al menos 40 minutos entre preparación y entrega.'
    return ''
}

type ScheduleTimes = Pick<DraftOrder, 'prepareAt' | 'reservedFor'>

const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const businessDate = new Intl.DateTimeFormat('es-CO', {
    timeZone: defaultBusinessCalendar.timeZone, dateStyle: 'full',
})

export function orderBusinessHoursWarning(order: ScheduleTimes, hours: BranchBusinessHour[], branchName: string, now = new Date()) {
    const checks = order.prepareAt || order.reservedFor
        ? [{ label: 'Preparación', date: order.prepareAt }, { label: 'Entrega', date: order.reservedFor }]
        : [{ label: 'Hora actual', date: now }]
    const warnings = new Set<string>()
    let closed = false
    for (const { label, date } of checks) {
        if (!date) continue
        const instant = new Date(date)
        if (Number.isNaN(instant.getTime())) continue
        const day = TZDate.tz(defaultBusinessCalendar.timeZone, instant).getDay()
        const row = hours.find(h => Number(h.dayOfWeek) === day || String(h.dayOfWeek).toLowerCase() === weekdays[day])
        if (!row) continue
        const dateLabel = businessDate.format(instant)
        if (row.isClosed) {
            closed = true
            warnings.add(`La sucursal ${branchName} no atiende el ${dateLabel}.`)
            continue
        }
        const open = row.openTime?.slice(0, 5)
        const close = row.closeTime?.slice(0, 5)
        if (!open || !close || !parseOrderTime(open) || !parseOrderTime(close) || open >= close) continue
        const time = defaultBusinessCalendar.formatTime(instant)
        if (time >= open && time < close) continue
        warnings.add(`La sucursal ${branchName} atiende el ${dateLabel} de ${open} a ${close}.`)
        warnings.add(`${label} · ${time}`)
    }
    if (!warnings.size) return null
    return {
        title: closed ? 'Sucursal cerrada' : 'Fuera del horario de atención',
        message: [...warnings].join('\n'),
    }
}

export function reservationScheduleKey(schedule?: { prepareAt?: string | Date | null; reservedFor?: string | Date | null } | null): string | null {
    return schedule?.prepareAt && schedule.reservedFor
        ? `${new Date(schedule.prepareAt).getTime()}:${new Date(schedule.reservedFor).getTime()}` : null
}

const deliveryInPast = 'La hora de entrega ya pasó.'
const preparationInPast = 'La hora de preparación ya pasó.'

export function getServerOrderPastScheduleError(error: unknown): string {
    if (!(error instanceof Error)) return ''
    if ('serverCode' in error && error.serverCode === 'order_schedule_in_past') return error.message
    return error.message === deliveryInPast || error.message === preparationInPast ? error.message : ''
}

export function orderPastScheduleError({ prepareAt, reservedFor }: ScheduleTimes, now = new Date()): string {
    // Los selectores permiten elegir horas y minutos.
    const currentMinute = Math.floor(now.getTime() / 60_000) * 60_000
    if (reservedFor && new Date(reservedFor).getTime() < currentMinute) return deliveryInPast
    if (prepareAt && new Date(prepareAt).getTime() < currentMinute) return preparationInPast
    return ''
}

export function orderCreationScheduleError(order: ScheduleTimes & Pick<DraftOrder, 'type' | 'isLater'>, now = new Date()): string {
    const past = orderPastScheduleError(order, now)
    if (past) return past
    if (order.type !== 'reservation' && !order.isLater && !order.prepareAt && !order.reservedFor) return ''
    const prepareAt = order.prepareAt ? new Date(order.prepareAt) : null
    const reservedFor = order.reservedFor ? new Date(order.reservedFor) : null
    if ((prepareAt && Number.isNaN(prepareAt.getTime())) || (reservedFor && Number.isNaN(reservedFor.getTime()))) {
        return 'Selecciona una fecha y hora válidas.'
    }
    if (order.type === 'reservation') return orderScheduleError(prepareAt, reservedFor)
    if (!prepareAt) return 'Indica la hora de preparación.'
    if (!reservedFor) return 'Indica la hora de entrega.'
    return ''
}
