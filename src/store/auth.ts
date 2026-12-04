import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { UserRole } from '@/types/auth';
import type {
	User,
	LoginCredentials,
	LoginResponse,
	LoginResult,
	ChangePasswordCredentials,
	resetPasswordCredentials,
} from '@/types/auth';
import { authApi } from '@/services/MainAPI/authApi';
import {
	clearSession,
	getAccessToken,
	getRefreshToken,
	getStoredUser,
	persistSession,
	updateStoredUser,
} from '@/services/auth/authSession';

export const useAuthStore = defineStore('auth', () => {
	// State
	const user = ref<User | null>(null);
	const token = ref<string | null>(getAccessToken());
	const refreshToken = ref<string | null>(getRefreshToken());
	const isLoading = ref(false);
	const error = ref<string | null>(null);

	// Getters
	const isAuthenticated = computed(() => !!token.value && !!user.value);
	const userRole = computed(() => user.value?.role || null);
	const branchId = computed(() => user.value?.branchId || null);
	const branchName = computed(() => user.value?.branchName || '');
	const userName = computed(() => user.value?.name || '');

	// Role checks
	const isSuperadmin = computed(() => userRole.value === UserRole.SUPERADMIN);
	const isAdmin = computed(() => userRole.value === UserRole.ADMIN);
	const isCashier = computed(() => userRole.value === UserRole.CASHIER);
	const isKitchen = computed(() => userRole.value === UserRole.KITCHEN);
	const isDeliveryman = computed(() => userRole.value === UserRole.DELIVERYMAN);

	// Permission checks
	const canManageUsers = computed(() => isSuperadmin.value || isAdmin.value);
	const canManageProducts = computed(() => isSuperadmin.value || isAdmin.value);
	const canCancelOrders = computed(() => isSuperadmin.value || isAdmin.value || isCashier.value);
	const canManageExpenses = computed(() => isSuperadmin.value || isAdmin.value || isCashier.value);
	const canViewAllBranches = computed(() => isSuperadmin.value);

	// Actions
	const login = async (credentials: LoginCredentials): Promise<LoginResult> => {
		try {
			isLoading.value = true;
			error.value = null;

			const response = await authApi.login(credentials);

			return response;
		} catch (err: any) {
			error.value = err.message || 'Error al iniciar sesión';
			throw err;
		} finally {
			isLoading.value = false;
		}
	};

	const logout = async (): Promise<boolean> => {
		error.value = null;
		try {
			if (refreshToken.value) {
				await authApi.logout(refreshToken.value);
			}
		} catch (err: any) {
			error.value = err.message || 'No se pudo verificar el cierre de sesión. Inténtalo de nuevo.';
			return false;
		}
		clearAuthData();
		return true;
	};

	const refreshAccessToken = async (): Promise<boolean> => {
		try {
			if (!refreshToken.value) {
				throw new Error('No refresh token available');
			}

			const response = await authApi.refreshToken(refreshToken.value);
			setAuthData(response);
			return true;
		} catch (err) {
			console.error('Token refresh failed:', err);
			clearAuthData();
			return false;
		}
	};

	const setAuthData = ({ user: authenticatedUser, token: access, refreshToken: refresh, expiresAt }: LoginResponse): void => {
		user.value = authenticatedUser;
		token.value = access;
		refreshToken.value = refresh;

		persistSession({ user: authenticatedUser, token: access, refreshToken: refresh, expiresAt });
	};

	const clearAuthData = (): void => {
		user.value = null;
		token.value = null;
		refreshToken.value = null;
		error.value = null;

		clearSession();
	};

	const changePassword = async (
		passwordData: ChangePasswordCredentials
	): Promise<void> => {
		try {
			isLoading.value = true;
			error.value = null;

			await authApi.changePassword(passwordData);
		} catch (err: any) {
			error.value = err.message || 'Error al cambiar la contraseña';
			throw err;
		} finally {
			isLoading.value = false;
		}
	};

	const forgotPassword = async (
		email: string
	): Promise<{ message: string }> => {
		try {
			isLoading.value = true;
			error.value = null;
			const response = await authApi.forgotPassword(email);
			return response;
		} catch (err: any) {
			error.value = err.message || 'Error al procesar la solicitud';
			throw err;
		} finally {
			isLoading.value = false;
		}
	};

	const resetPassword = async (
		resetData: resetPasswordCredentials
	): Promise<void> => {
		try {
			isLoading.value = true;
			error.value = null;
			await authApi.resetPassword(resetData);
		} catch (err: any) {
			error.value = err.message || 'Error al restablecer la contraseña';
			throw err;
		} finally {
			isLoading.value = false;
		}
	};

	const initializeAuth = (): void => {
		const storedToken = getAccessToken();
		const storedRefreshToken = getRefreshToken();
		const storedUser = getStoredUser();

		if (storedToken && storedUser) {
			token.value = storedToken;
			refreshToken.value = storedRefreshToken;
			user.value = storedUser;
			return;
		}

		if (storedToken || storedRefreshToken) {
			clearAuthData();
		}
	};

	const clearError = (): void => {
		error.value = null;
	};

	const updateUserData = (partial: Partial<User>): void => {
		if (!user.value) return;
		user.value = { ...user.value, ...partial };
		updateStoredUser(user.value);
	};

	return {
		// State
		user,
		token,
		isLoading,
		error,
		// Getters
		isAuthenticated,
		userRole,
		branchId,
		branchName,
		userName,
		isSuperadmin,
		isAdmin,
		isCashier,
		isKitchen,
		isDeliveryman,
		canManageUsers,
		canManageProducts,
		canCancelOrders,
		canManageExpenses,
		canViewAllBranches,
		// Actions
		changePassword,
		login,
		setAuthData,
		logout,
		refreshAccessToken,
		initializeAuth,
		clearError,
		forgotPassword,
		resetPassword,
		updateUserData,
	};
});
