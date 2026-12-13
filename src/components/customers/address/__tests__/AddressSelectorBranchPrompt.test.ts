import { flushPromises, shallowMount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive, ref } from 'vue'
import { createOrderSidebarDrafts, orderSidebarFormKey, type OrderSidebarFormKind } from '@/composables/useOrderEditor'

const dependencies = vi.hoisted(() => ({
    showError: vi.fn(),
    customersStore: {
        addresses: [] as any[],
        fetchAddresses: vi.fn().mockResolvedValue(undefined),
        createAddress: vi.fn(),
    },
    draftStore: {
        currentOrder: { branchId: 1 as number | null, type: 'delivery' },
        changeOperationalBranch: vi.fn(),
    },
    dataStore: { current: null },
    branchContext: {
        selectedBranchId: 1,
        options: [
            { id: 1, name: 'Santander' },
            { id: 2, name: 'Manrique' },
        ],
    },
    authStore: {
        branchId: 1,
        user: { branchName: 'Santander' },
    },
    getCustomerAddresses: vi.fn(),
}))

vi.mock('@/store/customers', () => ({
    useCustomersStore: () => dependencies.customersStore,
}))
vi.mock('@/services/MainAPI/customerApi', () => ({
    customerApi: { getCustomerAddresses: dependencies.getCustomerAddresses },
}))
vi.mock('@/store/ordersDrafts', () => ({
    useOrdersDraftsStore: () => dependencies.draftStore,
}))
vi.mock('@/store/ordersData', () => ({
    useOrdersDataStore: () => dependencies.dataStore,
}))
vi.mock('@/store/branchContext', () => ({
    useBranchContextStore: () => dependencies.branchContext,
}))
vi.mock('@/store/auth', () => ({
    useAuthStore: () => dependencies.authStore,
}))
vi.mock('@/composables/useToast', () => ({
    useToast: () => ({ success: vi.fn(), error: dependencies.showError }),
}))

import AddressSelector from '@/components/customers/address/AddressSelector.vue'
import AddressDeliveryFeeDialog from '@/components/customers/address/AddressDeliveryFeeDialog.vue'

