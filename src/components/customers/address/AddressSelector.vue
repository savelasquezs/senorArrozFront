<template>
    <div class="address-selector" :class="{ 'address-selector--compact': compact }">
        <div v-if="errorMessage" class="mb-3 p-3 bg-red-50 border border-red-200 rounded-lg">
            <p class="text-sm text-red-600">{{ errorMessage }}</p>
        </div>

        <div class="space-y-3">
            <p v-if="waitingForBranch" class="text-sm text-gray-500">Selecciona la sucursal para elegir la dirección y consultar su tarifa.</p>

            <div v-else-if="isLoading" class="text-center py-4">
                <BaseLoading text="Cargando direcciones..." size="sm" />
            </div>

            <div v-else-if="!customerId" class="text-center py-4 border-2 border-dashed border-gray-300 rounded-lg">
                <MapPinIcon class="mx-auto h-8 w-8 text-gray-400 mb-2" />
                <p class="text-sm text-gray-500">Selecciona un cliente para ver sus direcciones</p>
            </div>

            <div v-else-if="customerAddresses.length === 0"
                class="text-center py-4 border-2 border-dashed border-gray-300 rounded-lg">
                <MapPinIcon class="mx-auto h-8 w-8 text-gray-400 mb-2" />
                <p class="text-sm text-gray-500 mb-3">Este cliente no tiene direcciones registradas</p>
                <BaseButton @click="showCreateAddress" variant="primary" size="sm">
                    <PlusIcon class="w-4 h-4 mr-2" />
                    {{ inlineCreateLabel || 'Crear Dirección' }}
                </BaseButton>
            </div>

            <div v-else class="space-y-2">
                <div v-if="selectedAddress && !showAddressSelection"
                    class="selected-address border border-green-200 rounded-lg" :class="compact ? 'bg-emerald-50/50 p-2.5' : 'p-3 bg-green-50'">
                    <div class="flex min-w-0 items-center gap-2">
                        <BaseButton v-if="customerAddresses.length > 1" @click="showAddressSelection = true" variant="ghost" size="sm" icon-only
                            aria-label="Cambiar dirección" title="Cambiar dirección">
                            <ArrowsRightLeftIcon class="h-4 w-4 shrink-0" />
                        </BaseButton>
                        <button ref="selectedAddressButton" type="button" class="min-w-0 flex-1 truncate text-left text-sm font-medium text-gray-900 underline-offset-2 hover:text-emerald-800 hover:underline focus-visible:outline-emerald-600"
                            :title="[selectedAddress.address, selectedAddress.additionalInfo].filter(Boolean).join(' · ')" aria-label="Editar dirección"
                            @click="editAddress(selectedAddress)">{{ selectedAddress.address }}<span v-if="selectedAddress.additionalInfo"> · {{ selectedAddress.additionalInfo }}</span></button>
                        <button type="button" class="shrink-0 whitespace-nowrap rounded text-xs font-medium tabular-nums underline-offset-2 hover:underline focus-visible:outline-emerald-600"
                            :class="branchDeliveryFee(selectedAddress) == null ? 'text-amber-700' : 'text-emerald-700'"
                            :aria-label="branchDeliveryFee(selectedAddress) == null ? 'Calcular domicilio' : `Domicilio ${formatCurrency(branchDeliveryFee(selectedAddress)!)}`"
                            title="Configurar tarifa de domicilio" @click.stop="openDeliveryFee(selectedAddress)">
                            {{ branchDeliveryFee(selectedAddress) == null ? 'Calcular' : formatCurrency(branchDeliveryFee(selectedAddress)!) }}
                        </button>
                        <button type="button" class="flex h-6 w-6 shrink-0 items-center justify-center rounded text-red-500 hover:bg-red-50 hover:text-red-700 focus-visible:outline-red-500"
                            aria-label="Quitar dirección" title="Quitar dirección" @click="clearAddress">
                            <XMarkIcon class="h-3.5 w-3.5" />
                        </button>
                    </div>
                    <p v-if="!hasMapCoordinates(selectedAddress)" class="mt-1 text-xs text-red-600">Sin ubicación en mapa</p>
                    <BaseButton v-if="inlineCreateLabel" @click="showCreateAddress" variant="ghost" size="xs" class="mt-1">
                        <PlusIcon class="h-3.5 w-3.5" aria-hidden="true" />{{ inlineCreateLabel }}
                    </BaseButton>
                </div>

                <div v-if="showAddressSelection || !selectedAddress" class="space-y-3">
                    <div v-if="showAddressSelection && selectedAddress" class="flex items-center justify-between mb-2">
                        <h4 class="text-sm font-medium text-gray-700">Selecciona una dirección:</h4>
                        <BaseButton @click="showAddressSelection = false" variant="ghost" size="sm">
                            Cancelar
                        </BaseButton>
                    </div>

                    <div class="grid gap-2" :class="compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'">
                        <div v-for="address in customerAddresses" :key="address.id" @click="selectAddress(address)"
                            :class="[
                                'border rounded-lg cursor-pointer transition-colors',
                                compact ? 'px-2.5 py-2' : 'p-3',
                                selectedAddress?.id === address.id
                                    ? 'border-green-500 bg-green-50'
                                    : 'border-gray-200 hover:border-indigo-300 hover:bg-indigo-50'
                            ]">
                            <div class="flex items-start">
                                <MapPinIcon class="w-5 h-5 text-gray-400 mr-2 mt-0.5 shrink-0" />
                                <div class="min-w-0 flex-1">
                                    <div class="text-sm font-medium" :class="compact ? 'whitespace-normal break-words leading-snug' : 'truncate'">
                                        {{ address.address }}<span v-if="address.additionalInfo"> · {{ address.additionalInfo }}</span>
                                    </div>
                                    <div class="mt-1 flex items-center gap-2 text-xs text-gray-600">
                                        <span class="truncate">{{ address.neighborhoodName }}</span>
                                        <button
                                            v-if="branchDeliveryFee(address) == null"
                                            type="button"
                                            class="shrink-0 font-semibold text-amber-700 hover:text-amber-800"
                                            @click.stop="openDeliveryFee(address)"
                                        >
                                            Calcular domicilio
                                        </button>
                                        <span v-else class="shrink-0 font-semibold text-emerald-700">
                                            {{ formatCurrency(branchDeliveryFee(address)!) }}
                                        </span>
                                        <BaseBadge v-if="coveredBranchCount(address) > 1" variant="info" size="sm" class="shrink-0">
                                            {{ coveredBranchCount(address) }} sucursales
                                        </BaseBadge>
                                        <BaseBadge v-if="address.isPrimary" type="success" size="sm" class="shrink-0">
                                            Principal
                                        </BaseBadge>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="pt-2 border-t border-gray-200">
                        <BaseButton @click="showCreateAddress" variant="outline" size="sm" class="w-full">
                            <span class="flex items-center"><PlusIcon class="w-4 h-4 mr-2" />{{ inlineCreateLabel || 'Nueva Dirección' }}</span>
                        </BaseButton>
                    </div>
                </div>
            </div>
        </div>

        <OrderSidebarForm v-if="addressPanel && inlineFormKey && inlineFormKey === inlineDraftKey" :key="inlineFormKey"
            kind="address" title="Nueva dirección" close-label="Cerrar nueva dirección" @close="closeInlineAddressForm()">
            <CustomerAddressForm v-model="inlineAddressForm" v-bind="createFormProps" submit-label="Guardar dirección" @submit="createAddress" />
        </OrderSidebarForm>
        <BaseDialog v-if="!addressPanel" v-model="showCreateModal" title="Agregar Nueva Dirección" size="lg">
            <CustomerAddressForm v-model="addressFormData" v-bind="createFormProps"
                @submit="createAddress" @cancel="closeCreateModal" />
        </BaseDialog>

        <BaseDialog v-model="showEditModal" title="Editar Dirección" size="lg">
            <CustomerAddressForm v-if="editingAddress" v-model="editFormData" :addressId="editingAddress.id"
                :branch-id="effectiveBranchId || undefined" :for-order-address="props.mode === 'draft'"
                :can-edit-delivery-fee="true" @submit="updateAddress"
                @cancel="closeEditModal" />
        </BaseDialog>

        <BaseDialog v-model="showDeliveryFeeModal" title="Domicilio" size="lg">
            <AddressDeliveryFeeDialog
                v-if="deliveryFeeAddress && effectiveBranchId"
                :address="deliveryFeeAddress"
                :branch-id="effectiveBranchId" :for-order-creation="props.mode === 'draft'"
                @saved="handleDeliveryFeeSaved"
            />
        </BaseDialog>

    </div>
