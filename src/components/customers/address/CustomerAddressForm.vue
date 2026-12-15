<!-- src/components/CustomerAddressForm.vue -->
<template>
    <form @submit.prevent="handleSubmit" class="space-y-6">
        <div v-if="canSelectServiceBranch && alternativeBranches.length" class="rounded-lg border border-gray-200 bg-gray-50 p-3">
            <label class="flex cursor-pointer items-center gap-2 text-sm font-medium text-gray-700">
                <input v-model="useAlternativeBranch" type="checkbox"
                    class="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500" />
                Atender desde otra sucursal
            </label>

            <BaseSelect v-if="useAlternativeBranch && alternativeBranches.length > 1"
                v-model="selectedServiceBranchId" class="mt-3"
                :options="alternativeBranches" label="Sucursal que atenderá esta dirección"
                placeholder="Selecciona una sucursal" value-key="id" display-key="name" required />

            <p v-else-if="useAlternativeBranch && selectedServiceBranch" class="mt-3 text-sm text-gray-600">
                Se atenderá desde <span class="font-medium text-gray-900">{{ selectedServiceBranch.name }}</span>.
            </p>
        </div>

        <!-- Step 1: Neighborhood Selection -->
        <NeighborhoodSearch v-if="effectiveServiceBranchId" v-model="localForm.neighborhoodId"
            :required="true" :error="errors.neighborhoodId"
            :branch-id="effectiveServiceBranchId" :for-order-address="canUseCrossBranchNeighborhoods"
            :allow-create="effectiveServiceBranchId === sessionBranchId || assistanceConversationId != null"
            :assistance-conversation-id="assistanceConversationId"
            @update:model-value="validateNeighborhood" @created="applyCreatedNeighborhood" />
        <p v-else-if="useAlternativeBranch" class="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-700">
            Selecciona primero la sucursal que atenderá el pedido para consultar sus barrios.
        </p>

        <!-- Step 2: Address Input -->
        <div v-if="localForm.neighborhoodId > 0">
            <BaseInput v-model="localForm.address" label="Dirección" placeholder="Ej: Calle 10 #20-30" required
                :error="errors.address" :maxlength="200" :minlength="10" @blur="handleAddressBlur"
                @enter="handleAddressBlur">
                <template #icon>
                    <HomeIcon class="w-4 h-4" />
                </template>
            </BaseInput>

            <BaseInput v-model="localForm.additionalInfo" label="Información Adicional"
                placeholder="Ej: Apto 202, Torre A, Frente al parque" :error="errors.additionalInfo" :maxlength="100">
                <template #icon>
                    <InformationCircleIcon class="w-4 h-4" />
                </template>
            </BaseInput>

            <button
                v-if="showChangeCoordsLink"
                type="button"
                class="text-sm font-medium text-emerald-700 hover:text-emerald-800 underline underline-offset-2 text-left"
                @click="openChangeCoordinates"
            >
                Cambiar coordenadas en el mapa
            </button>

            <BaseInput
                v-if="props.canEditDeliveryFee !== false"
                v-model="localForm.deliveryFee"
                label="Tarifa de Domicilio"
                type="number"
                :min="0"
                :step="100"
                placeholder="5000"
                required
                :error="errors.deliveryFee"
            >
                <template #icon>
                    <CurrencyDollarIcon class="w-4 h-4" />
                </template>
            </BaseInput>

        </div>

        <!-- Step 3: Google Maps Selector -->
        <div v-if="localForm.address.trim() && showMapsSelector">
            <GoogleMapsSelector v-model="selectedLocation" :error="errors.latitude || errors.longitude"
                :initial-address="localForm.address" @location-confirmed="handleLocationConfirmed"
                :route-origin="routeOrigin"
                :key="`maps-${props.addressId || 'new'}`" />
        </div>

        <!-- Primary Address Checkbox -->
        <div class="flex items-center">
            <input :id="primaryAddressId" v-model="localForm.isPrimary" type="checkbox"
                class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded" />
            <label :for="primaryAddressId" class="ml-2 block text-sm text-gray-900">
                Marcar como dirección principal
            </label>
        </div>

        <!-- Form Actions -->
        <div class="flex justify-end space-x-3 pt-6 border-t border-gray-200">
            <BaseButton v-if="props.addressId" @click="$emit('cancel')" variant="secondary" type="button">
                Cancelar
            </BaseButton>

            <BaseButton type="submit" variant="primary" :loading="loading" :disabled="loading || !isFormValid">
                {{ props.submitLabel ?? (props.addressId ? 'Actualizar Dirección' : 'Crear Dirección') }}
            </BaseButton>
        </div>
    </form>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, useId, inject } from "vue"