describe('AddressSelector branch coverage', () => {
    beforeEach(() => {
        dependencies.customersStore.addresses = [
            {
                id: 10,
                customerId: 7,
                neighborhoodId: 20,
                neighborhoodName: 'Popular',
                address: 'Carrera 40 # 101-22',
                latitude: 6.28,
                longitude: -75.55,
                isPrimary: true,
                deliveryFee: 5000,
                branchServices: [{
                    branchId: 2,
                    branchName: 'Manrique',
                    neighborhoodId: 20,
                    neighborhoodName: 'Popular',
                    deliveryFee: 5000,
                    isCovered: true,
                }],
            },
            {
                id: 11,
                customerId: 7,
                neighborhoodId: 21,
                neighborhoodName: 'Santander',
                address: 'Calle 1 # 2-03',
                latitude: 6.24,
                longitude: -75.58,
                isPrimary: false,
                deliveryFee: 7000,
                branchServices: [{
                    branchId: 1,
                    branchName: 'Santander',
                    neighborhoodId: 21,
                    neighborhoodName: 'Santander',
                    deliveryFee: 7000,
                    isCovered: true,
                }],
            },
        ]
        dependencies.draftStore.currentOrder.branchId = 1
        dependencies.customersStore.fetchAddresses.mockClear()
        dependencies.customersStore.createAddress.mockReset()
        dependencies.getCustomerAddresses.mockReset()
        dependencies.draftStore.changeOperationalBranch.mockClear()
        dependencies.showError.mockClear()
    })

    it('does not offer a duplicate branch checkbox when creating an address inside an order', async () => {
        const wrapper = shallowMount(AddressSelector, {
            props: { customerId: 7, mode: 'draft' },
            // Shallow BaseDialog hides its slot by default; render it to inspect the form props.
            global: { stubs: {
                BaseDialog: { template: '<div><slot /></div>' },
                CustomerAddressForm: { name: 'CustomerAddressForm', props: ['allowBranchSelection', 'forOrderAddress'], template: '<div />' },
            } },
        })
        await flushPromises()
        expect(wrapper.getComponent({ name: 'CustomerAddressForm' }).props('allowBranchSelection')).toBe(false)
        expect(wrapper.getComponent({ name: 'CustomerAddressForm' }).props('forOrderAddress')).toBe(true)
    })

    it('calculates coverage for whichever operational branch is selected, without switching the order', async () => {
        dependencies.draftStore.currentOrder.branchId = 3 // A future third branch
        const wrapper = shallowMount(AddressSelector, {
            props: { customerId: 7, mode: 'draft', operationBranchId: 3 },
            global: { stubs: { BaseDialog: { template: '<div><slot /></div>' } } },
        })
        await flushPromises()
        await wrapper.findAll('.cursor-pointer')[0].trigger('click')
        await flushPromises()

        expect(dependencies.showError).not.toHaveBeenCalled()
        expect(dependencies.draftStore.changeOperationalBranch).not.toHaveBeenCalled()
        expect(wrapper.getComponent(AddressDeliveryFeeDialog).props()).toMatchObject({
            branchId: 3,
            forOrderCreation: true,
        })
    })

    it('does not auto-select an address only covered by another branch', async () => {
        dependencies.customersStore.addresses = [dependencies.customersStore.addresses[0]]
        const wrapper = shallowMount(AddressSelector, {
            props: { customerId: 7, mode: 'draft' },
        })
        await flushPromises()
        expect(dependencies.showError).not.toHaveBeenCalled()
        expect(dependencies.draftStore.changeOperationalBranch).not.toHaveBeenCalled()
        expect(wrapper.emitted('addressSelected')).toBeUndefined()
    })

    it('waits for the dispatch branch before offering a customer’s addresses and fees', async () => {
        dependencies.draftStore.currentOrder.branchId = null
        const wrapper = shallowMount(AddressSelector, {
            props: { customerId: 7, mode: 'draft', branchId: 1, autoSelectSingle: false },
        })
        await flushPromises()
        expect(wrapper.text()).toContain('Selecciona la sucursal para elegir la dirección')
        expect(dependencies.customersStore.fetchAddresses).not.toHaveBeenCalled()
        expect(wrapper.findAll('.cursor-pointer')).toHaveLength(0)

        await wrapper.setProps({ operationBranchId: 2 })
        await flushPromises()
        const [manrique, santander] = wrapper.findAll('.cursor-pointer')
        expect(manrique.text()).toContain('5.000')
        expect(santander.text()).toContain('Calcular domicilio')
        await manrique.trigger('click')
        expect(wrapper.emitted('addressSelected')?.[0]?.[0]).toMatchObject({ id: 10 })
    })

    it('leaves a single covered address unselected when automatic selection is disabled', async () => {
        dependencies.customersStore.addresses = [dependencies.customersStore.addresses[1]]
        const wrapper = shallowMount(AddressSelector, {
            props: { customerId: 7, mode: 'draft', autoSelectSingle: false },
        })
        await flushPromises()
        expect(wrapper.emitted('addressSelected')).toBeUndefined()
    })

    it('keeps a shared covered address selectable without switching branches', async () => {
        const shared = dependencies.customersStore.addresses[1]
        shared.branchServices.push({
            branchId: 2, branchName: 'Manrique', neighborhoodId: 21,
            neighborhoodName: 'Santander', deliveryFee: 8000, isCovered: true,
        })
        dependencies.customersStore.addresses = [shared]
        const wrapper = shallowMount(AddressSelector, {
            props: { customerId: 7, mode: 'draft' },
        })
        await flushPromises()
        expect(dependencies.showError).not.toHaveBeenCalled()
        expect(wrapper.emitted('addressSelected')?.[0]?.[0]).toMatchObject({ id: 11 })
        expect(dependencies.draftStore.changeOperationalBranch).not.toHaveBeenCalled()
    })

    it('opens editing from the shared address text and clears only the selection', async () => {
        const wrapper = shallowMount(AddressSelector, {
            props: { customerId: 7, selectedAddress: 11, mode: 'persisted', operationBranchId: 1 },
            global: { stubs: {
                BaseDialog: { props: ['modelValue'], template: '<div v-if="modelValue"><slot /></div>' },
                CustomerAddressForm: { name: 'CustomerAddressForm', props: ['addressId'], template: '<div />' },
            } },
        })
        await flushPromises()
        expect(wrapper.get('[aria-label="Cambiar dirección"]').exists()).toBe(true)
        const address = wrapper.get('[aria-label="Editar dirección"]')
        expect(address.element.tagName).toBe('BUTTON')
        expect(address.text()).toContain('Calle 1 # 2-03')
        await address.trigger('click')
        expect(wrapper.getComponent({ name: 'CustomerAddressForm' }).props('addressId')).toBe(11)
        await wrapper.get('[aria-label="Quitar dirección"]').trigger('click')
        expect(wrapper.emitted('addressSelected')?.at(-1)).toEqual([undefined])
        expect(dependencies.customersStore.addresses).toHaveLength(2)
        wrapper.unmount()
    })

    it('hides the change action when the customer has only one address', async () => {
        dependencies.customersStore.addresses = [dependencies.customersStore.addresses[1]]
        const wrapper = shallowMount(AddressSelector, { props: { customerId: 7, selectedAddress: 11, compact: true } })
        await flushPromises()
        expect(wrapper.find('[aria-label="Cambiar dirección"]').exists()).toBe(false)
        expect(wrapper.find('[aria-label="Editar dirección"]').exists()).toBe(true)
        wrapper.unmount()
    })

    it('preserves the address form when returning to the WhatsApp order and selects it after saving', async () => {
        const target = document.createElement('div')
        document.body.append(target)
        const panel = {
            target: ref(target),
            orderId: ref('wa:25:1'),
            disabled: ref(false),
            open: ref<OrderSidebarFormKind | null>(null),
            saving: ref(false),
            drafts: reactive(createOrderSidebarDrafts()),
            viewChat: vi.fn(),
        }
        const saved = { ...dependencies.customersStore.addresses[1], id: 12, address: 'Calle 105 # 68-24' }
        dependencies.customersStore.createAddress.mockRejectedValueOnce(new Error('Sin conexión')).mockResolvedValueOnce(saved)
        dependencies.getCustomerAddresses.mockResolvedValue({ data: [...dependencies.customersStore.addresses, saved] })
        const wrapper = shallowMount(AddressSelector, {
            props: { customerId: 7, selectedAddress: 11, compact: true },
            global: {
                provide: { [orderSidebarFormKey]: panel },
                stubs: {
                    teleport: false,
                    OrderSidebarForm: false,
                    BaseButton: { template: '<button type="button"><slot /></button>' },
                    BaseDialog: { props: ['title', 'modelValue'], template: '<div v-if="modelValue" :aria-label="title"><slot /></div>' },
                    CustomerAddressForm: { name: 'CustomerAddressForm', props: ['modelValue'], template: '<div />' },
                },
            },
        })
        try {
            await flushPromises()
            await wrapper.findAll('button').find(button => button.text() === 'Nueva dirección')!.trigger('click')
            await flushPromises()
            expect(panel.open.value).toBe('address')
            expect(target.querySelector('h2')?.textContent).toBe('Nueva dirección')
            expect(wrapper.find('[aria-label="Agregar Nueva Dirección"]').exists()).toBe(false)
            const form = () => wrapper.getComponent({ name: 'CustomerAddressForm' })
            const formData = {
                address: saved.address, additionalInfo: 'Torre 2', neighborhoodId: 21,
                latitude: 6.24, longitude: -75.58, isPrimary: true, deliveryFee: 7000, serviceBranchId: 1,
            }
            form().vm.$emit('update:modelValue', formData)
            target.querySelector<HTMLButtonElement>('[aria-label="Cerrar nueva dirección"]')!.click()
            await flushPromises()
            expect(panel.open.value).toBeNull()
            expect(dependencies.customersStore.createAddress).not.toHaveBeenCalled()

            await wrapper.setProps({ customerId: 8, selectedAddress: undefined })
            await flushPromises()
            expect(wrapper.text()).not.toContain('Retomar dirección')
            await wrapper.setProps({ customerId: 7, selectedAddress: 11 })
            await flushPromises()
            await wrapper.findAll('button').find(button => button.text() === 'Retomar dirección')!.trigger('click')
            expect(form().props('modelValue')).toEqual(formData)
            Array.from(target.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Ver chat')!.click()
            expect(panel.viewChat).toHaveBeenCalledOnce()
            form().vm.$emit('submit', formData)
            await flushPromises()
            expect(panel.open.value).toBe('address')
            expect(form().props('modelValue')).toEqual(formData)

            form().vm.$emit('submit', formData)
            await flushPromises()
            expect(dependencies.customersStore.createAddress).toHaveBeenLastCalledWith(7, expect.objectContaining({ address: saved.address }))
            expect(wrapper.emitted('addressSelected')?.at(-1)).toEqual([saved])
            expect(panel.open.value).toBeNull()
            expect(panel.drafts.addresses.size).toBe(0)
        } finally {
            wrapper.unmount()
            target.remove()
        }
    })
})