</template>

<script setup lang="ts">
import { ref, computed, defineAsyncComponent, inject, nextTick, onBeforeUnmount, watch } from 'vue'
import { useCustomersStore } from '@/store/customers'
import { orderSidebarFormKey, useOrderEditorStore as useOrdersDraftsStore } from '@/composables/useOrderEditor'
import { useOrdersDataStore } from '@/store/ordersData'
import { useBranchContextStore } from '@/store/branchContext'
import { useAuthStore } from '@/store/auth'
import { useToast } from '@/composables/useToast'
import type { CustomerAddress, CreateCustomerAddressDto, CustomerAddressFormData, UpdateCustomerAddressDto } from '@/types/customer'
import type { AddressBranchService } from '@/services/MainAPI/addressBranchApi'
import { customerApi } from '@/services/MainAPI/customerApi'
import { coveredOrderBranchOptions } from '@/helpers/orderBranchOptions'

import BaseButton from '@/components/ui/BaseButton.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseLoading from '@/components/ui/BaseLoading.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import OrderSidebarForm from '@/components/orders/OrderSidebarForm.vue'
const CustomerAddressForm = defineAsyncComponent(() => import('@/components/customers/address/CustomerAddressForm.vue'))
import AddressDeliveryFeeDialog from '@/components/customers/address/AddressDeliveryFeeDialog.vue'