import { orderSidebarFormKey } from "@/composables/useOrderEditor"
import { useCustomersStore } from "@/store/customers"
import { useBranchesStore } from "@/store/branches"
import { useAuthStore } from "@/store/auth"
import { useBranchContextStore } from "@/store/branchContext"
import { useToast } from "@/composables/useToast"
import { branchApi } from "@/services/MainAPI/branchApi"
import type { CustomerAddressFormData } from "@/types/customer"
import BaseInput from "@/components/ui/BaseInput.vue"
import BaseButton from "@/components/ui/BaseButton.vue"
import BaseSelect from "@/components/ui/BaseSelect.vue"
import GoogleMapsSelector, { type RouteOrigin } from "@/components/ui/GoogleMapsSelector.vue"
import NeighborhoodSearch from "@/components/neighborhoods/NeighborhoodSearch.vue"
import {
    HomeIcon,
    InformationCircleIcon,
    CurrencyDollarIcon,
} from "@heroicons/vue/24/outline"





interface Props {
    addressId?: number
    modelValue: CustomerAddressFormData
    /** Si false, oculta / deshabilita la tarifa (domiciliario no la edita). */
    canEditDeliveryFee?: boolean
    /** Absorbidos desde padres (p. ej. CustomerAddressesList). */
    loading?: boolean
    customerId?: number
    branchId?: number
    defaultServiceBranchId?: number
    allowBranchSelection?: boolean
    forOrderAddress?: boolean
    submitLabel?: string
}

const props = defineProps<Props>()
const primaryAddressId = useId()
const sidebarPanel = inject(orderSidebarFormKey, null)

const emit = defineEmits<{
    submit: [data: CustomerAddressFormData]
    cancel: []
    "update:modelValue": [data: CustomerAddressFormData]
}>()

const customersStore = useCustomersStore()
const { error: showError } = useToast()
const branchesStore = useBranchesStore()
const authStore = useAuthStore()
const branchContext = useBranchContextStore()
const defaultServiceBranchId = computed(() =>
    props.defaultServiceBranchId
    ?? branchContext.selectedBranchId
    ?? authStore.branchId
    ?? props.branchId
    ?? null,
)
const canSelectServiceBranch = computed(() => props.allowBranchSelection === true && !props.addressId)
const canUseCrossBranchNeighborhoods = computed(() => props.forOrderAddress === true || canSelectServiceBranch.value)
const sessionBranchId = computed(() => branchContext.selectedBranchId ?? authStore.branchId ?? null)
const branchOptions = ref<Array<{ id: number; name: string }>>([])
const initialServiceBranchId = props.modelValue.serviceBranchId
const useAlternativeBranch = ref(Boolean(
    canSelectServiceBranch.value
    && initialServiceBranchId
    && initialServiceBranchId !== defaultServiceBranchId.value,
))
const selectedServiceBranchId = ref<number | null>(useAlternativeBranch.value ? initialServiceBranchId! : null)
const alternativeBranches = computed(() =>
    branchOptions.value.filter(branch => branch.id !== defaultServiceBranchId.value),
)
const selectedServiceBranch = computed(() =>
    alternativeBranches.value.find(branch => branch.id === selectedServiceBranchId.value) ?? null,
)
const effectiveServiceBranchId = computed(() =>
    useAlternativeBranch.value
        ? selectedServiceBranchId.value
        : defaultServiceBranchId.value,
)

const assistanceConversationId = computed(() => {
    const assistance = sidebarPanel?.neighborhoodAssistance?.value
    return assistance && assistance.branchId === effectiveServiceBranchId.value && effectiveServiceBranchId.value !== sessionBranchId.value
        ? assistance.conversationId : undefined
})

// Proxy local state with v-model
const localForm = reactive({
    ...props.modelValue,
    additionalInfo: props.modelValue.additionalInfo ?? '',
    serviceBranchId: props.modelValue.serviceBranchId ?? effectiveServiceBranchId.value ?? undefined,
})

const loadBranchOptions = async () => {
    if (!canSelectServiceBranch.value) return
    const response = await branchApi.getBranchOptions()
    branchOptions.value = response.data ?? []
}

