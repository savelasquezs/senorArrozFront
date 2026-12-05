<template>
    <BaseDialog :model-value="true" :title="finished ? 'Verificación terminada' : 'Verificando transferencias'"
        size="sm" :dismissible="canClose" :show-close-button="false" :close-on-backdrop="false"
        :focus-key="finished ? 'result' : refreshFailed ? 'retry' : undefined" z-class="z-[70]"
        @update:model-value="visible => { if (!visible) emit('close') }">
        <div class="flex items-center gap-3">
            <span class="grid size-10 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-700" aria-hidden="true">
                <span v-if="finished" class="reconciliation-check reconciliation-check-large" />
                <span v-else class="size-5 rounded-full border-2 border-emerald-200 border-t-emerald-700 motion-safe:animate-spin" />
            </span>
            <p class="min-w-0 flex-1 text-sm text-slate-600">{{ bankName }} · {{ displayDate }}</p>
            <span v-if="!finished" class="shrink-0 rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold tabular-nums text-emerald-800">
                {{ completedStages + 1 }} de {{ stages.length }}
            </span>
        </div>

        <ol class="mt-4 space-y-1" aria-label="Etapas de verificación">
            <li v-for="(stage, index) in stages" :key="stage"
                class="flex min-h-8 items-center gap-2 rounded-md px-2 py-1 text-sm"
                :class="index === completedStages ? 'bg-emerald-50 font-semibold text-emerald-800' :
                    index < completedStages ? 'text-slate-900' : 'text-slate-600'"
                :aria-current="index === completedStages ? 'step' : undefined">
                <span class="grid size-5 shrink-0 place-items-center" aria-hidden="true">
                    <span v-if="index < completedStages" class="reconciliation-check"
                        :style="{ '--check-delay': `${index * 40}ms` }" />
                    <span v-else class="rounded-full" :class="index === completedStages
                        ? 'size-2.5 border border-emerald-700 bg-emerald-600 ring-2 ring-emerald-200'
                        : 'size-2 border border-slate-400'" />
                </span>
                <span v-if="index < completedStages" class="sr-only">Completada</span>
                {{ stage }}
            </li>
        </ol>

        <p class="sr-only" role="status">{{ finished ? 'Verificación terminada' : stages[completedStages] }}</p>
        <p v-if="waitingForOutlook && !finished" class="mt-3 text-sm text-slate-600">Esperando la sincronización de Outlook.</p>
        <p v-else-if="completedStages === 2 && reading > 0" class="mt-3 text-sm text-slate-600">
            {{ reading }} {{ reading === 1 ? 'comprobante pendiente' : 'comprobantes pendientes' }}
        </p>
        <p v-if="statusUnavailable && !result" class="mt-3 text-sm text-amber-800" role="alert">
            No se pudo consultar el avance. Se volverá a intentar.
        </p>
        <p v-if="refreshFailed" class="mt-3 text-sm text-amber-800" role="alert">
            El lote terminó. No se pudieron actualizar los pedidos.
        </p>

        <div v-if="finished || refreshFailed || (statusUnavailable && !result)" class="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
            <p v-if="finished && result" class="mr-auto text-sm font-semibold text-emerald-800">
                {{ result.verified }} verificados · {{ result.pending }} pendientes
            </p>
            <BaseButton v-if="finished" class="ml-auto" size="sm" @click="emit('close')">Ver resultados</BaseButton>
            <template v-else>
                <BaseButton v-if="refreshFailed" size="sm" variant="secondary" @click="emit('close')">Cerrar</BaseButton>
                <BaseButton size="sm" variant="outline" @click="emit('retry')">Reintentar</BaseButton>
            </template>
        </div>
    </BaseDialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'

const props = defineProps<{
    bankName: string
    date: string
    completedStages: number
    reading: number
    waitingForOutlook: boolean
    statusUnavailable: boolean
    refreshFailed: boolean
    result: { verified: number; pending: number } | null
}>()
const emit = defineEmits<{ close: []; retry: [] }>()

const stages = [
    'Cargando pagos pendientes',
    'Buscando comprobantes',
    'Leyendo comprobantes',
    'Cotejando coincidencias individuales',
    'Agrupando por importe',
    'Confirmando grupos completos',
    'Actualizando resultados',
]
const displayDate = computed(() => props.date.split('-').reverse().join('/'))
const finished = computed(() => props.completedStages >= stages.length)
const canClose = computed(() => finished.value || props.refreshFailed)
</script>

<style scoped>
.reconciliation-check {
    display: block;
    position: relative;
    width: 18px;
    height: 18px;
    color: var(--color-emerald-700);
}
.reconciliation-check::before,
.reconciliation-check::after {
    position: absolute;
    content: '';
    height: 2px;
    border-radius: 2px;
    background: currentColor;
    transform-origin: left center;
    transform: rotate(var(--angle)) scaleX(1);
}
.reconciliation-check::before {
    --angle: 45deg;
    left: 3px;
    top: 8px;
    width: 6px;
    animation: draw-check 140ms ease-out var(--check-delay, 0ms) both;
}
.reconciliation-check::after {
    --angle: -45deg;
    left: 7px;
    top: 12px;
    width: 11px;
    animation: draw-check 240ms ease-out calc(var(--check-delay, 0ms) + 125ms) both;
}
.reconciliation-check-large { transform: scale(1.2); }
@keyframes draw-check {
    from { transform: rotate(var(--angle)) scaleX(0); }
    to { transform: rotate(var(--angle)) scaleX(1); }
}
@media (prefers-reduced-motion: reduce) {
    .reconciliation-check::before, .reconciliation-check::after { animation: none; }
}
</style>