import {
    MapPinIcon,
    PlusIcon,
    XMarkIcon,
    PencilIcon,
    ArrowsRightLeftIcon
} from '@heroicons/vue/24/outline'

interface Props {
    customerId?: number
    selectedAddress?: number
    branchId?: number
    operationBranchId?: number
    mode?: 'draft' | 'persisted'
    compact?: boolean
    autoSelectSingle?: boolean
}

const props = withDefaults(defineProps<Props>(), {
    customerId: undefined,
    selectedAddress: undefined,
    branchId: undefined,
    mode: 'draft',
    autoSelectSingle: true,
})

const emit = defineEmits<{
    addressSelected: [address: CustomerAddress | undefined]
}>()

const customersStore = useCustomersStore()
const draftStore = useOrdersDraftsStore()
const dataStore = useOrdersDataStore()
const branchContext = useBranchContextStore()
const authStore = useAuthStore()
const { success, error: showError } = useToast()
const addressPanel = props.mode === 'draft' ? inject(orderSidebarFormKey, null) : null
const selectedAddressButton = ref<HTMLButtonElement | null>(null)
const inlineFormKey = ref<string | null>(null)
let inlineOpener: HTMLElement | null = null
let unmounted = false

const customerAddresses = ref<CustomerAddress[]>([])
const isLoading = ref(false)
const showCreateModal = ref(false)
const isCreating = ref(false)
const showEditModal = ref(false)
const isEditing = ref(false)
const showAddressSelection = ref(false)
const editingAddress = ref<CustomerAddress | null>(null)
const showDeliveryFeeModal = ref(false)
const deliveryFeeAddress = ref<CustomerAddress | null>(null)

const effectiveBranchId = computed<number | null>(() => {
    if (props.mode === 'draft' && draftStore.currentOrder) {
        return props.operationBranchId ?? draftStore.currentOrder.branchId ?? null
    }
    return props.operationBranchId
        ?? (props.mode === 'persisted' ? dataStore.current?.branchId : undefined)
        ?? branchContext.selectedBranchId
        ?? authStore.branchId
        ?? props.branchId
        ?? null
})
const waitingForBranch = computed(() => props.mode === 'draft' && !effectiveBranchId.value)

const emptyAddressForm = (): CustomerAddressFormData => ({
    neighborhoodId: 0,
    address: '',
    additionalInfo: '',
    latitude: undefined,
    longitude: undefined,
    isPrimary: true,
    deliveryFee: 0
})
const addressFormData = ref(emptyAddressForm())
const createFormProps = computed(() => ({
    branchId: effectiveBranchId.value || undefined,
    defaultServiceBranchId: effectiveBranchId.value || undefined,
    allowBranchSelection: false,
    forOrderAddress: props.mode === 'draft',
    canEditDeliveryFee: true,
    loading: isCreating.value,
}))
const inlineDraftKey = computed(() => addressPanel?.orderId.value && props.customerId
    ? `${addressPanel.orderId.value}:${props.customerId}:${effectiveBranchId.value}`
    : null)
const inlineCreateLabel = computed(() => {
    const key = inlineDraftKey.value
    if (!addressPanel || !key) return ''
    return addressPanel.drafts.addresses.has(key) ? 'Retomar dirección' : 'Nueva dirección'
})
const inlineAddressForm = computed<CustomerAddressFormData>({
    get: () => addressPanel?.drafts.addresses.get(inlineDraftKey.value ?? '') ?? addressFormData.value,
    set: value => {
        const key = inlineFormKey.value
        if (key && key === inlineDraftKey.value) addressPanel?.drafts.addresses.set(key, value)
    }
})