watch(
    () => props.modelValue,
    (newVal) => {
        Object.assign(localForm, {
            ...newVal,
            additionalInfo: newVal.additionalInfo ?? '',
            serviceBranchId: newVal.serviceBranchId ?? defaultServiceBranchId.value ?? undefined,
        })
        if (canSelectServiceBranch.value && branchOptions.value.length) {
            const requestedBranchId = newVal.serviceBranchId
            // Al haber varias alternativas, marcar el checkbox crea un estado válido
            // pero todavía incompleto. El eco del v-model no debe cancelar esa intención
            // mientras el usuario está eligiendo la sucursal.
            if (useAlternativeBranch.value && selectedServiceBranchId.value == null) return
            const useAlternative = Boolean(
                requestedBranchId
                && requestedBranchId !== defaultServiceBranchId.value
                && branchOptions.value.some(branch => branch.id === requestedBranchId),
            )
            useAlternativeBranch.value = useAlternative
            selectedServiceBranchId.value = useAlternative ? requestedBranchId! : null
        }
    },
    { deep: true }
)

watch(
    localForm,
    (val) => {
        emit("update:modelValue", { ...val })
    },
    { deep: true }
)

const errors = reactive({
    neighborhoodId: "",
    address: "",
    additionalInfo: "",
    latitude: "",
    longitude: "",
    deliveryFee: "",
})

const validCoordinate = (value: unknown, min: number, max: number): value is number =>
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max

const { latitude, longitude } = props.modelValue
const selectedLocation = ref<{ lat: number; lng: number } | null>(
    !props.addressId && validCoordinate(latitude, -90, 90) && validCoordinate(longitude, -180, 180)
        && (latitude !== 0 || longitude !== 0)
        ? { lat: latitude, lng: longitude }
        : null,
)
const routeOrigin = ref<RouteOrigin | null | undefined>(undefined)
const showMapsSelector = ref(selectedLocation.value !== null)
const isLocationConfirmed = ref(false)
let routeOriginRequestId = 0

const buildRouteOrigin = (
    label: string | null | undefined,
    latitude: unknown,
    longitude: unknown
): RouteOrigin | null => {
    if (
        !validCoordinate(latitude, -90, 90) ||
        !validCoordinate(longitude, -180, 180) ||
        (latitude === 0 && longitude === 0)
    ) {
        return null
    }
    return {
        label: label?.trim() || "la sucursal",
        lat: latitude,
        lng: longitude,
    }
}

const resolveRouteOrigin = async () => {
    const requestId = ++routeOriginRequestId
    routeOrigin.value = undefined
    // El origen del recorrido siempre es la sucursal activa del POS.
    // props.branchId puede ser la sucursal histórica del cliente y no debe afectar el cálculo.
    const branchId = effectiveServiceBranchId.value
    if (!branchId) {
        routeOrigin.value = null
        return
    }

    if (authStore.user?.branchId === branchId) {
        const sessionOrigin = buildRouteOrigin(
            authStore.user.branchName,
            authStore.user.branchLatitude,
            authStore.user.branchLongitude
        )
        if (sessionOrigin) {
            routeOrigin.value = sessionOrigin
            return
        }
    }

    const loadedBranch =
        (branchesStore.current?.id === branchId ? branchesStore.current : null) ??
        branchesStore.list?.items?.find((branch) => branch.id === branchId)
    const loadedOrigin = loadedBranch
        ? buildRouteOrigin(loadedBranch.name, loadedBranch.latitude, loadedBranch.longitude)
        : null
    if (loadedOrigin) {
        routeOrigin.value = loadedOrigin
        return
    }

    try {
        const response = await branchApi.getBranchById(branchId, canUseCrossBranchNeighborhoods.value)
        if (requestId !== routeOriginRequestId) return
        routeOrigin.value = buildRouteOrigin(
            response.data.name,
            response.data.latitude,
            response.data.longitude
        )
    } catch (error) {
        if (requestId !== routeOriginRequestId) return
        console.warn("Error loading branch coordinates for route preview:", error)
        routeOrigin.value = null
    }
}

watch(
    () => [
        effectiveServiceBranchId.value,
        authStore.user?.branchLatitude,
        authStore.user?.branchLongitude,
    ],
    () => {
        void resolveRouteOrigin()
    },
    { immediate: true }
)

