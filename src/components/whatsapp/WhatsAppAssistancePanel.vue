<template>
  <BaseDialog v-model="visible" title="Ayuda entre sedes" size="md">
    <div class="space-y-4 text-sm">
      <p v-if="store.error" role="alert" class="text-red-700">{{ store.error }}</p>
      <div v-if="!store.branch">Selecciona la sucursal desde la que atiendes.</div>
      <section v-else-if="store.outgoing" class="space-y-3">
        <p><strong>{{ store.outgoing.receiverName }}</strong> · {{ store.outgoing.status === 'pending' ? 'Esperando respuesta' : 'Apoyo activo' }}</p>
        <p>Despacha {{ store.outgoing.receiverDispatches ? store.outgoing.receiverName : store.outgoing.sourceName }}.</p>
        <BaseButton v-if="canManage" variant="outline" :loading="store.busy"
          @click="store.respond(store.outgoing.id, store.outgoing.status === 'active' ? 'resume' : 'cancel')">
          {{ store.outgoing.status === 'active' ? 'Retomar atención' : 'Cancelar solicitud' }}
        </BaseButton>
      </section>
      <form v-else-if="canRequest" class="space-y-4" @submit.prevent="send">
        <label class="block">Línea de WhatsApp
          <select v-model.number="line" required class="mt-1 w-full rounded-md border border-gray-300 bg-white p-2">
            <option :value="0" disabled>Selecciona una línea</option>
            <option v-for="option in store.data?.lines" :key="option.id" :value="option.id">{{ option.name }}</option>
          </select>
        </label>
        <label class="block">Sucursal que ayudará
          <select v-model.number="receiver" required class="mt-1 w-full rounded-md border border-gray-300 bg-white p-2">
            <option :value="0" disabled>Selecciona una sucursal</option>
            <option v-for="option in store.data?.branches" :key="option.id" :value="option.id">{{ option.name }}</option>
          </select>
        </label>
        <fieldset v-if="canManage" class="space-y-2">
          <legend class="mb-2 font-medium">¿Quién despacha?</legend>
          <label class="flex items-start gap-2"><input v-model="dispatch" type="radio" :value="false" /> Mi sede · Solo atención</label>
          <label class="flex items-start gap-2"><input v-model="dispatch" type="radio" :value="true" /> La sede que ayuda · Atención y despacho</label>
        </fieldset>
        <p v-else class="text-gray-600"><strong>Solo atención.</strong> Tu sede sigue preparando y despachando los pedidos.</p>
        <template v-if="canManage && dispatch">
          <label class="block">Adicional por domicilio (COP)
            <input v-model.number="surcharge" class="mt-1 w-full rounded-md border border-gray-300 p-2" type="number" min="0" max="1000000" step="1" required />
          </label>
          <p class="text-gray-600">Al aceptar, la otra sede podrá atender tu línea y tu bandeja quedará bloqueada hasta que retomes la atención.</p>
        </template>
        <BaseButton type="submit" :disabled="!line || !receiver" :loading="store.busy">Pedir ayuda</BaseButton>
      </form>
      <p v-if="!canRequest && !store.outgoing && !covered.length">No hay apoyo activo.</p>
      <section v-if="covered.length" class="space-y-2 border-t pt-3">
        <h3 class="font-semibold">Sedes que estás atendiendo</h3>
        <p v-for="entry in covered" :key="entry.id">{{ entry.sourceName }} · Despacha {{ entry.receiverDispatches ? entry.receiverName : entry.sourceName }}</p>
      </section>
    </div>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import { useAuthStore } from '@/store/auth'
import { useWhatsAppAssistanceStore } from '@/store/whatsappAssistance'

const auth = useAuthStore()
const store = useWhatsAppAssistanceStore()
const canManage = computed(() => auth.isAdmin || auth.isSuperadmin)
const canRequest = computed(() => canManage.value || auth.isCashier)
const covered = computed(() => store.active.filter(r => r.receivingBranchId === store.branch))
const visible = ref(false)
const receiver = ref(0)
const line = ref(0)
const dispatch = ref(false)
const surcharge = ref(4000)

async function open() {
  receiver.value = 0
  line.value = store.data?.lines.length === 1 ? store.data.lines[0].id : 0
  dispatch.value = false
  surcharge.value = store.data?.defaultSurcharge ?? 4000
  visible.value = true
  await store.refresh()
}

watch(() => store.data?.lines, lines => {
  if (visible.value && !line.value && lines?.length === 1) line.value = lines[0].id
})

async function send() {
  if (!canRequest.value || !line.value || !receiver.value) return
  const receiverDispatches = canManage.value && dispatch.value
  await store.request({ branchLineId: line.value, receivingBranchId: receiver.value,
    receiverDispatches, deliverySurcharge: receiverDispatches ? surcharge.value : 0 })
}

defineExpose({ open })
</script>