const editFormData = ref<CustomerAddressFormData>({
    neighborhoodId: 0,
    address: '',
    additionalInfo: '',
    latitude: undefined,
    longitude: undefined,
    isPrimary: false,
    deliveryFee: 0
})

const selectedAddress = computed(() => {
    if (!props.selectedAddress || !customerAddresses.value) return null
    return customerAddresses.value.find(a => a.id === props.selectedAddress) || null
})

const errorMessage = computed(() => {
    if (waitingForBranch.value) return null
    const orderType = props.mode === 'draft'
        ? draftStore?.currentOrder?.type
        : dataStore?.current?.type

    if (orderType === 'delivery' && !selectedAddress.value) {
        return 'Debe seleccionar una dirección para pedidos a domicilio'
    }

    return null
})

const formatCurrency = (amount: number): string => new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
}).format(amount)

const branchDeliveryFee = (address: CustomerAddress): number | null => {
    const branchId = effectiveBranchId.value
    if (!branchId) return null
    return address.branchServices?.find(service => service.branchId === branchId && service.isCovered)?.deliveryFee ?? null
}

const coveredBranchCount = (address: CustomerAddress) =>
    coveredOrderBranchOptions(address, effectiveBranchId.value).length

function hasMapCoordinates(addr: CustomerAddress): boolean {
    const lat = Number(addr.latitude)
    const lng = Number(addr.longitude)
    return Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)
}

const loadCustomerAddresses = async () => {
    if (!props.customerId) {
        customerAddresses.value = []
        return
    }

    isLoading.value = true
    try {
        await customersStore.fetchAddresses(props.customerId)
        customerAddresses.value = customersStore.addresses || []

        const selected = props.selectedAddress
            ? customerAddresses.value.find(address => address.id === props.selectedAddress)
            : null
        if (selected && branchDeliveryFee(selected) == null) {
            const options = coveredOrderBranchOptions(selected, effectiveBranchId.value)
            if (options.length === 0) emit('addressSelected', undefined)
        }

        if (
            props.mode === 'draft'
            && props.autoSelectSingle
            && draftStore.currentOrder?.type !== 'reservation'
            && customerAddresses.value.length === 1
            && !props.selectedAddress
            && branchDeliveryFee(customerAddresses.value[0]) != null
        ) {
            await selectAddress(customerAddresses.value[0])
        }

    } catch (error) {
        console.error('Error loading addresses:', error)
        customerAddresses.value = []
    } finally {
        isLoading.value = false
    }
}

const selectAddress = async (address: CustomerAddress) => {
    // An address may be covered elsewhere but still needs a fee for the chosen branch.
    // Do not switch the order branch just because another branch already covers it.
    if (branchDeliveryFee(address) == null) {
        openDeliveryFee(address)
        return
    }
    emit('addressSelected', address)
    showAddressSelection.value = false
}

const clearAddress = () => {
    emit('addressSelected', undefined)
}

const openDeliveryFee = (address: CustomerAddress) => {
    if (!effectiveBranchId.value) {
        showError('Sucursal requerida', 'Selecciona una sucursal antes de calcular el domicilio')
        return
    }
    if (!hasMapCoordinates(address)) {
        showError('Ubicación requerida', 'Edita la dirección y confirma su ubicación en el mapa')
        editAddress(address)
        return
    }
    deliveryFeeAddress.value = address
    showDeliveryFeeModal.value = true
}

const handleDeliveryFeeSaved = async (_service: AddressBranchService) => {
    const addressId = deliveryFeeAddress.value?.id
    showDeliveryFeeModal.value = false
    deliveryFeeAddress.value = null
    await loadCustomerAddresses()

    const updatedAddress = customerAddresses.value.find(address => address.id === addressId)
    if (updatedAddress) {
        emit('addressSelected', updatedAddress)
        showAddressSelection.value = false
    }
    success('Domicilio actualizado', 2000)
}

const showCreateAddress = (event: MouseEvent) => {
    if (addressPanel) {
        if (!inlineDraftKey.value || !addressPanel.target.value || isCreating.value) return
        inlineOpener = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
        inlineFormKey.value = inlineDraftKey.value
        addressPanel.open.value = 'address'
        return
    }
    addressFormData.value = emptyAddressForm()
    showCreateModal.value = true
}

