<!-- src/components/CustomerForm.vue -->
<template>
    <form v-show="!inlineAddress || !showAddressModal" @submit.prevent="handleSubmit" class="space-y-6">
        <!-- Customer Information -->
        <div class="grid grid-cols-1 gap-4" :class="{ 'md:grid-cols-2': !inlineAddress }">


            <BaseInput v-model="form.name" label="Nombre Completo" placeholder="Ej: Liz, Juan Pérez..." required
                :error="errors.name" :maxlength="150" :minlength="3" @input="validateForm">
                <template #icon>
                    <UserIcon class="w-4 h-4" />
                </template>
            </BaseInput>

            <BaseInput v-model="form.phone1" label="Teléfono Principal" type="tel" placeholder="3001234567"
                :error="errors.phone1" :maxlength="10" @paste="handlePhonePaste('phone1', $event)"
                @input="normalizePhone('phone1'); validatePhone('phone1'); validateForm()">
                <template #icon>
                    <PhoneIcon class="w-4 h-4" />
                </template>
            </BaseInput>

            <BaseInput v-model="form.whatsAppUsername" label="Usuario de WhatsApp" placeholder="@usuario"
                :error="errors.whatsAppUsername" :maxlength="36"
                @input="normalizeUsername(); validateUsername(); validateForm()">
                <template #icon>
                    <AtSymbolIcon class="w-4 h-4" />
                </template>
            </BaseInput>
        </div>

        <slot name="phone-match" />
        <p class="-mt-4 text-xs text-gray-500">Indica al menos un teléfono principal o un usuario de WhatsApp.</p>

        <!-- Secondary Phone -->
        <div>
            <BaseInput v-model="form.phone2" label="Teléfono Secundario" type="tel" placeholder="3007654321"
                :error="errors.phone2" :maxlength="10" @paste="handlePhonePaste('phone2', $event)"
                @input="normalizePhone('phone2'); validatePhone('phone2'); validateForm()">
                <template #icon>
                    <PhoneIcon class="w-4 h-4" />
                </template>
            </BaseInput>
        </div>

        <!-- La sucursal se controla globalmente; no se puede sobrescribir desde el formulario. -->
        <div v-if="authStore.isSuperadmin">
            <p class="text-sm font-medium text-gray-700">Sucursal</p>
            <p class="mt-1 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
                {{ branchContext.selectedBranch?.name ?? 'Sin sucursal activa' }}
            </p>
        </div>

        <!-- Initial Address Section (only for new customers) -->
        <div v-if="!customer && form.branchId > 0" class="border-t border-gray-200 pt-6">
            <div class="flex items-center justify-between mb-4">
                <h3 class="text-sm font-medium text-gray-900">Dirección Inicial</h3>
                <BaseButton @click="openAddressModal" variant="secondary" size="sm" type="button">
                    <template #icon>
                        <MapPinIcon class="w-4 h-4" />
                    </template>
                    {{ inlineAddress && addressFormData.address && !form.initialAddress.address ? 'Retomar dirección inicial' : form.initialAddress.address ? 'Editar Dirección' : 'Agregar Dirección' }}
                </BaseButton>
            </div>

            <!-- Preview de dirección si existe -->
            <div v-if="form.initialAddress?.address" class="bg-gray-50 p-4 rounded-lg">
                <p class="text-sm text-gray-700">
                    <span class="font-medium">Dirección:</span> {{ form.initialAddress.address }}
                </p>
                <p v-if="form.initialAddress.additionalInfo" class="text-sm text-gray-500 mt-1">
                    {{ form.initialAddress.additionalInfo }}
                </p>
                <p class="text-sm text-gray-500 mt-1">
                    <span class="font-medium">Tarifa:</span> {{ formatCurrency(form.initialAddress.deliveryFee) }}
                </p>
            </div>

            <p v-else class="text-sm text-gray-400 italic">
                Sin dirección inicial — se puede agregar después desde el detalle del cliente
            </p>
        </div>

        <!-- Active Status (only for existing customers) -->
        <div v-if="customer" class="flex items-center">
            <input id="active" v-model="form.active" type="checkbox"
                class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded">
            <label for="active" class="ml-2 block text-sm text-gray-900">
                Cliente activo
            </label>
        </div>

        <!-- Debug info (remove in production) -->
        <div class="text-xs text-gray-500 bg-gray-100 p-2 rounded" v-if="false">
            <div>Form Valid: {{ isFormValid }}</div>
            <div>Name: "{{ form.name }}" ({{ form.name.trim().length }})</div>
            <div>Phone1: "{{ form.phone1 }}" ({{ form.phone1.trim().length }})</div>
            <div>BranchId: {{ form.branchId }} (Superadmin: {{ authStore.isSuperadmin }})</div>
            <div>Errors: {{ JSON.stringify(errors) }}</div>
            <div v-if="!customer">Address: {{ JSON.stringify(form.initialAddress) }}</div>
        </div>

        <!-- Form Actions -->
        <div class="flex justify-end space-x-3 pt-6 border-t border-gray-200">
            <BaseButton @click="$emit('cancel')" variant="secondary" type="button">
                Cancelar
            </BaseButton>

            <BaseButton v-if="!hideSubmit" type="submit" variant="primary" :loading="loading" :disabled="!isFormValid || verifyingPhone">
                {{ submitButtonText || (customer ? 'Actualizar' : 'Crear') + ' Cliente' }}
            </BaseButton>       
        </div>
    </form>

    <!-- Address Modal (Dual: Create or Edit) -->
    <component v-if="!inlineAddress || showAddressModal" :is="inlineAddress ? 'div' : BaseDialog"
        v-bind="inlineAddress ? {} : { modelValue: showAddressModal, title: 'Dirección Inicial', size: 'lg' }"
        @update:model-value="showAddressModal = $event">
        <div v-if="inlineAddress" class="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-semibold text-gray-900">Dirección inicial</h3>
            <BaseButton type="button" variant="ghost" size="sm" @click="closeAddressModal">Volver al cliente</BaseButton>
        </div>
        <CustomerAddressForm v-model="addressFormData" :branch-id="form.branchId"
            :default-service-branch-id="initialAddressBranchId ?? form.branchId" :allow-branch-selection="allowAddressBranchSelection"
            :for-order-address="forOrderAddress" :can-edit-delivery-fee="true" :submit-label="inlineAddress ? 'Guardar dirección' : undefined"
            @submit="handleAddressSubmit" @cancel="closeAddressModal" />
    </component>
