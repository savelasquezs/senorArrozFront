import { flushPromises, mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import ExpenseFormModal from '@/components/expenses/ExpenseFormModal.vue'

const api = vi.hoisted(() => ({
    createExpense: vi.fn().mockResolvedValue({ id: 730, total: 87000 }),
    createAdvance: vi.fn(),
}))

vi.mock('@/services/MainAPI/expenseHeaderApi', () => ({ expenseHeaderApi: { createExpenseHeader: api.createExpense } }))
vi.mock('@/services/MainAPI/deliverymanApi', () => ({ deliverymanApi: { createAdvance: api.createAdvance } }))
vi.mock('@/services/MainAPI/bankApi', () => ({ bankApi: { getBanks: async () => ({ items: [] }) } }))
vi.mock('@/services/MainAPI/expenseApi', () => ({
    expenseApi: {
        getAllExpenses: async () => ({
            isSuccess: true,
            data: [{ id: 41, name: 'Domiciliario adicional', unitDisplay: 'Unidad', tracksInventory: false }],
        }),
    },
}))
vi.mock('@/services/MainAPI/expenseCategoryApi', () => ({
    expenseCategoryApi: { getAllExpenseCategories: async () => ({ isSuccess: true, data: [] }) },
}))
vi.mock('@/services/MainAPI/supplierApi', () => ({
    supplierApi: {
        getSuppliersByBranch: async () => [{ id: 1, name: 'Proveedor General', phone: '' }],
        getSupplierExpenses: async () => [],
    },
}))
vi.mock('@/store/auth', () => ({ useAuthStore: () => ({ user: { id: 1 }, branchId: 4 }) }))
vi.mock('@/store/branchContext', () => ({ useBranchContextStore: () => ({ selectedBranchId: 4 }) }))

it('guarda la línea de pago con su concepto y nota y evita crear un abono', async () => {
    const wrapper = mount(ExpenseFormModal, {
        props: {
            isOpen: true,
            presetDeliverymanId: 8,
            skipAutoAdvance: true,
            presetLine: {
                name: 'Domiciliario adicional',
                notes: 'Abelardo',
                total: 87000,
                idempotencyKey: 'domiciliario-adicional:8:2026-07-24',
            },
        },
        global: {
            stubs: {
                BaseDialog: {
                    props: ['modelValue'],
                    template: '<section v-if="modelValue"><slot /><slot name="footer" /></section>',
                },
                BaseButton: { props: ['disabled'], template: '<button :disabled="disabled"><slot /></button>' },
                BaseSelect: true,
                ExpenseCategoryFormModal: true,
                ExpenseForm: true,
            },
        },
    })
    await flushPromises()

    await wrapper.findAll('button').find(button => button.text() === 'Crear Gasto')!.trigger('click')
    await flushPromises()

    expect(api.createExpense).toHaveBeenCalledTimes(1)
    expect(api.createExpense).toHaveBeenCalledWith(expect.objectContaining({
        deliverymanId: 8,
        idempotencyKey: 'domiciliario-adicional:8:2026-07-24',
        expenseDetails: [expect.objectContaining({
            expenseId: 41,
            quantity: 1,
            total: 87000,
            notes: 'Abelardo',
            includeVat: false,
        })],
    }))
    expect(api.createAdvance).not.toHaveBeenCalled()
    expect(wrapper.emitted('submit')).toHaveLength(1)
    wrapper.unmount()
})