const closeInlineAddressForm = (saved = false) => {
    if (addressPanel?.open.value !== 'address') return
    addressPanel.open.value = null
    void nextTick(() => {
        const target = saved ? selectedAddressButton.value : inlineOpener
        target?.focus({ preventScroll: true })
    })
}

const createAddress = async (addressData: CustomerAddressFormData) => {
    const customerId = props.customerId
    const key = inlineDraftKey.value
    if (!customerId || isCreating.value) return
    if (addressPanel && (!key || key !== inlineFormKey.value || addressPanel.open.value !== 'address' || addressPanel.disabled.value)) return

    isCreating.value = true
    if (addressPanel) addressPanel.saving.value = true
    try {
        const { serviceBranchId: _serviceBranchId, ...createData } = addressData
        const address = await customersStore.createAddress(customerId, createData as CreateCustomerAddressDto)
        if (addressPanel && key) {
            const refreshed = await customerApi.getCustomerAddresses(customerId).then(response => response.data).catch(() => null)
            addressPanel.drafts.addresses.delete(key)
            if (unmounted || key !== inlineDraftKey.value) return
            const addresses = refreshed ?? customerAddresses.value
            const refreshedAddress = addresses.find(item => item.id === address.id)
            customerAddresses.value = refreshedAddress ? addresses : [...addresses, address]
            emit('addressSelected', refreshedAddress ?? address)
            showAddressSelection.value = false
            inlineFormKey.value = null
            closeInlineAddressForm(true)
        } else {
            await loadCustomerAddresses()
            emit('addressSelected', customerAddresses.value.find(item => item.id === address.id) ?? address)
            showCreateModal.value = false
        }
        success('Dirección creada', 3000, 'La dirección ha sido creada correctamente')
    } catch (error: any) {
        showError('Error al crear dirección', error.message || 'No se pudo crear la dirección')
    } finally {
        isCreating.value = false
        if (addressPanel) addressPanel.saving.value = false
    }
}

const closeCreateModal = () => {
    showCreateModal.value = false
}

watch(inlineDraftKey, () => {
    if (!addressPanel || !inlineFormKey.value) return
    if (addressPanel.open.value === 'address') addressPanel.open.value = null
    inlineFormKey.value = null
})

onBeforeUnmount(() => {
    unmounted = true
    if (addressPanel?.open.value === 'address') addressPanel.open.value = null
})

const editAddress = (address: CustomerAddress) => {
    editingAddress.value = address
    editFormData.value = {
        neighborhoodId: address.neighborhoodId,
        address: address.address,
        additionalInfo: address.additionalInfo || '',
        latitude: address.latitude,
        longitude: address.longitude,
        isPrimary: address.isPrimary,
        deliveryFee: branchDeliveryFee(address) ?? address.deliveryFee ?? 0
    }
    showEditModal.value = true
}

const updateAddress = async (addressData: CustomerAddressFormData) => {
    if (!props.customerId || !editingAddress.value) return

    isEditing.value = true
    try {
        const updateData: UpdateCustomerAddressDto = {
            neighborhoodId: addressData.neighborhoodId,
            address: addressData.address,
            additionalInfo: addressData.additionalInfo,
            latitude: addressData.latitude,
            longitude: addressData.longitude,
            isPrimary: addressData.isPrimary,
            deliveryFee: addressData.deliveryFee
        }

        await customersStore.updateAddress(props.customerId, editingAddress.value.id, updateData)
        await loadCustomerAddresses()

        if (selectedAddress.value?.id === editingAddress.value.id) {
            const updatedAddress = customerAddresses.value.find(a => a.id === editingAddress.value!.id)
            if (updatedAddress) emit('addressSelected', updatedAddress)
        }

        success('Dirección actualizada', 3000, 'La dirección ha sido actualizada correctamente')
    } catch (error: any) {
        showError('Error al actualizar dirección', error.message || 'No se pudo actualizar la dirección')
    } finally {
        isEditing.value = false
        showEditModal.value = false
        editingAddress.value = null
    }
}

const closeEditModal = () => {
    showEditModal.value = false
    editingAddress.value = null
}

watch(() => [props.customerId, effectiveBranchId.value], ([newCustomerId]) => {
    if (waitingForBranch.value) return
    if (newCustomerId) {
        loadCustomerAddresses()
    } else {
        customerAddresses.value = []
        emit('addressSelected', undefined)
    }
    showAddressSelection.value = false
}, { immediate: true })
</script>

<style scoped>
/* Intencionalmente mínimo: usa el sistema visual existente. */
</style>
