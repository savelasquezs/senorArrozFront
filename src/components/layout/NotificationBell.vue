<template>
  <div v-if="personal" class="relative">
    <button type="button" aria-label="Notificaciones" :aria-expanded="open" aria-haspopup="dialog"
      class="relative grid h-9 w-9 place-items-center rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-100"
      @click="toggleBell">
      <BellIcon class="size-5" aria-hidden="true" />
      <span v-if="count" class="absolute -right-1 -top-1 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] text-white">{{ count > 99 ? '99+' : count }}</span>
    </button>
    <section v-if="open" role="dialog" aria-label="Notificaciones" @keydown.esc.stop="open = false"
      class="absolute right-0 top-full z-[85] mt-2 w-[min(22rem,calc(100vw-1rem))] rounded-xl border border-gray-200 bg-white shadow-lg">
      <header class="flex items-center justify-between gap-3 border-b px-4 py-3">
        <h2 class="font-semibold text-gray-900">Notificaciones</h2>
        <button type="button" class="text-sm text-gray-600 underline" @click="open = false">Cerrar</button>
      </header>
      <p v-if="alerts.unavailable" role="alert" class="px-4 py-2 text-sm text-amber-800">No se pudieron actualizar los avisos de Faltas.</p>
      <ul v-if="count" class="max-h-[60vh] divide-y overflow-auto text-sm">
        <li v-for="request in assistance.incoming" :key="request.id">
          <button type="button" class="w-full bg-emerald-50 px-4 py-3 text-left hover:bg-emerald-100" @click="openRequest(request.id)">
            <strong>Solicitud de {{ request.sourceName }}</strong>
            <span class="block text-gray-700">Despacha {{ request.receiverDispatches ? request.receiverName : request.sourceName }}</span>
          </button>
        </li>
        <li v-for="item in alerts.items" :key="item.caseId + item.eventKey">
          <button type="button" class="block w-full px-4 py-3 text-left hover:bg-emerald-50" @click="open = false; alerts.show(item)">
            <strong class="block text-emerald-900">{{ alerts.labels[item.kind] }}</strong>
            {{ item.employee }} · {{ alerts.format(item) }}
          </button>
        </li>
        <li v-if="alerts.total > alerts.items.length" class="px-4 py-2 text-gray-600">Se muestran {{ alerts.items.length }} de {{ alerts.total }} avisos de Faltas.</li>
        <li v-for="notice in notices" :key="notice.title">
          <button type="button" class="w-full px-4 py-3 text-left hover:bg-gray-50" @click="openNotice(notice)">
            {{ notice.title }} <span v-if="notice.count > 1" class="ml-1 font-semibold">{{ notice.count }}</span>
          </button>
        </li>
      </ul>
      <p v-else-if="!alerts.unavailable" class="px-4 py-6 text-sm text-gray-500">Estás al día.</p>
    </section>
  </div>

  <BaseDialog :model-value="!!alerts.selected" :title="alerts.selected ? alerts.labels[alerts.selected.kind] : ''"
    @update:model-value="value => { if (!value) alerts.close() }">
    <template v-if="alerts.selected">
      <h3 class="font-semibold">{{ alerts.selected.employee }}</h3>
      <p class="text-sm text-gray-600">{{ alerts.format(alerts.selected) }} · Hora de Colombia</p>
      <p v-if="alerts.body" class="my-4 whitespace-pre-wrap break-words">{{ alerts.body }}</p>
      <p v-else-if="!alerts.error" role="status">Cargando…</p>
      <p v-if="alerts.error" role="alert" class="my-3 text-red-700">{{ alerts.error }}</p>
      <RouterLink class="font-semibold text-emerald-800 underline" :to="{path:'/faltas',query:{caseId:alerts.selected.caseId,branch:branchId}}" @click="alerts.close">Abrir expediente</RouterLink>
    </template>
  </BaseDialog>

  <BaseDialog :model-value="!!requestInModal" title="Solicitud de ayuda en WhatsApp" size="sm" z-class="z-[110]" :dismissible="!assistance.busy" :close-on-backdrop="false"
    @update:model-value="value => { if (!value) closeRequest() }">
    <template v-if="requestInModal">
      <p class="text-sm"><strong>{{ requestInModal.sourceName }}</strong> pide apoyo a <strong>{{ requestInModal.receiverName }}</strong>.</p>
      <p class="mt-2 text-sm">{{ requestInModal.receiverDispatches ? 'Atención y despacho' : 'Solo atención' }}. Despacha {{ requestInModal.receiverDispatches ? requestInModal.receiverName : requestInModal.sourceName }}.</p>
      <p v-if="requestInModal.receiverDispatches" class="mt-2 text-sm">Adicional para el domiciliario: {{ pesos.format(requestInModal.deliverySurcharge) }} por domicilio.</p>
      <p v-if="assistance.error" role="alert" class="mt-2 text-sm text-red-700">{{ assistance.error }}</p>
      <div class="mt-5 flex flex-wrap justify-end gap-2">
        <BaseButton variant="secondary" :disabled="assistance.busy" @click="closeRequest">Ver después</BaseButton>
        <BaseButton v-if="admin" variant="outline" :disabled="assistance.busy" @click="decide('reject')">Rechazar</BaseButton>
        <BaseButton :loading="assistance.busy" @click="decide('accept')">Aceptar ayuda</BaseButton>
      </div>
    </template>
  </BaseDialog>
