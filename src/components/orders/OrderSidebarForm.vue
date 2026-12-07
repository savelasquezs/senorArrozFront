<template>
    <Teleport v-if="panel?.target.value" :to="panel.target.value">
        <section :aria-labelledby="titleId" class="flex h-full min-h-0 flex-col">
            <header class="flex shrink-0 items-center gap-2 border-b border-gray-200 px-3 py-2">
                <h2 :id="titleId" ref="heading" tabindex="-1" class="mr-auto text-sm font-semibold text-gray-900">{{ title }}</h2>
                <BaseButton type="button" size="xs" variant="outline" class="min-h-9 xl:hidden" @click="panel.viewChat()">
                    Ver chat
                </BaseButton>
                <BaseButton type="button" size="lg" variant="ghost" icon-only :disabled="panel.saving.value"
                    :aria-label="closeLabel" :title="closeLabel" @click="emit('close')">
                    <XMarkIcon class="h-5 w-5" aria-hidden="true" />
                </BaseButton>
            </header>
            <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
                <fieldset :disabled="panel.disabled.value || panel.saving.value" class="min-w-0 border-0 p-0">
                    <slot />
                </fieldset>
            </div>
        </section>
    </Teleport>
</template>

<script setup lang="ts">
import { inject, ref, useId, watchPostEffect } from 'vue'
import { XMarkIcon } from '@heroicons/vue/24/outline'
import BaseButton from '@/components/ui/BaseButton.vue'
import { orderSidebarFormKey, type OrderSidebarFormKind } from '@/composables/useOrderEditor'

const props = defineProps<{ kind: OrderSidebarFormKind; title: string; closeLabel: string }>()
const emit = defineEmits<{ close: [] }>()
const panel = inject(orderSidebarFormKey, null)
const titleId = useId()
const heading = ref<HTMLElement | null>(null)
watchPostEffect(() => {
    if (panel?.open.value === props.kind) heading.value?.focus({ preventScroll: true })
})
</script>