</template>

<script setup lang="ts">
import { ref, reactive, computed, inject, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useAuthStore } from '@/store/auth'
import { useBranchContextStore } from '@/store/branchContext'
import { useCustomersStore } from '@/store/customers'
import type { Customer, CustomerCreationDraft, CustomerFormData } from '@/types/customer'
import { normalizeWhatsAppUsername } from '@/utils/whatsappIdentity'
import { orderSidebarFormKey } from '@/composables/useOrderEditor'
import { addressAdditionalInfoLimit, mergeWhatsAppAddressComplement, normalizeWhatsAppNeighborhood, type WhatsAppCustomerAddressPrefill } from '@/helpers/whatsappAddressComplement'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import CustomerAddressForm from '@/components/customers/address/CustomerAddressForm.vue'
import type { CustomerAddressFormData } from '@/types/customer'
import {
    UserIcon,
    PhoneIcon,
    AtSymbolIcon,
    MapPinIcon,
} from '@heroicons/vue/24/outline'

interface Props {
    customer?: Customer | null
    loading?: boolean
    canSelectBranch?: boolean
    allowAddressBranchSelection?: boolean
    initialPhone?: string
    initialName?: string
    verifyingPhone?: boolean
    hideSubmit?: boolean
    initialUsername?: string
    initialBranchId?: number
    initialAddressBranchId?: number
    forOrderAddress?: boolean
    inlineAddress?: boolean
    sidebarDraft?: CustomerCreationDraft
    /** Texto del botón de envío (ej. "Crear Cliente"). Si no se pasa, se usa "Actualizar"/"Crear" según haya customer. */
    submitButtonText?: string
}

