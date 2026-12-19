// src/services/baseApi.ts
import axios, { CanceledError, type AxiosInstance, type AxiosRequestConfig } from 'axios';
import { getAccessToken, refreshAccessToken } from '@/services/auth/authSession';
import { getStoredUser } from '@/services/auth/authSession';
import { getSelectedBranchIdForRequest } from '@/services/branchContextSession';
import { UserRole } from '@/types/auth';
import { beginOrderMutation, notifyOrderConflict, ORDER_VERSION_CONFLICT } from './orderMutation';
import { WEB_CLIENT_HEADER, WEB_CLIENT_HEADER_VALUE } from '@/constants/deliveryApp';

export type BranchScope = 'selected' | 'all' | 'none';

declare module 'axios' {
	interface AxiosRequestConfig {
		branchScope?: BranchScope;
		_branchContextId?: number | null;
		onOrderVersion?: (orderId: number, version: number) => void;
		_finishOrderMutation?: () => void;
	}

	interface InternalAxiosRequestConfig {
		branchScope?: BranchScope;
		_branchContextId?: number | null;
		onOrderVersion?: (orderId: number, version: number) => void;
		_finishOrderMutation?: () => void;
	}
}

export class BaseApi {
	protected api: AxiosInstance;

	constructor() {
		this.api = axios.create({
			baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8080/api',
			timeout: 10000,
			headers: {
				'Content-Type': 'application/json',
				[WEB_CLIENT_HEADER]: WEB_CLIENT_HEADER_VALUE,
			},
		});

		this.setupInterceptors();
	}

	private setupInterceptors(): void {
		this.api.interceptors.request.use(
			(config) => {
				const token = getAccessToken();
				if (token) {
					config.headers = config.headers ?? {};
					config.headers.Authorization = `Bearer ${token}`;
				}
				const user = getStoredUser();
				const branchScope = config.branchScope ?? 'selected';
				const selectedBranchId = getSelectedBranchIdForRequest();
				if (
					user?.role === UserRole.SUPERADMIN
					&& branchScope === 'selected'
					&& selectedBranchId
				) {
					config.headers = config.headers ?? {};
					config.headers['X-Branch-Id'] = String(selectedBranchId);
					config._branchContextId = selectedBranchId;
				} else if (config.headers) {
					delete config.headers['X-Branch-Id'];
					config._branchContextId = null;
				}
				// FormData: no forzar Content-Type para que el navegador envie multipart con boundary
				if (config.data instanceof FormData && config.headers) {
					delete config.headers['Content-Type'];
				}
				config._finishOrderMutation ??= beginOrderMutation(Number(config.headers?.['X-Order-Id']));
				return config;
			},
			(error) => Promise.reject(error)
		);

		this.api.interceptors.response.use(
			(response) => {
				try {
					const requestBranchId = response.config._branchContextId;
					if (
						requestBranchId
						&& requestBranchId !== getSelectedBranchIdForRequest()
					) {
						throw new CanceledError('La sucursal activa cambió durante la solicitud.');
					}
					const returnedOrderId = Number(response.headers['x-order-id']);
					const returnedVersion = Number(response.headers['x-order-version']);
					response.config.onOrderVersion?.(returnedOrderId, returnedVersion);
					return response;
				} finally {
					response.config._finishOrderMutation?.();
					delete response.config._finishOrderMutation;
				}
			},
			async (error) => {
				const originalRequest = error.config;
				originalRequest?._finishOrderMutation?.();
				if (originalRequest) delete originalRequest._finishOrderMutation;
                const url = String(originalRequest?.url ?? '');
                if (error.response?.status === 409 && error.response?.data?.code === ORDER_VERSION_CONFLICT) {
                    notifyOrderConflict(Number(originalRequest?.headers?.['X-Order-Id']));
                }

				if (
					url.includes('/auth/login') ||
					url.includes('/auth/refresh')
				) {
					return Promise.reject(error);
				}

				if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
					originalRequest._retry = true;
					const rejectedToken = String(originalRequest.headers?.Authorization ?? '').replace(/^Bearer /i, '');
					const token = rejectedToken ? await refreshAccessToken(rejectedToken) : null;

					if (token) {
						originalRequest.headers = originalRequest.headers ?? {};
						originalRequest.headers.Authorization = `Bearer ${token}`;
						return this.api(originalRequest);
					}
				}

				return Promise.reject(error);
			}
		);
	}

	protected handleError(error: any): Error {
		if (error?.code === 'ERR_CANCELED' || error?.__CANCEL__ === true) return error;
		if (error.code === 'ECONNABORTED' || /timeout/i.test(String(error.message ?? ''))) {
			return new Error(
				'El servidor o proveedor externo tardó demasiado en responder. Intenta de nuevo y revisa el estado del servicio.'
			);
		}

		if (error.response) {
			const data = error.response.data;
			if (data?.errors && typeof data.errors === 'object') {
				const validationMessages = Object.values(data.errors)
					.flat()
					.filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
					.map(value => value.trim());
				if (validationMessages.length) {
					return new Error([...new Set(validationMessages)].join('\n'));
				}
			}
			const status: number = error.response.status;
			const message = [data?.message, data?.error, status < 500 ? data?.detail : undefined]
				.find((value): value is string => typeof value === 'string' && value.trim().length > 0);
			if (status === 409 && data?.code === ORDER_VERSION_CONFLICT) {
				return Object.assign(new Error(message ?? 'El pedido cambió mientras lo atendías.'), { code: ORDER_VERSION_CONFLICT });
			}
			const fallback: Record<number, string> = {
				400: 'Revisa los datos del formulario e inténtalo de nuevo.',
				401: 'Vuelve a iniciar sesión para continuar.',
				403: 'Tu cuenta no tiene permiso para hacer este cambio.',
				404: 'El registro ya no está disponible. Actualiza la pantalla.',
				409: 'Los datos cambiaron. Actualiza la pantalla antes de guardar.',
				422: 'Revisa los datos del formulario e inténtalo de nuevo.',
				429: 'Se hicieron demasiados intentos. Espera un momento y vuelve a intentar.',
			};
			return new Error(message ?? fallback[status] ?? 'No se pudo completar la solicitud. Intenta de nuevo.');
		} else if (error.request) {
			return new Error(
				'No se pudo conectar con el servidor. Verifica tu conexión.'
			);
		} else {
			return new Error(error.message || 'Error inesperado');
		}
	}

	async get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
		try {
			const response = await this.api.get(url, config);
			return response.data;
		} catch (error: any) {
			throw this.handleError(error);
		}
	}

	async post<T>(
		url: string,
		data?: any,
		config?: AxiosRequestConfig
	): Promise<T> {
		try {
			const response = await this.api.post(url, data, config);
			return response.data;
		} catch (error: any) {
			throw this.handleError(error);
		}
	}

	async put<T>(
		url: string,
		data?: any,
		config?: AxiosRequestConfig
	): Promise<T> {
		try {
			const response = await this.api.put(url, data, config);
			return response.data;
		} catch (error: any) {
			throw this.handleError(error);
		}
	}

	async patch<T>(
		url: string,
		data?: any,
		config?: AxiosRequestConfig
	): Promise<T> {
		try {
			const response = await this.api.patch(url, data, config);
			return response.data;
		} catch (error: any) {
			throw this.handleError(error);
		}
	}

	async delete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
		try {
			const response = await this.api.delete(url, config);
			return response.data;
		} catch (error: any) {
			throw this.handleError(error);
		}
	}
}
