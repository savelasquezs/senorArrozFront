<template>
  <div class="mb-2 flex items-center justify-center gap-3">
    <button type="button" class="rounded border p-2 disabled:opacity-40" aria-label="Alejar" :disabled="zoom <= 1" @click="resize(-0.5)">
      <MagnifyingGlassMinusIcon class="size-5" />
    </button>
    <button type="button" class="w-16 text-sm tabular-nums" aria-label="Restablecer zoom" @click="resize(1 - zoom)">{{ zoom * 100 }}%</button>
    <button type="button" class="rounded border p-2 disabled:opacity-40" aria-label="Acercar" :disabled="zoom >= 5" @click="resize(0.5)">
      <MagnifyingGlassPlusIcon class="size-5" />
    </button>
    <slot />
  </div>
  <div ref="viewport" class="h-[65dvh] overflow-auto overscroll-contain" @wheel.prevent="resize($event.deltaY < 0 ? 0.5 : -0.5, $event)">
    <img :src="src" :alt="label" referrerpolicy="no-referrer" draggable="false"
      class="max-w-none object-contain" :class="zoom === 1 ? 'cursor-zoom-in' : 'cursor-zoom-out'"
      :style="{ width: zoom * 100 + '%', height: zoom * 100 + '%' }" @click="resize(zoom === 1 ? 1 : 1 - zoom, $event)" />
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { MagnifyingGlassMinusIcon, MagnifyingGlassPlusIcon } from '@heroicons/vue/24/outline'

defineProps<{ src: string; label: string }>()
const viewport = ref<HTMLElement>()
const zoom = ref(1)

async function resize(step: number, event?: MouseEvent) {
  const box = viewport.value
  if (!box) return
  const next = Math.max(1, Math.min(5, zoom.value + step))
  if (next === zoom.value) return
  const rect = box.getBoundingClientRect()
  const x = event ? event.clientX - rect.left : box.clientWidth / 2
  const y = event ? event.clientY - rect.top : box.clientHeight / 2
  const ratio = next / zoom.value
  zoom.value = next
  await nextTick()
  box.scrollLeft = (box.scrollLeft + x) * ratio - x
  box.scrollTop = (box.scrollTop + y) * ratio - y
}
</script>
