<template>
  <BaseCard class="w-full max-w-md mx-auto" padding="lg" shadow="lg">
    <template #header><div class="text-center"><div class="mx-auto h-12 w-12 bg-[#FFF5F0] rounded-full flex items-center justify-center"><UserIcon class="h-6 w-6 text-[#E94E1B]" /></div></div></template>
    <div v-if="completed" class="space-y-4">
      <h2 class="text-lg font-semibold">Códigos de respaldo</h2>
      <p class="text-sm text-gray-700">Guárdalos en un lugar seguro. Cada código se puede usar una vez si pierdes acceso a tus canales.</p>
      <ul class="grid gap-2 rounded-lg bg-gray-50 p-3 text-center font-mono text-sm text-gray-900">
        <li v-for="code in completed.recoveryCodes" :key="code">{{ code }}</li>
      </ul>
      <BaseButton full-width @click="finishLogin(completed)">Continuar</BaseButton>
    </div>
    <form v-else @submit.prevent="handleSubmit" class="space-y-6">
      <BaseAlert v-if="authStore.error" type="error" :message="authStore.error" title="Error de autenticación" />
      <template v-if="challenge">
        <h2 class="text-lg font-semibold">Verificación en dos pasos</h2>
        <template v-if="challenge.codeId && !choosingChannel">
          <p class="text-sm text-gray-700" role="status">Ingresa el código que enviamos por {{ channelLabel(challenge.channel) }}.</p>
          <label for="staff-login-code" class="block text-sm font-medium text-gray-700">Código de verificación</label>
          <input id="staff-login-code" v-model.trim="code" inputmode="numeric" autocomplete="one-time-code"
            maxlength="6" class="block w-full rounded-lg border border-gray-300 px-3 py-2" required />
          <label v-if="challenge.trustedDeviceHours" class="flex items-start gap-2 text-sm text-gray-900">
            <input v-model="trustDevice" type="checkbox" :disabled="authStore.isLoading" class="mt-0.5 h-4 w-4 accent-emerald-700" />
            <span>
              Confiar en este navegador durante {{ challenge.trustedDeviceHours }} horas
              <span class="block text-gray-600">Úsalo solo en un equipo de uso personal.</span>
            </span>
          </label>
          <BaseButton type="submit" full-width :loading="authStore.isLoading" :disabled="!isCodeValid">Verificar código</BaseButton>
          <BaseButton type="button" variant="outline" full-width :disabled="authStore.isLoading" @click="choosingChannel = true">
            {{ challenge.channels.length > 1 ? 'Cambiar canal o reenviar' : 'Solicitar otro código' }}
          </BaseButton>
        </template>
        <template v-else>
          <p class="text-sm text-gray-700">Elige dónde recibir el código.</p>
          <BaseButton v-for="channel in challenge.channels" :key="channel" type="button" variant="outline"
            full-width :disabled="authStore.isLoading" @click="selectChannel(channel)">
            Enviar por {{ channelLabel(channel) }}
          </BaseButton>
        </template>
      </template>
      <template v-else>
        <BaseInput v-model="form.email" label="Correo electrónico" type="email" placeholder="tu-email@ejemplo.com" required :error="errors.email" @blur="validateEmail"><template #icon><AtSymbolIcon class="h-5 w-5 text-gray-400" /></template></BaseInput>
        <PasswordInput v-model="form.password" label="Contraseña" placeholder="Tu contraseña" required :error="errors.password" @blur="validatePassword" />
        <BaseInput v-if="usingRecovery" v-model="recoveryCode" label="Código de respaldo" :maxlength="24" required />
        <div v-else class="flex items-center justify-between"><label class="flex items-center"><input v-model="form.rememberMe" type="checkbox" class="h-4 w-4 text-[#E94E1B] focus:ring-[#E94E1B] border-gray-300 rounded" /><span class="ml-2 block text-sm text-gray-900">Recordarme</span></label><RouterLink to="/forgot-password" class="text-sm text-[#E94E1B] hover:text-[#D04417] font-medium transition-colors">¿Olvidaste tu contraseña?</RouterLink></div>
        <BaseButton type="submit" variant="primary" size="lg" full-width :loading="authStore.isLoading" loading-text="Iniciando sesión..." :disabled="!isFormValid || authStore.isLoading" class="bg-[#009639] hover:bg-[#007A30] focus:ring-[#009639]">Iniciar Sesión</BaseButton>
      </template>
      <div v-if="challenge || usingRecovery" class="flex flex-wrap justify-between gap-2">
        <button v-if="challenge" type="button" class="text-sm text-emerald-800 underline" :disabled="authStore.isLoading" @click="restart(true)">Usar código de respaldo</button>
        <button type="button" class="text-sm text-gray-700 underline" :disabled="authStore.isLoading" @click="restart(false)">Volver al inicio de sesión</button>
      </div>
    </form>
  </BaseCard>
