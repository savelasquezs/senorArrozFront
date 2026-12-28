import { nextTick, ref, watch, type Ref } from 'vue'
import { discipline, root, type RecordData } from '@/services/MainAPI/discipline'

const labels = {
  response: 'Descargos recibidos', requestVerbal: 'Solicitud de diligencia verbal',
  appeal: 'Impugnación recibida', due: 'Plazo próximo a vencer', expired: 'Plazo vencido',
}
type Alert = { caseId: string; employee: string; eventKey: string; kind: keyof typeof labels; eventAt: string }
type Page = { items: Alert[]; totalCount: number }
const date = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' })

export function useDisciplinaryAlerts(scope: Ref<string>) {
  const items = ref<Alert[]>([]), total = ref(0)
  const selected = ref<Alert>(), body = ref(''), error = ref(''), unavailable = ref(false)
  let revision = 0
  async function refresh() {
    const current = ++revision
    if (!scope.value) return
    try {
      const page = await discipline.get<Page>(root + '/alerts')
      if (current !== revision) return
      items.value = page.items
      total.value = page.totalCount
      unavailable.value = false
    } catch {
      if (current === revision) unavailable.value = true
    }
  }
  function close() {
    selected.value = undefined
    body.value = error.value = ''
  }
  watch(scope, () => {
    close()
    items.value = []
    total.value = 0
    unavailable.value = false
    void refresh()
  }, { immediate: true })
  async function show(item: Alert) {
    close()
    selected.value = item
    const active = selected.value
    const url = root + '/' + item.caseId
    try {
      const record = await discipline.get<RecordData>(url)
      if (selected.value !== active) return
      if (item.kind === 'due' || item.kind === 'expired') {
        const limit = record.state === 'waiting' ? record.deadline : record.reviewUntil
        if (!limit || Date.parse(limit) !== Date.parse(item.eventAt)) throw new Error()
        body.value = (record.state === 'waiting' ? 'Plazo de descargos' : 'Plazo de impugnación') + ' · ' + format(item)
      } else {
        const doc = record.publications?.find(p => p.id === item.eventKey && p.kind === item.kind)
        if (!doc) throw new Error()
        body.value = doc.text || labels[item.kind]
      }
      await nextTick()
      if (selected.value !== active) return
      await discipline.post(url + '/alerts/read', { eventKey: item.eventKey })
      if (items.value.some(i => i.caseId === item.caseId && i.eventKey === item.eventKey)) {
        items.value = items.value.filter(i => i.caseId !== item.caseId || i.eventKey !== item.eventKey)
        total.value--
      }
    } catch {
      if (selected.value === active) error.value = body.value ? 'No se pudo guardar la lectura.' : 'No se pudo abrir el aviso. Revisa el expediente.'
    } finally {
      if (selected.value === active) void refresh()
    }
  }
  function format(item: Alert) { return date.format(new Date(item.eventAt)) }
  return { items, total, selected, body, error, unavailable, refresh, show, close, labels, format }
}
