// src/services/authApi.ts
import { BaseApi } from './baseApi';
import type {
	LoginCredentials,
	LoginResponse,
	LoginResult,
	MfaChallenge,
	MfaSettings,
	ChangePasswordCredentials,
} from '@/types/auth';

class AuthApi extends BaseApi {
	async login(credentials: LoginCredentials): Promise<LoginResult> {
		try {
			const response = await this.api.post('/auth/login', { ...credentials, supportsMfa: true }, { branchScope: 'none' });
			return response.data;
		} catch (error: any) {
			throw this.handleError(error);
		}
	}

	async mfaSettings(): Promise<MfaSettings> {
		return (await this.api.get('/auth/mfa', { branchScope: 'none' })).data;
	}

	async startMfaEmail(password: string): Promise<MfaChallenge> {
		try {
			return (await this.api.post('/auth/mfa/email/start', { password }, { branchScope: 'none' })).data;
		} catch (error) {
			throw this.handleError(error);
		}
	}

	async verifyMfaEmail(id: string, codeId: string, code: string): Promise<void> {
		try {
			await this.api.post('/auth/mfa/email/verify', { id, codeId, code }, { branchScope: 'none' });
		} catch (error) {
			throw this.handleError(error);
		}
	}

	async logout(refreshToken: string): Promise<void> {
		try {
			await this.api.post('/auth/logout', { refreshToken }, { branchScope: 'none' });
		} catch (error: any) {
			throw this.handleError(error);
		}
	}

	async refreshToken(refreshToken: string): Promise<LoginResponse> {
		try {
			const response = await this.api.post('/auth/refresh', { refreshToken }, { branchScope: 'none' });
			return response.data;
		} catch (error: any) {
			throw this.handleError(error);
		}
	}

	async changePassword(passwordData: ChangePasswordCredentials): Promise<void> {
		try {
			await this.api.post('/auth/change-password', passwordData, { branchScope: 'none' });
		} catch (error: any) {
			throw this.handleError(error);
		}
	}

	async forgotPassword(email: string): Promise<{ message: string }> {
		try {
			const response = await this.api.post('/auth/forgot-password', { email }, {
				timeout: 30000,
				branchScope: 'none',
			});
			return response.data;
		} catch (error: any) {
			throw this.handleError(error);
		}
	}

	async resetPassword(resetData: {
		token: string;
		email: string;
		newPassword: string;
		confirmPassword: string;
	}): Promise<void> {
		try {
			await this.api.post('/auth/reset-password', resetData, {
				timeout: 30000,
				branchScope: 'none',
			});
		} catch (error: any) {
			throw this.handleError(error);
		}
	}
}

export const authApi = new AuthApi();