const props = withDefaults(defineProps<Props>(), {
    loading: false,
    canSelectBranch: false,
    allowAddressBranchSelection: true,
    initialPhone: '',
    initialUsername: '',
    initialBranchId: 0,
    submitButtonText: ''
})

const emit = defineEmits<{
    submit: [data: CustomerFormData]
    cancel: []
    'phone-change': [value: string]
    'update:sidebar-draft': [draft: CustomerCreationDraft]
}>()

const authStore = useAuthStore()
const branchContext = useBranchContextStore()
const dirtyTrackingReady = ref(false)
const restoredDraft = props.sidebarDraft

const form = reactive({
    name: props.initialName ?? '',
    phone1: '',
    phone2: '',
    whatsAppUsername: '',
    branchId: branchContext.selectedBranchId ?? authStore.branchId ?? 0,
    active: true,
    initialAddress: {
        neighborhoodId: 0,
        address: '',
        additionalInfo: '',
        latitude: 0,
        longitude: 0,
        isPrimary: true,
        deliveryFee: 0,
        serviceBranchId: undefined as number | undefined
    }
})

// Address modal state
const showAddressModal = ref(restoredDraft?.editingAddress ?? false)
const addressFormData = ref<CustomerAddressFormData>(restoredDraft ? { ...restoredDraft.pendingAddress } : {
    neighborhoodId: 0,
    address: '',
    additionalInfo: '',
    latitude: undefined,
    longitude: undefined,
    isPrimary: true,
    deliveryFee: 0,
    serviceBranchId: undefined
})
const sidebarPanel = inject(orderSidebarFormKey, null)
const customerAddressPrefill = sidebarPanel?.customerAddressPrefill
const customersStore = useCustomersStore()
watch(() => addressFormData.value.additionalInfo ?? '', info => {
    if (sidebarPanel?.customerAddressInfo) sidebarPanel.customerAddressInfo.value = info
}, { immediate: true })

const errors = reactive({
    name: '',
    phone1: '',
    phone2: '',
    whatsAppUsername: '',
    branchId: '',
    initialAddress: {
        neighborhoodId: '',
        address: '',
        additionalInfo: '',
        latitude: '',
        longitude: ''
    }
} as {
    name: string;
    phone1: string;
    phone2: string;
    whatsAppUsername: string;
    branchId: string;
    initialAddress: {
        neighborhoodId: string;
        address: string;
        additionalInfo: string;
        latitude: string;
        longitude: string;
        deliveryFee: string;
    };
})


// Computed properties
// Branch ID is handled by CustomerAddressForm


const isFormValid = computed(() => {
    const basicValidation =
        form.name.trim() &&
        (form.phone1.trim() || form.whatsAppUsername.trim()) &&
        (authStore.isSuperadmin ? form.branchId > 0 : true) &&
        !errors.name &&
        !errors.phone1 &&
        !errors.phone2 &&
        !errors.whatsAppUsername &&
        !errors.branchId

    if (!props.customer) {
        // La dirección es opcional al crear cliente
        const addr = form.initialAddress
        const hasAddress = addr.address.trim().length > 0
        // Si se empezó a llenar la dirección, validar que esté completa
        if (hasAddress) {
            const addressValid =
                addr.neighborhoodId > 0 &&
                addr.address.trim().length >= 10 &&
                addr.latitude !== 0 &&
                addr.longitude !== 0 &&
                addr.deliveryFee >= 0
            return !!basicValidation && addressValid
        }
    }

    return basicValidation
})