</template>

<script setup lang="ts">
import { useDisciplineAccess } from '@/services/MainAPI/discipline'
import { useDisciplinaryAlerts } from '@/composables/useDisciplinaryAlerts'
import { reactive, computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter, type RouteLocationRaw } from 'vue-router'
import { BellIcon } from '@heroicons/vue/24/outline'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import { useAuthStore } from '@/store/auth'
import { useBranchContextStore } from '@/store/branchContext'
import { useEmployeeLeavesStore } from '@/store/employeeLeaves'
import { useOperationalChecklistStore } from '@/store/operationalChecklist'
import { useWhatsAppStore } from '@/store/whatsapp'
import { useWhatsAppAssistanceStore } from '@/store/whatsappAssistance'
import { useSignalR } from '@/composables/useSignalR'
import { integrationApi } from '@/services/MainAPI/integrationApi'
import { WHATSAPP_SIGNALR_HUB_URL, ORDERS_SIGNALR_HUB_URL } from '@/config/signalr'
import { isTerminalAccount } from '@/helpers/employeeAccountAccess'
import type { ReminderPeriod } from '@/types/operationalChecklist'

const emit = defineEmits<{ reminder: [period: ReminderPeriod] }>()
const auth = useAuthStore(), branches = useBranchContextStore(), router = useRouter()
const assistance = useWhatsAppAssistanceStore(), whatsapp = useWhatsAppStore()
const leaves = useEmployeeLeavesStore(), checklist = useOperationalChecklistStore()
const admin = computed(() => auth.isAdmin || auth.isSuperadmin)
const office = computed(() => admin.value || auth.isCashier)
const personal = computed(() => !!auth.user && !isTerminalAccount(auth.user))
const branchId = computed(() => auth.isSuperadmin ? branches.selectedBranchId : auth.branchId)
const scope = computed(() => auth.user?.id ? `${auth.user.id}:${branchId.value ?? 0}` : '')
const access = useDisciplineAccess()
const alerts = reactive(useDisciplinaryAlerts(computed(() =>
  access.staff && personal.value && admin.value && branchId.value ? scope.value : '')))
const open = ref(false), modalId = ref<number | null>(null)
const declined = ref<number[]>([]), read = ref<string[]>([])
const requestInModal = computed(() => assistance.incoming.find(entry => entry.id === modalId.value))
const counts = ref({ payments: 0, transfers: 0, rappi: 0 })
const currentTime = ref(Date.now())
const pesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
let countRevision = 0
const waHub = office.value ? useSignalR(WHATSAPP_SIGNALR_HUB_URL) : null
const ordersHub = useSignalR(ORDERS_SIGNALR_HUB_URL)

interface Notice { title: string; count: number; to?: RouteLocationRaw; period?: ReminderPeriod; readKey?: string }

const notices = computed(() => {
  const items: Notice[] = []
  if (admin.value && branchId.value) {
    items.push(
      { title: 'Pagos por revisar', count: counts.value.payments, to: `/branches/${branchId.value}?section=payment-integrations` },
      { title: 'Traslados por recibir', count: counts.value.transfers, to: '/inventory?section=transfers' },
    )
    for (const entry of assistance.requests) {
      if (entry.status === 'pending' || entry.status === 'cancelled') continue
      const key = `${entry.id}:${entry.status}`
      if (read.value.includes(key)) continue
      const label = { active: 'Apoyo aceptado', ended: 'Apoyo finalizado', rejected: 'Solicitud rechazada' }[entry.status]
      items.push({ title: `${label} · ${entry.sourceName} y ${entry.receiverName}`, count: 1,
        readKey: key, to: '/whatsapp?assistance=1' })
    }
  }
  if (office.value) {
    const snapshot = checklist.snapshot
    if (snapshot && currentTime.value + checklist.clockOffset < Date.parse(snapshot.resetAtUtc)) {
      for (const period of ['morning', 'evening'] as const) {
        const scheduled = period === 'morning' ? snapshot.morningAtUtc : snapshot.eveningAtUtc
        if (currentTime.value + checklist.clockOffset >= Date.parse(scheduled))
          items.push({ title: period === 'morning' ? 'Tareas de la mañana' : 'Tareas de la tarde', count: checklist.pending(period), period })
      }
    }
    items.push(
      { title: 'Pedidos Rappi por atender', count: counts.value.rappi, to: '/integrations/apps/rappi' },
      { title: 'Chats de WhatsApp sin leer', count: whatsapp.unreadTotal, to: '/whatsapp?unread=1' },
    )
  }
  if (personal.value && leaves.canReview)
    items.push({ title: 'Permisos del equipo por revisar', count: leaves.summary.pendingReview, to: '/permisos?tab=review&status=pending' })
  if (personal.value)
    items.push({ title: 'Novedades de mis permisos', count: leaves.summary.unread, to: '/permisos' })
  return items.filter(item => item.count > 0)
})
const count = computed(() => alerts.total + assistance.incoming.length + notices.value.reduce((sum, item) => sum + item.count, 0))

