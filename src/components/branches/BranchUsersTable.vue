<!-- src/components/BranchUsersTable.vue -->
<template>
    <div class="space-y-4">
        <!-- Header with Create Button -->
        <div class="flex justify-between items-center">
            <h3 class="text-lg font-semibold text-gray-900">
                Usuarios de la Sucursal
                <span class="text-sm font-normal text-gray-500">({{ users.length }})</span>
            </h3>

            <BaseButton v-if="canManageUsers" @click="openCreateDialog" variant="primary" size="sm" :icon="PlusIcon">
                Crear Usuario
            </BaseButton>
        </div>

        <div class="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-1">
            <button
                type="button"
                class="px-3 py-1.5 text-sm font-medium rounded-md transition-colors"
                :class="usersTab === 'active' ? 'bg-white text-emerald-700 shadow-sm' : 'text-gray-600 hover:text-gray-800'"
                @click="usersTab = 'active'">
                Activos ({{ activeUsersCount }})
            </button>
            <button
                type="button"
                class="px-3 py-1.5 text-sm font-medium rounded-md transition-colors"
                :class="usersTab === 'inactive' ? 'bg-white text-red-700 shadow-sm' : 'text-gray-600 hover:text-gray-800'"
                @click="usersTab = 'inactive'">
                Inactivos ({{ inactiveUsersCount }})
            </button>
        </div>

        <!-- Users Table -->
        <div class="overflow-hidden bg-white shadow ring-1 ring-black ring-opacity-5 rounded-lg">
            <table class="min-w-full divide-y divide-gray-200">
                <thead class="bg-gray-50">
                    <tr>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Usuario
                        </th>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Rol
                        </th>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Estado
                        </th>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Acceso web
                        </th>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Último Acceso
                        </th>
                        <th class="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Acciones
                        </th>
                    </tr>
                </thead>
                <tbody class="bg-white divide-y divide-gray-200">
                    <tr v-if="filteredUsers.length === 0">
                        <td colspan="6" class="px-6 py-8 text-center text-gray-500">
                            <UserGroupIcon class="mx-auto h-12 w-12 text-gray-400" />
                            <p class="mt-2">
                                {{ usersTab === 'active' ? 'No hay usuarios activos en esta sucursal' : 'No hay usuarios inactivos en esta sucursal' }}
                            </p>
                        </td>
                    </tr>

                    <tr v-for="user in filteredUsers" :key="user.id" class="hover:bg-gray-50">
                        <!-- User Info -->
                        <td class="px-6 py-4 whitespace-nowrap">
                            <div class="flex items-center">
                                <div class="flex-shrink-0 h-10 w-10">
                                    <div class="h-10 w-10 rounded-full bg-green-100 flex items-center justify-center">
                                        <UserIcon class="h-5 w-5 text-green-600" />
                                    </div>
                                </div>
                                <div class="ml-4">
                                    <div class="text-sm font-medium text-gray-900">
                                        {{ user.name }}
                                    </div>
                                    <div class="text-sm text-gray-500">
                                        {{ user.email }}
                                    </div>
                                </div>
                            </div>
                        </td>

                        <!-- Role -->
                        <td class="px-6 py-4 whitespace-nowrap">
                            <div class="flex flex-wrap items-center gap-1.5">
                                <BaseBadge :variant="getRoleVariant(user.role)">
                                    {{ getRoleLabel(user.role) }}
                                </BaseBadge>
                                <BaseBadge v-if="user.deliveryAppEnabled" variant="success">
                                    + Domicilios
                                </BaseBadge>
                            </div>
                        </td>

                        <!-- Status -->
                        <td class="px-6 py-4 whitespace-nowrap">
                            <BaseBadge :variant="user.active ? 'success' : 'danger'">
                                {{ user.active ? 'Activo' : 'Inactivo' }}
                            </BaseBadge>
                        </td>

                        <td class="px-6 py-4 whitespace-nowrap">
                            <div class="flex items-center gap-2">
                                <BaseBadge :variant="!['Deliveryman', 'Kitchen'].includes(user.role) || user.webAccessEnabled ? 'success' : 'danger'">
                                    {{ !['Deliveryman', 'Kitchen'].includes(user.role) || user.webAccessEnabled ? 'Activo' : 'Bloqueado' }}
                                </BaseBadge>
                                <BaseButton
                                    v-if="isSuperadmin && ['Deliveryman', 'Kitchen'].includes(user.role)"
                                    @click="toggleWebAccess(user)"
                                    variant="outline"
                                    size="sm"
                                    :icon="GlobeAltIcon"
                                    :loading="usersStore.isLoading"
                                    :title="user.webAccessEnabled ? 'Bloquear acceso web' : 'Permitir acceso web'" />
                            </div>
                        </td>

                        <!-- Last Login -->
                        <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            {{ formatLastLogin(user.lastLogin) }}
                        </td>

                        <!-- Actions -->
                        <td class="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                            <div class="flex justify-end space-x-2">
                                <BaseButton
                                    v-if="canViewPayroll"
                                    @click="openPayrollModal(user)"
                                    variant="outline"
                                    size="sm"
                                    :icon="ChartBarIcon"
                                    title="Nómina / quincena" />

                                <BaseButton @click="openEditDialog(user)" variant="outline" size="sm" :icon="PencilIcon"
                                    title="Editar usuario" />

                                <BaseButton @click="toggleStatus(user)" variant="outline" size="sm"
                                    :icon="user.active ? EyeSlashIcon : EyeIcon"
                                    :title="user.active ? 'Desactivar' : 'Activar'" :loading="usersStore.isLoading" />
                            </div>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>

        <!-- Create/Edit User Dialog -->
        <BaseDialog v-model="showDialog" :title="editingUser ? 'Editar Usuario' : 'Nuevo Usuario'"
            :icon="editingUser ? PencilIcon : PlusIcon" size="lg">
            <router-link v-if="disciplineAccess.staff && editingUser?.active && editingUser.id !== authStore.user?.id && (!('accountType' in editingUser) || editingUser.accountType !== 'terminal')"
              :to="{path:'/faltas',query:{employee:editingUser.id,branch:branchId}}" class="mb-3 inline-flex font-semibold text-emerald-800">Registrar novedad</router-link>
            <UserForm :user="editingUser" :branch-id="branchId" :branch-options="branchSelectOptions"
                @submit="handleSubmit" @cancel="closeDialog" :loading="usersStore.isLoading" />
        </BaseDialog>

        <BaseDialog v-model="showPayrollModal" title="Nómina y quincena" :icon="ChartBarIcon" size="6xl">
            <UserPayrollInsightsPanel
                v-if="payrollModalUser"
                :key="payrollModalUser.id"
                :user-id="payrollModalUser.id"
                @payroll-saved="onPayrollSaved" />
        </BaseDialog>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, watch } from 'vue'