// Validation methods
const validatePhone = (field: 'phone1' | 'phone2') => {
    const phone = form[field].trim()

    // If phone exists, validate format
    if (phone && !/^[36]\d{9}$/.test(phone)) {
        errors[field] = 'Debe ser un número válido (10 dígitos, celular con 3 o fijo con 6)'
        return
    }

    errors[field] = ''
}

const normalizeUsername = () => {
    form.whatsAppUsername = normalizeWhatsAppUsername(form.whatsAppUsername)
}

const validateUsername = () => {
    const username = form.whatsAppUsername.trim()
    const handle = username.replace(/^@/, '')
    if (username && (handle.length < 3 || handle.length > 35 || !/[a-z]/.test(handle) || !/^[a-z0-9_][a-z0-9._]*[a-z0-9_]$/.test(handle))) {
        errors.whatsAppUsername = 'Usa entre 3 y 35 caracteres: letras, números, punto o guion bajo'
        return
    }
    if (username.includes('..')) {
        errors.whatsAppUsername = 'El usuario no puede contener puntos consecutivos'
        return
    }
    errors.whatsAppUsername = ''
}

const normalizePhone = (field: 'phone1' | 'phone2') => {
    form[field] = form[field].replace(/\D/g, '').slice(0, 10)
}

const handlePhonePaste = (field: 'phone1' | 'phone2', event: ClipboardEvent) => {
    event.preventDefault()
    const pasted = event.clipboardData?.getData('text') ?? ''
    const clean = pasted.replace(/\D/g, '').slice(0, 10)

    const input = event.target as HTMLInputElement
    const start = input.selectionStart ?? form[field].length
    const end = input.selectionEnd ?? form[field].length

    const newValue = form[field].slice(0, start) + clean + form[field].slice(end)
    form[field] = newValue.slice(0, 10)
    validatePhone(field)
    validateForm()
}

const validateBranch = () => {
    // Only validate branch for superadmin users
    if (authStore.isSuperadmin && form.branchId <= 0) {
        errors.branchId = 'Selecciona una sucursal'
        return
    }
    errors.branchId = ''
}

// Address modal methods
const openAddressModal = () => {
    if (props.inlineAddress) {
        showAddressModal.value = true
        return
    }
    // Si ya existe una dirección, prellenar el formulario
    if (form.initialAddress?.address) {
        addressFormData.value = { ...form.initialAddress }
    } else {
        // Reset al abrir para crear nueva
        addressFormData.value = {
            neighborhoodId: 0,
            address: '',
            additionalInfo: '',
            latitude: undefined,
            longitude: undefined,
            isPrimary: true,
            deliveryFee: 0,
            serviceBranchId: undefined
        }
    }
    showAddressModal.value = true
}

const closeAddressModal = () => {
    showAddressModal.value = false
}

async function applyCustomerAddress(prefill?: WhatsAppCustomerAddressPrefill | null) {
    if (!prefill || props.customer || !customerAddressPrefill) return
    customerAddressPrefill.value = null
    openAddressModal()
    const previous = addressFormData.value
    const info = previous.additionalInfo ?? ''
    const additionalInfo = prefill.complement ? mergeWhatsAppAddressComplement(info, prefill.complement) : info
    if (prefill.complement && additionalInfo.length > addressAdditionalInfoLimit) return
    const candidate = prefill.address
    if (!candidate || prefill.complement && previous.address.trim()) {
        addressFormData.value = { ...previous, additionalInfo }
        return
    }
    if (candidate.recipient && (!form.name.trim() || form.name === props.initialName)) form.name = candidate.recipient
    const branch = previous.serviceBranchId ?? props.initialAddressBranchId ?? form.branchId
    const sameStreet = previous.address.trim() === candidate.address
    const address = {
        ...previous,
        additionalInfo,
        address: candidate.address,
        neighborhoodId: sameStreet ? previous.neighborhoodId : 0,
        deliveryFee: sameStreet ? previous.deliveryFee : 0,
        latitude: sameStreet ? previous.latitude : undefined,
        longitude: sameStreet ? previous.longitude : undefined
    }
    addressFormData.value = address
    if (!candidate.neighborhood || branch <= 0) return
    try {
        await customersStore.ensureNeighborhoodsLoaded(branch, props.forOrderAddress)
        const current = addressFormData.value
        if (current.address !== address.address || current.neighborhoodId !== address.neighborhoodId
            || (current.serviceBranchId ?? props.initialAddressBranchId ?? form.branchId) !== branch) return
        const expected = normalizeWhatsAppNeighborhood(candidate.neighborhood)
        const matches = customersStore.neighborhoods.filter(item =>
            item.branchId === branch && normalizeWhatsAppNeighborhood(item.name) === expected)
        if (matches.length === 1) {
            const neighborhood = matches[0]!
            addressFormData.value = { ...current, neighborhoodId: neighborhood.id, deliveryFee: neighborhood.deliveryFee }
        }
    } catch {}
}