/** Texto de dirección tal como vino del servidor (edición). */
const baselineAddress = ref('')
/** Coordenadas guardadas al cargar (edición). */
const baselineLat = ref(0)
const baselineLng = ref(0)
/** True si al cargar ya había lat/lng válidos (no mostrar mapa hasta que cambie la calle o el usuario pida ajuste). */
const hasSavedCoordinates = ref(false)

const normAddr = (s: string) => s.trim()

const showChangeCoordsLink = computed(
    () =>
        Boolean(props.addressId) &&
        hasSavedCoordinates.value &&
        !showMapsSelector.value &&
        localForm.neighborhoodId > 0
)

function restoreBaselineCoords() {
    localForm.latitude = baselineLat.value
    localForm.longitude = baselineLng.value
    if (baselineLat.value !== 0 && baselineLng.value !== 0) {
        selectedLocation.value = { lat: baselineLat.value, lng: baselineLng.value }
        isLocationConfirmed.value = true
    } else {
        selectedLocation.value = null
        isLocationConfirmed.value = false
    }
}

function clearCoordsForRemap() {
    localForm.latitude = 0
    localForm.longitude = 0
    selectedLocation.value = null
    isLocationConfirmed.value = false
}

function openChangeCoordinates() {
    showMapsSelector.value = true
}

const isFormValid = computed(() => {
    const feeOk = props.canEditDeliveryFee === false ? true : Number(localForm.deliveryFee) >= 0
    return (
        localForm.neighborhoodId > 0 &&
        effectiveServiceBranchId.value != null &&
        localForm.address.trim() &&
        localForm.latitude !== 0 &&
        localForm.longitude !== 0 &&
        feeOk &&
        !errors.neighborhoodId &&
        !errors.address &&
        !errors.latitude &&
        !errors.longitude &&
        !errors.deliveryFee
    )
})

// Validation
const applyCreatedNeighborhood = (deliveryFee: number) => {
    if (!props.addressId) localForm.deliveryFee = deliveryFee
}

const validateNeighborhood = () => {
    if (!localForm.neighborhoodId) {
        errors.neighborhoodId = "Selecciona un barrio"
        return
    }
    // Al CREAR: solo pre-llenar deliveryFee si está en 0 (primera vez). No sobrescribir si el usuario ya lo modificó.
    // Al editar: nunca sobrescribir.
    if (!props.addressId && Number(localForm.deliveryFee) === 0) {
        const id = localForm.neighborhoodId
        const n =
            customersStore.neighborhoods.find((x) => x.id === id) ??
            branchesStore.currentNeighborhoods?.find((x) => x.id === id)
        localForm.deliveryFee = n?.deliveryFee ?? 0
    }
    errors.neighborhoodId = ""
}

const validateForm = () => {
    validateNeighborhood()

    if (!localForm.address.trim()) {
        errors.address = "La dirección es requerida"
    } else if (localForm.address.length < 10) {
        errors.address = "La dirección debe ser más específica (mínimo 10 caracteres)"
    } else if (localForm.address.length > 200) {
        errors.address = "La dirección no puede tener más de 200 caracteres"
    } else {
        errors.address = ""
    }

    if (localForm.additionalInfo && localForm.additionalInfo.length > 100) {
        errors.additionalInfo =
            "La información adicional no puede tener más de 100 caracteres"
    } else {
        errors.additionalInfo = ""
    }

    if (localForm.latitude === 0) {
        errors.latitude = "La latitud es requerida"
    } else if (localForm.latitude && (localForm.latitude < -90 || localForm.latitude > 90)) {
        errors.latitude = "La latitud debe estar entre -90 y 90"
    } else {
        errors.latitude = ""
    }

    if (localForm.longitude === 0) {
        errors.longitude = "La longitud es requerida"
    } else if (localForm.longitude && (localForm.longitude < -180 || localForm.longitude > 180)) {
        errors.longitude = "La longitud debe estar entre -180 y 180"
    } else {
        errors.longitude = ""
    }

    if (props.canEditDeliveryFee === false) {
        errors.deliveryFee = ""
    } else {
        const feeNum = Number(localForm.deliveryFee)
        if (Number.isNaN(feeNum) || feeNum < 0) {
            errors.deliveryFee = "La tarifa de domicilio no es válida"
        } else {
            errors.deliveryFee = ""
        }
    }
}

const handleSubmit = () => {

    validateForm()
    if (!isFormValid.value) return

    emit("submit", {
        ...localForm,
        serviceBranchId: effectiveServiceBranchId.value ?? undefined,
    })
}