import { useUsersStore } from '@/store/users'
import { useAuthStore } from '@/store/auth'
import { useBranchesStore } from '@/store/branches'
import { branchApi } from '@/services/MainAPI/branchApi'
import type { User, UserRole } from '@/types/user'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseDialog from '@/components/ui/BaseDialog.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import UserForm from '@/components/branches/users/UserForm.vue'
import UserPayrollInsightsPanel from '@/components/users/UserPayrollInsightsPanel.vue'
import {
    PlusIcon,
    UserGroupIcon,
    UserIcon,
    PencilIcon,
    EyeIcon,
    EyeSlashIcon,
    ChartBarIcon,
    GlobeAltIcon
} from '@heroicons/vue/24/outline'
import type { BranchUserSummary } from '@/types/common'
import { defaultBusinessCalendar } from '@/utils/datetime'

interface Props {
    users: BranchUserSummary[]
    branchId: number
}

const props = defineProps<Props>()

const emit = defineEmits<{
    userCreated: [user: User]
    userUpdated: [user: User]
    userStatusToggled: [user: User]
    error: [message: string]
}>()

const usersStore = useUsersStore()
import { useDisciplineAccess } from '@/services/MainAPI/discipline'
const disciplineAccess = useDisciplineAccess()
const authStore = useAuthStore()
const branchesStore = useBranchesStore()

const branchSelectOptions = ref<Array<{ value: number; label: string }>>([])

onMounted(async () => {
    if (authStore.user?.role !== 'Superadmin') return
    try {
        const res = await branchApi.getAllBranches({ Page: 1, PageSize: 200 })
        const items = res.data?.items ?? []
        branchSelectOptions.value = items.map(b => ({ value: b.id, label: b.name }))
    } catch (e) {
        console.error('Error cargando sucursales para selector de usuario', e)
    }
})