const handleAddressSubmit = (data: CustomerAddressFormData) => {
    // Actualizar la dirección inicial en el formulario
    form.initialAddress = {
        neighborhoodId: data.neighborhoodId,
        address: data.address,
        additionalInfo: data.additionalInfo || '',
        latitude: data.latitude || 0,
        longitude: data.longitude || 0,
        isPrimary: data.isPrimary,
        deliveryFee: data.deliveryFee,
        serviceBranchId: data.serviceBranchId
    }
    closeAddressModal()
}

// Helper para formatear moneda
const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('es-CO', {
        style: 'currency',
        currency: 'COP',
        minimumFractionDigits: 0
    }).format(value)
}

const validateForm = () => {
    // Validate name
    const name = form.name.trim()
    if (!name) {
        errors.name = 'El nombre es requerido'
    } else if (!/^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]+$/.test(name)) {
        errors.name = 'Usa solo letras y espacios en el nombre. Quita los números, símbolos o emojis.'
    } else if (name.length < 3) {
        errors.name = 'El nombre debe tener al menos 3 caracteres'
    } else if (name.length > 150) {
        errors.name = 'El nombre no puede tener más de 150 caracteres'
    } else {
        errors.name = ''
    }

    // Validate phones
    validatePhone('phone1')
    validateUsername()
    if (!form.phone1.trim() && !form.whatsAppUsername.trim()) {
        errors.phone1 = 'Indica un teléfono o un usuario de WhatsApp'
    }
    if (form.phone2) {
        if (!form.phone1.trim()) errors.phone2 = 'El teléfono secundario requiere un teléfono principal'
        else validatePhone('phone2')
    } else {
        errors.phone2 = ''
    }

    // Validate branch
    validateBranch()

    // Address validation is handled by CustomerAddressForm
}

const handleSubmit = () => {
    if (props.hideSubmit || props.verifyingPhone || props.loading) return
    validateForm()

    if (!isFormValid.value) {
        return
    }

    const formData: CustomerFormData = {
        name: form.name.trim(),
        phone1: form.phone1.trim() || undefined,
        phone2: form.phone2.trim() || undefined,
        whatsAppUsername: form.whatsAppUsername.trim() || undefined,
        branchId: form.branchId,
        active: form.active,
        initialAddress: !props.customer && form.initialAddress.address.trim().length > 0
            ? form.initialAddress
            : undefined
    }

    if (!props.inlineAddress) branchContext.markDirty('customer-form', false)
    emit('submit', formData)
}

watch(
    form,
    () => {
        if (dirtyTrackingReady.value && !props.inlineAddress) branchContext.markDirty('customer-form', true)
    },
    { deep: true },
)
watch([form, addressFormData, showAddressModal], () => {
    if (!props.inlineAddress || !dirtyTrackingReady.value) return
    emit('update:sidebar-draft', {
        customer: { ...form, initialAddress: { ...form.initialAddress } },
        pendingAddress: { ...addressFormData.value },
        editingAddress: showAddressModal.value,
    })
}, { deep: true })
watch(() => form.phone1, phone => emit('phone-change', phone), { immediate: true })

