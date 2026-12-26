<template>
  <div class="leave-file">
    <div class="leave-file-top">
      <DocumentTextIcon class="w-5 h-5 shrink-0 text-emerald-600" />
      <button class="leave-file-name text-left hover:text-emerald-700" :title="file.fileName" :aria-expanded="open" @click="toggle">{{ file.fileName }}</button>
      <LeaveStatusBadge :status="file.reviewStatus ?? 'submitted'" />
    </div>
    <p class="leave-help mt-1">{{ label }} · {{ Math.max(1, Math.round(file.size / 1024)) }} KB</p>
    <p v-if="file.reviewReason" class="leave-alert mt-2" :class="{ 'leave-alert--warning': file.reviewStatus === 'rejected' }">{{ file.reviewReason }}</p>
    <div class="leave-file-actions items-center">
      <BaseButton variant="outline" size="sm" :aria-expanded="open" @click="toggle">
        <EyeIcon class="w-4 h-4 mr-1" />{{ open ? 'Ocultar' : canReview ? 'Revisar' : 'Ver comprobante' }}
      </BaseButton>
      <button class="leave-text-button" :disabled="downloading" @click="download">Descargar</button>
      <slot />
    </div>
    <div v-if="open" class="mt-3 space-y-3">
      <p v-if="failed" role="alert" class="leave-error">No se pudo mostrar el comprobante. Puedes descargarlo para revisarlo.</p>
      <p v-else-if="!url" role="status" class="leave-help">Cargando comprobante…</p>
      <iframe v-else-if="pdf" :src="url" :title="file.fileName" class="h-[65vh] w-full rounded-lg" @load="viewed" />
      <div v-else class="max-h-[70vh] overflow-auto rounded-lg bg-gray-50">
        <button class="block mx-auto" :class="zoom ? 'cursor-zoom-out w-max' : 'cursor-zoom-in w-full'" :aria-label="zoom ? 'Reducir imagen' : 'Ampliar imagen'" @click="zoom = !zoom">
          <img :src="url" :alt="file.fileName" class="mx-auto" :class="zoom ? 'max-w-none' : 'max-h-[68vh] object-contain'" @load="viewed" @error="failed = true" />
        </button>
      </div>
    </div>
    <div v-if="ready && canReview && (open || downloaded)" class="mt-3"><slot name="review" /></div>
    <p v-if="downloadError" class="leave-error" role="alert">{{ downloadError }}</p>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { DocumentTextIcon, EyeIcon } from '@heroicons/vue/24/outline';
import BaseButton from '@/components/ui/BaseButton.vue';
import LeaveStatusBadge from './LeaveStatusBadge.vue';
import { employeeLeaveApi } from '@/services/MainAPI/employeeLeaveApi';
import type { LeaveAttachment } from '@/types/employeeLeave';

const props = defineProps<{ publicId: string; file: LeaveAttachment; label: string; canReview: boolean }>();
const emit = defineEmits<{ viewed: [id: number] }>();
const open = ref(false), url = ref(''), pdf = ref(false), zoom = ref(false), ready = ref(false), failed = ref(false);
const downloading = ref(false), downloaded = ref(false), downloadError = ref('');
const lifetime = new AbortController();
let preview: AbortController | undefined;

function close() {
  preview?.abort();
  if (url.value) URL.revokeObjectURL(url.value);
  url.value = '';
  open.value = zoom.value = failed.value = false;
}
function viewed() {
  ready.value = true;
  emit('viewed', props.file.id);
}
async function toggle() {
  if (open.value) return close();
  open.value = true;
  if (props.file.contentType === 'application/pdf' && navigator.pdfViewerEnabled === false) { failed.value = true; return; }
  preview = new AbortController();
  const { signal } = preview;
  try {
    const blob = await employeeLeaveApi.attachment(props.publicId, props.file, signal);
    if (signal.aborted) return;
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(blob.type)) { failed.value = true; return; }
    pdf.value = blob.type === 'application/pdf';
    url.value = URL.createObjectURL(blob);
  } catch { if (!signal.aborted) failed.value = true; }
}
async function download() {
  downloading.value = true;
  downloadError.value = '';
  try {
    await employeeLeaveApi.download(props.publicId, props.file, lifetime.signal);
    if (!lifetime.signal.aborted) { downloaded.value = true; viewed(); }
  } catch (e) { downloadError.value = (e as Error).message; }
  finally { downloading.value = false; }
}
onBeforeUnmount(() => { close(); lifetime.abort(); });
</script>