// Dialog state
const showDialog = ref(false)
const editingUser = ref<BranchUserSummary | null>(null)
const usersTab = ref<'active' | 'inactive'>('active')

const activeUsersCount = computed(() => props.users.filter(user => user.active).length)
const inactiveUsersCount = computed(() => props.users.filter(user => !user.active).length)
const filteredUsers = computed(() =>
    usersTab.value === 'active'
        ? props.users.filter(user => user.active)
        : props.users.filter(user => !user.active)
)

const canManageUsers = computed(() => {
    const role = authStore.user?.role
    return role === 'Superadmin' || role === 'Admin'
})

const canViewPayroll = computed(() => canManageUsers.value)
const isSuperadmin = computed(() => authStore.user?.role === 'Superadmin')

const showPayrollModal = ref(false)
const payrollModalUser = ref<BranchUserSummary | null>(null)

function openPayrollModal(user: BranchUserSummary) {
    payrollModalUser.value = user
    showPayrollModal.value = true
}

watch(showPayrollModal, (open) => {
    if (!open) payrollModalUser.value = null
})

async function onPayrollSaved() {
    try {
        await branchesStore.fetchById(props.branchId, { silent: true })
    } catch {
        /* la tabla sigue mostrando datos previos */
    }
}

const getRoleVariant = (role: UserRole) => {
    const variants = {
        Superadmin: 'primary',
        Admin: 'warning',
        Cashier: 'info',
        Kitchen: 'success',
        Deliveryman: 'secondary'
    } as const
    return variants[role] || 'default'
}

const getRoleLabel = (role: UserRole) => {
    const labels = {
        Superadmin: 'Super Admin',
        Admin: 'Administrador',
        Cashier: 'Cajero',
        Kitchen: 'Cocina',
        Deliveryman: 'Domiciliario'
    }
    return labels[role] || role
}

const formatLastLogin = (lastLogin?: string) => {
    if (!lastLogin) return 'Nunca'

    const date = new Date(lastLogin)
    const now = new Date()
    const diffInHours = (now.getTime() - date.getTime()) / (1000 * 60 * 60)

    if (diffInHours < 24) {
        return 'Hoy'
    } else if (diffInHours < 48) {
        return 'Ayer'
    } else {
        return defaultBusinessCalendar.formatDayShortMonthYear(date)
    }
}

const openCreateDialog = () => {
    editingUser.value = null
    showDialog.value = true
}

const openEditDialog = (user: BranchUserSummary) => {
    editingUser.value = user
    showDialog.value = true
}

const closeDialog = () => {
    showDialog.value = false
    editingUser.value = null
}

const handleSubmit = async (userData: any) => {
    try {
        if (editingUser.value) {
            const updatedUser = await usersStore.updateUser(editingUser.value.id, userData)
            if (updatedUser.branchId !== props.branchId) {
                const list = branchesStore.current?.users
                if (list) {
                    const i = list.findIndex(u => u.id === updatedUser.id)
                    if (i >= 0) list.splice(i, 1)
                }
            }
            emit('userUpdated', updatedUser)
        } else {
            const newUser = await usersStore.createUser({
                ...userData,
                branchId: props.branchId
            })
            emit('userCreated', newUser)
        }
        closeDialog()
    } catch (error: any) {
        // Error is handled in the store
        console.error('Error submitting user form:', error)
        emit('error', error.message || 'error al crear usuario')


    }
}

const toggleStatus = async (user: BranchUserSummary) => {
    try {
        const updatedUser = await usersStore.toggleUserStatus(user.id)
        emit('userStatusToggled', updatedUser)
    } catch (error: any) {
        // Error is handled in the store
        console.error('Error toggling user status:', error)
        emit('error', error.message || 'error al crear usuario')
    }
}

const toggleWebAccess = async (user: BranchUserSummary) => {
    try {
        const updatedUser = await usersStore.setDeliverymanWebAccess(user.id, !user.webAccessEnabled)
        emit('userUpdated', updatedUser)
    } catch (error: any) {
        emit('error', error.message || 'Error al cambiar el acceso web')
    }
}
</script>