// Watch for customer prop changes to populate form
watch(() => props.customer, (newCustomer) => {
    if (newCustomer) {
        form.name = newCustomer.name
        form.phone1 = newCustomer.phone1 || ''
        form.phone2 = newCustomer.phone2 || ''
        form.whatsAppUsername = newCustomer.whatsAppUsername || ''
        form.branchId = newCustomer.branchId
        form.active = newCustomer.active
    } else if (restoredDraft) {
        const saved = restoredDraft.customer
        Object.assign(form, {
            ...saved,
            phone1: saved.phone1 ?? '',
            phone2: saved.phone2 ?? '',
            whatsAppUsername: saved.whatsAppUsername ?? '',
            initialAddress: { ...form.initialAddress, ...saved.initialAddress },
        })
    } else {
        // Reset form for new customer
        form.name = props.initialName ?? ''
        form.phone1 = ''
        form.phone2 = ''
        form.whatsAppUsername = ''
        form.branchId = 0
        form.active = true
        form.initialAddress = {
            neighborhoodId: 0,
            address: '',
            additionalInfo: '',
            latitude: 0,
            longitude: 0,
            isPrimary: true,
            deliveryFee: 0,
            serviceBranchId: undefined
        }
    }

    // Clear errors
    errors.name = ''
    errors.phone1 = ''
    errors.phone2 = ''
    errors.whatsAppUsername = ''
    errors.branchId = ''
    // Address errors are handled by CustomerAddressForm
}, { immediate: true })

watch(() => props.initialAddressBranchId, (branchId, previousBranchId) => {
    if (!props.inlineAddress || props.allowAddressBranchSelection || !branchId) return
    const pending = addressFormData.value
    const initial = form.initialAddress
    const serviceBranch = pending.serviceBranchId ?? initial.serviceBranchId ?? previousBranchId
    if (serviceBranch == null || serviceBranch === branchId) return

    addressFormData.value = { ...pending, neighborhoodId: 0, deliveryFee: 0, serviceBranchId: branchId }
    if (initial.address) {
        form.initialAddress = { ...initial, address: '', neighborhoodId: 0, deliveryFee: 0, serviceBranchId: branchId }
        showAddressModal.value = true
    }
}, { immediate: true })

watch(
    () => [props.initialPhone, props.initialUsername, props.initialBranchId] as const,
    ([phone, username, branchId]) => {
        if (props.customer) return
        form.phone1 = phone || ''
        form.whatsAppUsername = normalizeWhatsAppUsername(username)
        if (branchId > 0) form.branchId = branchId
        validateForm()
    },
)

watch(() => customerAddressPrefill?.value, applyCustomerAddress, { immediate: true, flush: 'post' })

// Load data on mount
onMounted(async () => {
    try {
        if (restoredDraft) {
            validateForm()
        } else if (props.initialBranchId > 0) {
            form.branchId = props.initialBranchId
        } else if (authStore.isSuperadmin) {
            form.branchId = branchContext.selectedBranchId ?? 0
        } else if (authStore.branchId) {
            form.branchId = authStore.branchId
        }

        // Pre-poblar teléfono si se proporciona para nuevo cliente
        if (!restoredDraft && !props.customer && props.initialPhone) {
            form.phone1 = props.initialPhone
        }
        if (!restoredDraft && !props.customer && props.initialUsername) {
            form.whatsAppUsername = props.initialUsername
        }
        await nextTick()
        dirtyTrackingReady.value = true
    } catch (error) {
        console.error('Error loading form data:', error)
    }
})

onBeforeUnmount(() => {
    if (!props.inlineAddress) branchContext.markDirty('customer-form', false)
})


</script>