function readStorage<T>(key: string): T[] {
  try { return JSON.parse(localStorage.getItem(key) || '[]') as T[] }
  catch { return [] }
}

watch([scope, office], () => {
  declined.value = readStorage<number>(`pos:help-dismissed:${scope.value}`)
  read.value = readStorage<string>(`pos:help-read:${scope.value}`)
  modalId.value = null
  counts.value = { payments: 0, transfers: 0, rappi: 0 }
  assistance.setScope(office.value && branchId.value ? scope.value : '')
  void assistance.refresh()
  void refreshCounts()
}, { immediate: true })

watch([() => assistance.incoming, modalId], () => {
  if (requestInModal.value) return
  modalId.value = assistance.incoming.find(entry => !declined.value.includes(entry.id))?.id ?? null
})

async function refreshCounts() {
  const branch = branchId.value
  const revision = ++countRevision
  if (!office.value || !branch) return
  const [rappi, supervisor] = await Promise.allSettled([
    integrationApi.getOperationalStatus(branch),
    admin.value ? integrationApi.getOperationalNotificationSummary() : Promise.resolve(null),
  ])
  if (revision !== countRevision) return
  if (rappi.status === 'fulfilled') counts.value.rappi = rappi.value.data?.pending ?? 0
  if (supervisor.status === 'fulfilled' && supervisor.value) {
    counts.value.payments = supervisor.value.payments
    counts.value.transfers = supervisor.value.transfers
  }
}

function openRequest(id: number) {
  open.value = false
  modalId.value = id
}

function closeRequest() {
  if (modalId.value !== null) {
    declined.value = [...declined.value, modalId.value].slice(-100)
    localStorage.setItem(`pos:help-dismissed:${scope.value}`, JSON.stringify(declined.value))
  }
  modalId.value = null
}

async function decide(action: 'accept' | 'reject') {
  if (!requestInModal.value) return
  await assistance.respond(requestInModal.value.id, action)
}

function openNotice(notice: Notice) {
  open.value = false
  if (notice.readKey) {
    read.value = [...read.value, notice.readKey].slice(-300)
    localStorage.setItem(`pos:help-read:${scope.value}`, JSON.stringify(read.value))
  }
  if (notice.period) emit('reminder', notice.period)
  if (notice.to) void router.push(notice.to)
}

function refreshAssistance() {
  void assistance.refresh()
  if (office.value && whatsapp.enabled) void whatsapp.fetchUnreadSummary().catch(() => {})
}

function toggleBell() {
  open.value = !open.value
  if (open.value) {
    currentTime.value = Date.now()
    refreshAssistance()
    void alerts.refresh()
    void refreshCounts()
  }
}

watch(() => waHub?.connectionState.value, state => { if (state === 'connected') refreshAssistance() })
let timer: ReturnType<typeof setInterval> | undefined
let assistanceTicks = 0
const operationalEvents = ['PaymentReviewRequired', 'InventoryTransferPending']
onMounted(() => {
  waHub?.on('WhatsAppBranchAssistanceChanged', refreshAssistance)
  operationalEvents.forEach(event => ordersHub.on(event, refreshCounts))
  timer = setInterval(() => {
    if (document.visibilityState !== 'visible') return
    currentTime.value = Date.now()
    if (office.value && (waHub?.connectionState.value !== 'connected' || assistance.error || ++assistanceTicks >= 6)) {
      assistanceTicks = 0
      void assistance.refresh()
    }
    if (document.hasFocus()) { void refreshCounts(); void alerts.refresh() }
  }, 20_000)
})
onUnmounted(() => {
  waHub?.off('WhatsAppBranchAssistanceChanged', refreshAssistance)
  operationalEvents.forEach(event => ordersHub.off(event, refreshCounts))
  clearInterval(timer)
})
</script>
