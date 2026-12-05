import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { expect, it, vi } from 'vitest'
import App from '@/App.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import CustomerForm from '@/components/customers/CustomerForm.vue'
import { useAuthStore } from '@/store/auth'
import { useToast } from '@/composables/useToast'

it('shows shared errors above nested modals and ties the name error to its input', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const initializeAuth = vi.spyOn(useAuthStore(), 'initializeAuth').mockImplementation(() => {})
    const screen = defineComponent({
        setup: () => () => [
            h(BaseDialog, { modelValue: true, title: 'Pedido' }),
            h(BaseDialog, { modelValue: true, title: 'Crear cliente', zClass: 'z-[11000]' },
                { default: () => h(CustomerForm, { initialPhone: '3001234567' }) }),
        ],
    })
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: screen }] })
    await router.push('/')
    const host = document.createElement('div')
    document.body.append(host)
    const wrapper = mount(App, { attachTo: host, global: { plugins: [pinia, router], stubs: { InvoiceActivity: true } } })
    const { error, clearAllToasts } = useToast()
    try {
        await flushPromises()
        expect(document.body.querySelectorAll('[role="dialog"]')).toHaveLength(2)
        const form = wrapper.getComponent(CustomerForm)
        const name = form.get('input[placeholder="Ej: Liz, Juan Pérez..."]')
        await name.setValue('Laura 🙂')
        expect(name.attributes('aria-invalid')).toBe('true')
        expect(document.getElementById(name.attributes('aria-describedby')!)?.textContent).toContain('Quita los números, símbolos o emojis.')
        expect(form.get('button[type="submit"]').attributes('disabled')).toBeDefined()
        await name.setValue('Laura Pérez')
        expect(name.attributes('aria-invalid')).toBe('false')

        error('No se pudo crear el cliente', 'El teléfono ya pertenece a un cliente.', 0)
        await nextTick()
        await nextTick()
        const alert = document.body.querySelector('[role="alert"]')
        expect(alert?.textContent).toContain('El teléfono ya pertenece a un cliente.')
        expect(alert?.closest('[class*="z-[13000]"]')?.parentElement).toBe(document.body)
        expect(alert?.closest('[role="dialog"]')).toBeNull()
    } finally {
        clearAllToasts()
        wrapper.unmount()
        host.remove()
        initializeAuth.mockRestore()
    }
})
