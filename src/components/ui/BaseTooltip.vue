<template>
  <span ref="anchor" :data-interactive-hint-open="interactive && opened ? '' : undefined" class="inline-flex shrink-0" @mouseenter="show" @mouseleave="leave" @focusin="show" @focusout="blur" @keydown.esc.stop="dismiss">
    <button ref="trigger" type="button" :aria-label="label" :aria-controls="interactive && opened ? id : undefined"
      :aria-describedby="opened && !interactive ? id : undefined" :aria-haspopup="interactive ? 'dialog' : undefined" :aria-expanded="action ? undefined : opened"
      class="inline-flex items-center justify-center rounded-full transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      :class="[compact ? 'h-7 w-7' : 'h-8 w-8', buttonClass || 'text-slate-400 hover:text-emerald-700']"
      @click.stop="activate">
      <component :is="icon || QuestionMarkCircleIcon" class="h-[18px] w-[18px]" aria-hidden="true" />
    </button>
    <Teleport to="body" :disabled="interactive">
      <Transition name="hint">
        <div v-if="opened" :id="id" ref="tooltip" :role="interactive ? 'dialog' : 'tooltip'" :aria-label="interactive ? label : undefined"
          :popover="interactive ? 'manual' : undefined" :data-wa-theme="whatsappTheme" class="themed-tooltip fixed z-[12000] w-72 max-w-[calc(100vw-24px)] rounded-xl bg-slate-900 px-3.5 py-3 text-xs font-normal leading-relaxed text-white shadow-xl"
          :style="{ left: `${position.left}px`, top: `${position.top}px`, visibility: positioned ? 'visible' : 'hidden' }">
          <p class="whitespace-pre-line">{{ text }}</p>
          <slot name="actions" />
        </div>
      </Transition>
    </Teleport>
  </span>
</template>
<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId, type Component } from 'vue'
import { QuestionMarkCircleIcon } from '@heroicons/vue/24/outline'
import { injectWhatsAppTheme } from '@/composables/useWhatsAppTheme'
const whatsappTheme = injectWhatsAppTheme()
const props = defineProps<{ label: string; text: string; icon?: Component; compact?: boolean; buttonClass?: string; action?: boolean; interactive?: boolean }>()
const emit = defineEmits<{ activate: [] }>()
const trigger = ref<HTMLButtonElement>()
let pinned = false
let hideTimer: ReturnType<typeof setTimeout> | undefined
const id = useId(), anchor = ref<HTMLElement>(), tooltip = ref<HTMLElement>()
const opened = ref(false), positioned = ref(false), position = ref({ left: 0, top: 0 })
async function show() {
  clearTimeout(hideTimer)
  if (opened.value) return
  opened.value = true; positioned.value = false; await nextTick()
  if (!opened.value || !anchor.value || !tooltip.value) return
  // The top layer escapes scrolling containers without moving links outside their dialog's focus trap.
  if (props.interactive) tooltip.value.showPopover?.()
  const a = anchor.value.getBoundingClientRect(), t = tooltip.value.getBoundingClientRect()
  const left = Math.max(12, Math.min(a.right - t.width, window.innerWidth - t.width - 12))
  const top = a.bottom + t.height + 12 < window.innerHeight ? a.bottom + 7 : Math.max(12, a.top - t.height - 7)
  position.value = { left, top }; positioned.value = true
  document.addEventListener('pointerdown', outside)
  window.addEventListener('scroll', scroll, true); window.addEventListener('resize', hide)
}
function outside(e: PointerEvent) { if (!anchor.value?.contains(e.target as Node)) hide() }
function scroll(event: Event) {
  if (!tooltip.value?.contains(event.target as Node)) hide()
}
function leave() {
  if (!props.interactive) return hide()
  if (!pinned && !anchor.value?.contains(document.activeElement)) hideTimer = setTimeout(hide, 220)
}
function blur(event: FocusEvent) {
  if (!props.interactive || !anchor.value?.contains(event.relatedTarget as Node)) hide()
}
function dismiss() {
  if (props.interactive && tooltip.value?.contains(document.activeElement)) trigger.value?.focus()
  hide()
}
function activate() {
  if (!props.action) {
    if (props.interactive && pinned && opened.value) return hide()
    pinned = !!props.interactive
    return show()
  }
  hide()
  emit('activate')
}
function hide() {
  clearTimeout(hideTimer)
  pinned = false
  opened.value = false
  document.removeEventListener('pointerdown', outside)
  window.removeEventListener('scroll', scroll, true); window.removeEventListener('resize', hide)
}
onBeforeUnmount(hide)
</script>
<style scoped>
.themed-tooltip[popover] { inset: auto; margin: 0; max-height: calc(100dvh - 24px); overflow-y: auto; }
.themed-tooltip[data-wa-theme] {
  border: 1px solid var(--wa-line);
  background-color: var(--wa-panel);
  color: var(--wa-text);
}
.hint-enter-active,.hint-leave-active { transition: opacity .16s ease, transform .16s ease; }
.hint-enter-from,.hint-leave-to { opacity: 0; transform: translateY(3px); }
@media (prefers-reduced-motion: reduce) { .hint-enter-active,.hint-leave-active { transition: none; } }
</style>
