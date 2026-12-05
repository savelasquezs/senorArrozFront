<template>
  <button ref="trigger" type="button" :class="buttonClass" :aria-label="label" :aria-expanded="open"
    :aria-controls="open ? id : undefined" @pointerenter="enter" @pointerleave="leave"
    @focus="focusTrigger" @blur="leave" @keydown.tab="tabToPanel" @click.stop="activate">
    <slot name="trigger" />
  </button>
  <Teleport to="body">
    <div v-if="open" :id="id" ref="panel" role="region" :aria-label="label" tabindex="-1"
      class="fixed z-[100] max-h-[min(22rem,50dvh)] max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white text-slate-900 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      :class="panelClass" :style="position" @pointerenter="enter" @pointerleave="leave" @focusout="leave"
      @keydown.tab="tabFromPanel">
      <slot :close="hide" />
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, shallowRef, useId, type CSSProperties } from 'vue'

defineProps<{ label: string; buttonClass: string; panelClass: string }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const id = useId()
const trigger = ref<HTMLButtonElement>()
const panel = ref<HTMLElement>()
const open = ref(false)
const position = shallowRef<CSSProperties>({ visibility: 'hidden' })
let timer: ReturnType<typeof setTimeout> | undefined
let observer: ResizeObserver | undefined
let mouseInside = false
let restoreFocus = false

function place() {
  if (!trigger.value || !panel.value) return
  const anchor = trigger.value.getBoundingClientRect()
  const { width, height } = panel.value.getBoundingClientRect()
  const left = Math.max(8, Math.min(anchor.right - width, window.innerWidth - width - 8))
  const preferredTop = anchor.bottom + height + 14 <= window.innerHeight ? anchor.bottom + 6 : anchor.top - height - 6
  const top = Math.max(8, Math.min(preferredTop, window.innerHeight - height - 8))
  position.value = { left: `${left}px`, top: `${top}px` }
}

async function show() {
  clearTimeout(timer)
  if (open.value) return
  open.value = true
  emit('update:open', true)
  document.addEventListener('pointerdown', outside)
  document.addEventListener('keydown', escape)
  window.addEventListener('resize', place)
  window.addEventListener('scroll', scroll, true)
  await nextTick()
  if (!open.value || !panel.value) return
  place()
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(place)
    observer.observe(panel.value)
  }
}

function hide() {
  clearTimeout(timer)
  if (open.value) emit('update:open', false)
  open.value = false
  mouseInside = false
  position.value = { visibility: 'hidden' }
  observer?.disconnect()
  document.removeEventListener('pointerdown', outside)
  document.removeEventListener('keydown', escape)
  window.removeEventListener('resize', place)
  window.removeEventListener('scroll', scroll, true)
}

function contains(node: EventTarget | null) {
  return node instanceof Node && (trigger.value?.contains(node) || panel.value?.contains(node))
}

function enter(event: PointerEvent) {
  if (event.pointerType === 'touch') return
  mouseInside = true
  void show()
}

function leave(event: Event) {
  if (event.type === 'pointerleave') mouseInside = false
  clearTimeout(timer)
  timer = setTimeout(() => {
    const active = document.activeElement
    const keyboardFocus = panel.value?.contains(active) || active === trigger.value && trigger.value?.matches(':focus-visible')
    if (!mouseInside && !keyboardFocus) hide()
  }, 160)
}

function focusTrigger() {
  if (!restoreFocus && trigger.value?.matches(':focus-visible')) void show()
}

function activate(event: MouseEvent) {
  if ((event as PointerEvent).pointerType === 'touch') {
    if (open.value) hide()
    else void show()
  } else if (event.detail === 0) void show()
}

function outside(event: PointerEvent) {
  if (!contains(event.target)) hide()
}

function scroll(event: Event) {
  if (!contains(event.target)) hide()
}

function returnToTrigger() {
  restoreFocus = true
  trigger.value?.focus()
  restoreFocus = false
}

function escape(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (panel.value?.contains(document.activeElement)) returnToTrigger()
  hide()
}

function panelActions() {
  return Array.from(panel.value?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]') ?? [])
}

function tabToPanel(event: KeyboardEvent) {
  if (event.shiftKey || !open.value) return
  const target = panelActions()[0] || panel.value
  event.preventDefault()
  target?.focus()
}

function tabFromPanel(event: KeyboardEvent) {
  const actions = panelActions()
  if (event.shiftKey && (event.target === actions[0] || event.target === panel.value)) {
    event.preventDefault()
    returnToTrigger()
  } else if (!event.shiftKey && (event.target === actions[actions.length - 1] || !actions.length)) {
    returnToTrigger()
    hide()
  }
}

onBeforeUnmount(hide)
</script>