</template>
<script setup lang="ts">
import { reactive, ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '@/store/auth';
import { useToast } from '@/composables/useToast';
import { accountHome, safeReturnPath } from '@/helpers/employeeAccountAccess';
import type { LoginCredentials, LoginResponse, MfaChallenge, MfaChannel } from '@/types/auth';
import BaseCard from '@/components/ui/BaseCard.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseAlert from '@/components/ui/BaseAlert.vue';
import PasswordInput from '@/components/ui/PasswordInput.vue';
import { UserIcon, AtSymbolIcon } from '@heroicons/vue/24/outline';
const router = useRouter(), route = useRoute(), authStore = useAuthStore();
const { success, error: showError } = useToast();
const form = reactive({ email: '', password: '', rememberMe: false });
const errors = ref({ email: '', password: '' });
const challenge = ref<MfaChallenge>();
const completed = ref<LoginResponse>();
const choosingChannel = ref(false);
const usingRecovery = ref(false);
const code = ref('');
const trustDevice = ref(false);
const recoveryCode = ref('');
const isCodeValid = computed(() => /^[0-9]{6}$/.test(code.value));
const isFormValid = computed(() => form.email && form.password && !errors.value.email && !errors.value.password &&
  (!usingRecovery.value || /^[0-9a-f]{24}$/i.test(recoveryCode.value.trim())));
const channelLabel = (channel: MfaChannel | null) => channel === 'email' ? 'correo electrónico' : 'WhatsApp';
function validateEmail() {
  errors.value.email = !form.email ? 'El correo electrónico es requerido' : /\S+@\S+\.\S+/.test(form.email) ? '' : 'El correo electrónico no es válido';
}
function validatePassword() { errors.value.password = !form.password ? 'La contraseña es requerida' : form.password.length < 6 ? 'La contraseña debe tener al menos 6 caracteres' : ''; }
async function handleSubmit() {
  if (authStore.isLoading) return;
  if (challenge.value) {
    const { id, codeId } = challenge.value;
    if (codeId && isCodeValid.value && !choosingChannel.value) {
      await login({
        email: form.email, mfaId: id, mfaCodeId: codeId, mfaCode: code.value,
        trustDevice: Boolean(challenge.value.trustedDeviceHours && trustDevice.value),
      });
      code.value = '';
    }
    return;
  }
  authStore.clearError();
  validateEmail();
  validatePassword();
  if (!isFormValid.value) return;
  const request: LoginCredentials = { email: form.email, password: form.password };
  if (usingRecovery.value) request.recoveryCode = recoveryCode.value.trim();
  try { await login(request); }
  finally { form.password = ''; recoveryCode.value = ''; }
}
async function selectChannel(channel: MfaChannel) {
  if (!challenge.value || authStore.isLoading) return;
  code.value = '';
  await login({ email: form.email, mfaId: challenge.value.id, mfaChannel: channel });
}
async function login(request: LoginCredentials) {
  try {
    const result = await authStore.login(request);
    if ('mfa' in result) {
      challenge.value = result.mfa;
      choosingChannel.value = false;
    } else if (result.recoveryCodes?.length) {
      completed.value = result;
    } else {
      await finishLogin(result);
    }
  } catch (error: unknown) {
    showError('Error de autenticación', error instanceof Error ? error.message : 'Credenciales incorrectas');
  }
}
async function finishLogin(result: LoginResponse) {
  const target = safeReturnPath(route.query.redirect);
  completed.value = undefined;
  authStore.setAuthData(result);
  success('Inicio de sesión exitoso', 3000, `Bienvenido ${authStore.user?.name || ''}`);
  await router.replace(target && router.resolve(target).matched.length ? target : accountHome(authStore.user));
}
function restart(recovery: boolean) {
  challenge.value = undefined;
  usingRecovery.value = recovery;
  choosingChannel.value = false;
  trustDevice.value = false;
  code.value = '';
  authStore.clearError();
}
onMounted(() => { authStore.clearError(); if (import.meta.env.DEV) form.email = 'santyvano@outlook.com'; });
onBeforeUnmount(() => { form.password = ''; });
</script>
