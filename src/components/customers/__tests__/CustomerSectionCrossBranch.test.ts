import { flushPromises, shallowMount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const dependencies = vi.hoisted(() => ({
  drafts: {
    currentOrder: { guestName: '', branchId: 1 },
    ensureCustomerInList: vi.fn(),
    updateCustomer: vi.fn(),
    updateGuestName: vi.fn(),
    changeOperationalBranch: vi.fn().mockResolvedValue(true),
    updateAddress: vi.fn(),
    addAddressToCustomer: vi.fn(),
  },
}))

vi.mock('@/store/ordersDrafts', () => ({
  useOrdersDraftsStore: () => dependencies.drafts,
}))
vi.mock('@/composables/useOrderTabs', () => ({
  useOrderTabs: () => ({ updateOrderType: vi.fn() }),
}))

import CustomerSection from '@/components/customers/CustomerSection.vue'
import CustomerSelector from '@/components/customers/CustomerSelector.vue'
import AddressSelector from '@/components/customers/address/AddressSelector.vue'

describe('CustomerSection cross-branch customer creation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    dependencies.drafts.currentOrder = { guestName: '', branchId: 1 }
    dependencies.drafts.changeOperationalBranch.mockResolvedValue(true)
  })

  it('keeps the customer in the session branch while setting the address branch for any destination', () => {
    const wrapper = shallowMount(CustomerSection, {
      props: {
        orderType: 'delivery', mode: 'draft', selectedCustomer: null,
        operationBranchId: 17, // Works for newly added branches, not only branch 2
      },
    })
    const selector = wrapper.getComponent(CustomerSelector)
    expect(selector.props('initialBranchId')).toBeUndefined()
    expect(selector.props('initialAddressBranchId')).toBe(17)
    expect(selector.props('forOrderAddress')).toBe(true)
    expect(selector.props('allowAddressBranchSelection')).toBe(false)
  })

  it.each([false, true])('selects the newly created address with delegated dispatch %s', async assistance => {
    const createdAddress = {
      id: 99,
      customerId: 10,
      neighborhoodId: 20,
      address: 'Carrera 30 # 40-50',
      isPrimary: true,
      deliveryFee: 6500,
      createdAt: '',
      updatedAt: '',
      branchServices: [{ branchId: 2, deliveryFee: 6500, isCovered: true }],
    }
    const customer = {
      id: 10,
      name: 'Cliente nuevo',
      branchId: 1,
      active: true,
      createdAt: '',
      updatedAt: '',
      addresses: [createdAddress],
      wasCreated: true,
    }
    const wrapper = shallowMount(CustomerSection, {
      props: { orderType: 'delivery', mode: 'draft', selectedCustomer: null,
        operationBranchId: 1, addressBranchId: assistance ? 2 : undefined },
    })

    const selector = wrapper.getComponent(CustomerSelector)
    expect(selector.props('initialAddressBranchId')).toBe(assistance ? 2 : 1)
    selector.vm.$emit('customer-selected', customer, 2, 99)
    await flushPromises()

    expect(dependencies.drafts.ensureCustomerInList).toHaveBeenCalledWith(customer)
    if (assistance) expect(dependencies.drafts.changeOperationalBranch).not.toHaveBeenCalled()
    else expect(dependencies.drafts.changeOperationalBranch).toHaveBeenCalledWith(2, createdAddress)
    expect(dependencies.drafts.updateAddress).toHaveBeenCalledWith(createdAddress)
    if (assistance) {
      await wrapper.setProps({ selectedCustomer: customer, selectedAddress: createdAddress })
      expect(wrapper.getComponent(AddressSelector).props('operationBranchId')).toBe(2)
    }
  })
  it('opens the existing customer detail from the name and preserves both phone numbers', async () => {
    const customer = { id: 10, name: 'Cliente con dos teléfonos', phone1: '3001234567', phone2: '3011234567', active: true, branchId: 1, createdAt: '', updatedAt: '' }
    const wrapper = shallowMount(CustomerSection, { props: { orderType: 'onsite', mode: 'persisted', selectedCustomer: customer } })
    await wrapper.get('[aria-label="Ver cliente Cliente con dos teléfonos"]').trigger('click')
    expect(wrapper.emitted('view-customer-detail')?.[0]).toEqual([customer])
    const phones = wrapper.findAllComponents({ name: 'PhoneNumberItem' })
    expect(phones.map(phone => phone.props('phoneNumber'))).toEqual(['3001234567', '3011234567'])
    expect(phones.every(phone => phone.props('actionsOnHover') === true)).toBe(true)
    wrapper.unmount()
  })

})
