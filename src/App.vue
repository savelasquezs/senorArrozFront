<template>
  <div id="app">
    <div v-if="recoveryTarget" role="alert" class="fixed inset-x-3 top-3 z-[100] mx-auto max-w-xl rounded-xl border border-amber-300 bg-amber-50 p-4 shadow-lg">
      <p class="font-medium text-amber-950">No se pudo abrir la pantalla</p>
      <p class="mt-1 text-sm text-amber-900">{{ online ? 'Puede haber una nueva versión. Recarga cuando hayas guardado tus cambios.' : 'Sin conexión. Conservamos esta pantalla; vuelve a intentarlo al recuperar la red.' }}</p>
      <div class="mt-3 flex gap-2">
        <button type="button" :disabled="!online" class="rounded-lg bg-amber-900 px-4 py-2 text-white disabled:opacity-50" @click="retryNavigation">Recargar y abrir</button>
        <button type="button" class="rounded-lg border border-amber-400 px-4 py-2" @click="recoveryTarget = ''">Seguir aquí</button>
      </div>
    </div>
    <router-view v-slot="{ Component, route }">
      <component
        :is="Component"
        :key="route.meta.requiresAuth ? `${authStore.user?.id}:${authStore.userRole}:${branchContext.revision}` : route.path"
      />
    </router-view>
    <DialogHost v-if="!privateCase" />
    <InvoiceActivity v-if="!privateCase" />
    <Teleport to="body">
      <div v-if="!privateCase && toasts.length" class="pointer-events-none fixed inset-x-3 top-3 z-[13000] flex max-h-[calc(100dvh-1.5rem)] flex-col gap-2 overflow-y-auto sm:left-auto sm:w-96">
        <Toast v-for="toast in toasts" :key="toast.id" :toast="toast" @close="removeToast(toast.id)" />
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/store/auth'
import { useBranchContextStore } from '@/store/branchContext'
import DialogHost from '@/components/ui/DialogHost.vue'
import InvoiceActivity from '@/components/orders/InvoiceActivity.vue'
import Toast from '@/components/ui/Toast.vue'
import { useToast } from '@/composables/useToast'
import { CHUNK_RECOVERY_EVENT } from '@/utils/chunkRecovery'
import { safeReturnPath } from '@/helpers/employeeAccountAccess'

import { computed as derive } from 'vue'
import { useRoute as currentRoute } from 'vue-router'
const routeInfo = currentRoute()
const privateCase = derive(() => routeInfo.name === 'PrivateDeliveryCase')
const authStore = useAuthStore()
const branchContext = useBranchContextStore()
const { toasts, removeToast } = useToast()
const recoveryTarget = ref('')
const router = useRouter()
const clearRecoveryOnNavigation = router.afterEach((_to, _from, failure) => {
  if (!failure) recoveryTarget.value = ''
})
const online = ref(navigator.onLine)
function offerRecovery(event: Event) {
  recoveryTarget.value = safeReturnPath((event as CustomEvent<{ target: string }>).detail?.target) || window.location.pathname
  online.value = navigator.onLine
}
function updateOnline() { online.value = navigator.onLine }
function retryNavigation() { if (online.value && recoveryTarget.value) window.location.assign(recoveryTarget.value) }

onMounted(() => {
  // Initialize authentication state on app load
  if (location.pathname !== '/mi-caso') authStore.initializeAuth()
  window.addEventListener(CHUNK_RECOVERY_EVENT, offerRecovery)
  window.addEventListener('online', updateOnline)
  window.addEventListener('offline', updateOnline)
})
onUnmounted(() => {
  clearRecoveryOnNavigation()
  window.removeEventListener(CHUNK_RECOVERY_EVENT, offerRecovery)
  window.removeEventListener('online', updateOnline)
  window.removeEventListener('offline', updateOnline)
})
</script>

<style>
/* Global styles can go here */
</style>