// Watch for location changes
watch(selectedLocation, (newLocation) => {
    if (newLocation) {
        localForm.latitude = newLocation.lat
        localForm.longitude = newLocation.lng
    }
})

const handleLocationConfirmed = () => {
    isLocationConfirmed.value = true
    errors.latitude = ""
    errors.longitude = ""
}



const handleAddressBlur = () => {
    if (!normAddr(localForm.address)) return

    // Crear dirección nueva: mismo comportamiento que antes (mostrar mapa al salir del campo).
    if (!props.addressId) {
        showMapsSelector.value = true
        return
    }

    // Editar: con coordenadas guardadas solo mapa si la línea de dirección ya no coincide con la original.
    if (hasSavedCoordinates.value) {
        if (normAddr(localForm.address) === normAddr(baselineAddress.value)) {
            showMapsSelector.value = false
            restoreBaselineCoords()
        } else {
            showMapsSelector.value = true
            clearCoordsForRemap()
        }
        return
    }

    // Editar sin coordenadas previas: requiere mapa al completar la dirección.
    showMapsSelector.value = true
}

// Load neighborhoods and address if editing
onMounted(async () => {
    try {
        await loadBranchOptions()
        const requestedServiceBranchId = props.modelValue.serviceBranchId
        if (
            requestedServiceBranchId
            && requestedServiceBranchId !== defaultServiceBranchId.value
            && branchOptions.value.some(branch => branch.id === requestedServiceBranchId)
        ) {
            selectedServiceBranchId.value = requestedServiceBranchId
            useAlternativeBranch.value = true
        } else if (useAlternativeBranch.value) {
            useAlternativeBranch.value = false
            selectedServiceBranchId.value = null
        }

        // Load address data if editing
        if (props.addressId) {
            try {
                const address = await customersStore.fetchAddressById(props.addressId)
                if (address) {
                    const branchService = address.branchServices?.find((service) => service.branchId === props.branchId)
                    localForm.neighborhoodId = branchService?.neighborhoodId ?? address.neighborhoodId
                    localForm.address = address.address
                    localForm.additionalInfo = address.additionalInfo ?? ''
                    localForm.latitude = address.latitude ?? 0
                    localForm.longitude = address.longitude ?? 0
                    localForm.deliveryFee = branchService?.deliveryFee ?? address.deliveryFee
                    localForm.isPrimary = address.isPrimary

                    baselineAddress.value = normAddr(address.address)
                    baselineLat.value = address.latitude ?? 0
                    baselineLng.value = address.longitude ?? 0
                    const latOk = baselineLat.value !== 0 && !Number.isNaN(baselineLat.value)
                    const lngOk = baselineLng.value !== 0 && !Number.isNaN(baselineLng.value)
                    hasSavedCoordinates.value = latOk && lngOk

                    if (hasSavedCoordinates.value) {
                        selectedLocation.value = {
                            lat: baselineLat.value,
                            lng: baselineLng.value
                        }
                        showMapsSelector.value = false
                        isLocationConfirmed.value = true
                    } else {
                        selectedLocation.value = null
                        showMapsSelector.value = false
                        isLocationConfirmed.value = false
                    }
                }
            } catch (error) {
                console.error("Error loading address:", error)
                showError("Error de Carga", "No se pudo cargar la dirección.")
            }
        }

        // NeighborhoodSearch loads the neighborhoods when the operational branch changes.

    } catch (error) {
        console.error("Error loading neighborhoods:", error)
        showError("Error de Carga", "No se pudieron cargar los barrios disponibles.")
    }
})

watch(effectiveServiceBranchId, (branchId, previousBranchId) => {
    if (branchId === previousBranchId) return
    localForm.neighborhoodId = 0
    localForm.deliveryFee = 0
    errors.neighborhoodId = ""
    if (!branchId) return

    // Solo publicar una sucursal remota cuando la selección ya está resuelta.
    // En el estado intermedio (varias alternativas, ninguna elegida) conservamos
    // el valor anterior para que el padre no desmonte el flujo remoto.
    localForm.serviceBranchId = branchId
})

watch(useAlternativeBranch, enabled => {
    if (enabled) {
        if (alternativeBranches.value.length === 1) {
            selectedServiceBranchId.value = alternativeBranches.value[0].id
        } else if (!alternativeBranches.value.some(branch => branch.id === selectedServiceBranchId.value)) {
            selectedServiceBranchId.value = null
        }
        return
    }
    selectedServiceBranchId.value = null
})
</script>
