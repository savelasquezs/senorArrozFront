import { ref } from 'vue'
import { whatsappApi } from '@/services/MainAPI/whatsappApi'

export function useReservationConfirmations() {
  const confirmingReservations = ref(false)
  const reservationConfirmationSummary = ref('')
  const reservationConfirmationIssues = ref<{ id: number; reason: string }[]>([])

  async function confirmTodayReservations() {
    if (confirmingReservations.value) return
    confirmingReservations.value = true
    reservationConfirmationSummary.value = 'Buscando las reservas de hoy para domicilio y recogida…'
    reservationConfirmationIssues.value = []
    try {
      const { data } = await whatsappApi.getReservationConfirmations()
      if (!data?.orderIds.length) {
        reservationConfirmationSummary.value = 'No hay reservas activas para hoy.'
        return
      }

      let sent = 0
      let alreadySent = 0
      let completed = 0
      const total = data.orderIds.length
      reservationConfirmationSummary.value = `Procesando 0 de ${total} reservas…`
      for (const id of data.orderIds) {
        try {
          const { data: result } = await whatsappApi.sendReservationConfirmation(id, data.date)
          if (result?.status === 'sent') sent++
          else if (result?.status === 'alreadySent') alreadySent++
          else reservationConfirmationIssues.value.push({ id, reason: result?.reason ?? 'El envío quedó por verificar.' })
        } catch (err) {
          reservationConfirmationIssues.value.push({ id, reason: err instanceof Error ? err.message : 'El envío quedó por verificar.' })
        }
        reservationConfirmationSummary.value = `Procesando ${++completed} de ${total} reservas…`
      }
      reservationConfirmationSummary.value = `Enviadas: ${sent}. Ya enviadas: ${alreadySent}. Por revisar: ${reservationConfirmationIssues.value.length}.`
    } catch (err) {
      reservationConfirmationSummary.value = err instanceof Error ? err.message : 'No se pudieron consultar las reservas de hoy.'
    } finally {
      confirmingReservations.value = false
    }
  }

  return { confirmingReservations, reservationConfirmationSummary, reservationConfirmationIssues, confirmTodayReservations }
}
