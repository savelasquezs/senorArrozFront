<!-- src/components/ui/NeighborhoodSearch.vue -->
<template>
    <div class="space-y-2">
        <BaseSelect v-model="selectedNeighborhoodId" :options="neighborhoodOptions" label="Barrio"
            placeholder="Buscar barrio..." :required="required" :error="error" :searchable="true" :allow-create="allowCreate"
            create-label="Crear barrio" value-key="id" display-key="name" @update:model-value="handleSelection"
            @create="handleCreateRequest">
            <template #icon>
                <MapPinIcon class="w-4 h-4" />
            </template>
        </BaseSelect>

        <!-- Selected Neighborhood Info -->
        <div v-if="selectedNeighborhood" class="text-sm text-gray-600 bg-gray-50 p-2 rounded">
            <div class="font-medium">{{ selectedNeighborhood.name.toLocaleUpperCase() }} :${{
                selectedNeighborhood.deliveryFee.toLocaleString() }} </div>
        </div>

        <!-- Create Neighborhood Dialog -->
        <BaseDialog v-model="showCreateForm" title="Crear Nuevo Barrio" :icon="PlusIcon" size="md"
            :dismissible="!createLoading" z-class="z-[70]">
            <NeighborhoodForm :neighborhood="createFormData" :loading="createLoading" @submit="handleCreateNeighborhood"
                @cancel="!createLoading && (showCreateForm = false)" />
        </BaseDialog>
    </div>
</template>

<script setup lang="ts">
import { ref, computed, onBeforeUnmount, watch } from 'vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import NeighborhoodForm from '@/components/neighborhoods/NeighborhoodForm.vue'
import { useBranchesStore } from '@/store/branches'
import { useCustomersStore } from '@/store/customers'
import { useToast } from '@/composables/useToast'
import { MapPinIcon, PlusIcon } from '@heroicons/vue/24/outline'
import type { NeighborhoodFormData } from '@/types/customer'

import { useAuthStore } from '@/store/auth'

function toSelectOptions(items: Array<{ id: number; name: string; deliveryFee: number }>) {
    return items.map((n) => ({
        id: n.id,
        name: n.name,
        description: `Tarifa: $${n.deliveryFee.toLocaleString()}`,
    }))
}

interface Props {
    modelValue?: number | null
    required?: boolean
    error?: string
    branchId?: number | null
    allowCreate?: boolean
    forOrderAddress?: boolean
    assistanceConversationId?: number
}

const props = withDefaults(defineProps<Props>(), {
    required: false,
    branchId: null,
    allowCreate: true,
    forOrderAddress: false,
})

const emit = defineEmits<{
    'update:modelValue': [value: number | null]
    created: [deliveryFee: number]
}>()
const branchesStore = useBranchesStore()
const customersStore = useCustomersStore()
const { success, error: showError } = useToast()

// Reactive state
const authStore = useAuthStore()
const branchId = computed(() => props.branchId ?? authStore.branchId)
const selectedNeighborhoodId = ref<number | null>(null)
const showCreateForm = ref(false)
const createLoading = ref(false)
const createFormData = ref<NeighborhoodFormData | null>(null)
let creationScope = 0
watch([branchId, () => props.assistanceConversationId, () => props.allowCreate], () => {
    creationScope++
    showCreateForm.value = false
}, { flush: 'sync' })
onBeforeUnmount(() => { creationScope++ })

// Barrios: GET /customers/neighborhoods (todos los roles con sucursal). Fallback a sucursal cargada en branchesStore.
const neighborhoodOptions = computed(() => {
    const fromApi = customersStore.neighborhoods.filter(n => !branchId.value || n.branchId === branchId.value)
    if (fromApi.length > 0) {
        return toSelectOptions(fromApi)
    }

    const branchList = branchesStore.currentNeighborhoods
    if (!branchList?.length) return []

    return toSelectOptions(
        branchList.filter((n) => !branchId.value || n.branchId === branchId.value)
    )
})

const selectedNeighborhood = computed(() => {
    if (!selectedNeighborhoodId.value) return null
    const id = selectedNeighborhoodId.value
    const matches = (n: { id: number; branchId: number }) => n.id === id && (!branchId.value || n.branchId === branchId.value)
    const fromCustomers = customersStore.neighborhoods.find(matches)
    if (fromCustomers) return fromCustomers
    return branchesStore.currentNeighborhoods?.find(matches) ?? null
})

watch(branchId, (value) => {
    customersStore.ensureNeighborhoodsLoaded(value, props.forOrderAddress).catch((err) => {
            console.error('Error loading neighborhoods:', err)
            showError('Error de carga', 'No se pudieron cargar los barrios.')
    })
}, { immediate: true })

// Methods
const handleSelection = (value: number | null) => {
    selectedNeighborhoodId.value = value
    emit('update:modelValue', value)
}

const handleCreateRequest = (searchValue: string) => {
    if (!props.allowCreate || !branchId.value || createLoading.value) return
    createFormData.value = {
        name: searchValue,
        deliveryFee: 0
    }
    showCreateForm.value = true
}

const handleCreateNeighborhood = async (data: NeighborhoodFormData) => {
    const targetBranch = branchId.value
    if (!props.allowCreate || !targetBranch || createLoading.value || !showCreateForm.value) return
    const scope = creationScope
    try {
        createLoading.value = true
        const newNeighborhood = await customersStore.createNeighborhood({
            ...data,
            branchId: targetBranch,
            assistanceConversationId: props.assistanceConversationId,
        })
        if (scope !== creationScope) return

        if (branchesStore.current?.id === targetBranch && branchesStore.current.neighborhoods) {
            const exists = branchesStore.current.neighborhoods.some((n) => n.id === newNeighborhood.id)
            if (!exists) {
                branchesStore.current.neighborhoods.push({
                    id: newNeighborhood.id,
                    branchId: targetBranch,
                    name: newNeighborhood.name,
                    deliveryFee: newNeighborhood.deliveryFee,
                    createdAt: newNeighborhood.createdAt ?? '',
                    updatedAt: newNeighborhood.updatedAt ?? '',
                    totalCustomers: 0,
                    totalAddresses: 0,
                })
            }
        }

        showCreateForm.value = false
        handleSelection(newNeighborhood.id)
        emit('created', newNeighborhood.deliveryFee)
        success('Barrio Creado', 3000, `El barrio "${newNeighborhood.name}" ha sido creado correctamente.`)

    } catch (error) {
        if (scope === creationScope) {
            showError('Error al Crear', error instanceof Error ? error.message : 'No se pudo crear el barrio. Intenta nuevamente.')
        }
    } finally {
        createLoading.value = false
    }
}

// Watch for prop changes
watch(() => props.modelValue, (newValue) => {
    selectedNeighborhoodId.value = newValue || null
}, { immediate: true })




</script>
