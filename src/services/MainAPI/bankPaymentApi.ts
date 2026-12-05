// src/services/MainAPI/bankPaymentApi.ts
import { BaseApi } from './baseApi';
import { orderMutationConfig, type OrderMutationSnapshot } from './orderMutation';
import type {
    PagedResult,
} from '@/types/common';
import type {
    BankPayment,
    BankPaymentFilters,
    BankReconciliationDetail,
    BankReconciliationRunStatus,
    CreateBankPaymentDto,
    UnassignedBankAlert,
    VerifyBankPaymentDto,
} from '@/types/bank';

export interface OutlookReconciliationStatus {
    connected: boolean
    credentialWarning: { expiresAtUtc: string; expired: boolean } | null
}

class BankPaymentApi extends BaseApi {

    getReconciliationBanks() {
        return this.get<number[]>('/bankpayments/reconciliation/availability')
    }

    getOutlookStatus(signal: AbortSignal) {
        return this.get<OutlookReconciliationStatus | null>(
            '/bankpayments/reconciliation/outlook/status',
            { branchScope: 'none', signal },
        )
    }

    connectOutlook() {
        return this.post<{ url: string }>('/bankpayments/reconciliation/outlook/connect', {}, { branchScope: 'none' })
    }

    getReconciliation(paymentId: number) {
        return this.get<BankReconciliationDetail>(`/bankpayments/reconciliation/${paymentId}`)
    }

    getUnassignedAlerts(bankId: number, date: string, page: number, signal: AbortSignal) {
        return this.get<PagedResult<UnassignedBankAlert>>('/bankpayments/reconciliation/unassigned', {
            params: { bankId, date, page }, signal,
        })
    }

    requestReconciliationRun(bankId: number, date: string) {
        return this.post<BankReconciliationRunStatus>('/bankpayments/reconciliation/reprocess', { bankId, date })
    }

    getReconciliationRun(bankId: number, date: string, signal: AbortSignal) {
        return this.get<BankReconciliationRunStatus | null>('/bankpayments/reconciliation/reprocess', {
            params: { bankId, date }, signal,
        })
    }

    confirmReconciliationRun(bankId: number, date: string, paymentIds: number[], exactReprocess = false) {
        return this.post<{ confirmed: number; skipped: number; run: BankReconciliationRunStatus }>(
            '/bankpayments/reconciliation/reprocess/confirm', { bankId, date, paymentIds, exactReprocess },
        )
    }

    linkReceipt(paymentId: number, messageId: number) {
        return this.post<void>(`/bankpayments/reconciliation/${paymentId}/receipt/${messageId}`, {})
    }

    confirmReconciliation(paymentId: number, alertId: number) {
        return this.post<void>(`/bankpayments/reconciliation/${paymentId}/confirm/${alertId}`, {})
    }

    // 1. Obtener pagos bancarios con filtros y paginación
    async getBankPayments(
        filters?: BankPaymentFilters, signal?: AbortSignal
    ): Promise<PagedResult<BankPayment>> {
        // Mapear parámetros de frontend (camelCase) a backend (PascalCase)
        const params: any = {};
        if (filters) {
            if (filters.orderId != null) params.OrderId = filters.orderId;
            if (filters.bankId != null) params.BankId = filters.bankId;
            if (filters.branchId !== undefined) params.BranchId = filters.branchId;
            if (filters.verified !== undefined) params.Verified = filters.verified;
            if (filters.fromDate) params.FromDate = filters.fromDate;
            if (filters.toDate) params.ToDate = filters.toDate;
            params.Page = filters.page || 1;
            params.PageSize = filters.pageSize || 10;
            if (filters.sortBy) params.SortBy = filters.sortBy;
            if (filters.sortOrder) params.SortOrder = filters.sortOrder;
        }

        return this.get<PagedResult<BankPayment>>('/bankpayments', {
            params, signal,
        });
    }

    // 2. Obtener pago bancario por ID
    async getBankPaymentById(id: number): Promise<BankPayment> {
        return this.get<BankPayment>(`/bankpayments/${id}`);
    }

    // 3. Obtener pagos no verificados
    async getUnverifiedBankPayments(): Promise<BankPayment[]> {
        return this.get<BankPayment[]>('/bankpayments/unverified');
    }

    // 4. Crear pago bancario
    async createBankPayment(
        payload: CreateBankPaymentDto,
        snapshot?: OrderMutationSnapshot
    ): Promise<BankPayment> {
        return this.post<BankPayment>('/bankpayments', payload, orderMutationConfig(snapshot));
    }

    // 5. Verificar pago bancario
    async verifyBankPayment(
        id: number,
        payload?: VerifyBankPaymentDto,
        snapshot?: OrderMutationSnapshot
    ): Promise<string> {
        return this.post<string>(`/bankpayments/${id}/verify`, payload || {}, orderMutationConfig(snapshot));
    }

    // 6. Desverificar pago bancario
    async unverifyBankPayment(id: number, snapshot?: OrderMutationSnapshot): Promise<string> {
        return this.post<string>(`/bankpayments/${id}/unverify`, {}, orderMutationConfig(snapshot));
    }

    async unverifyBankPaymentsByDate(bankId: number, date: string): Promise<{ count: number; message: string }> {
        return this.post<{ count: number; message: string }>(`/bankpayments/unverify-by-date/${date}`, { bankId });
    }



    // 8. Actualizar monto de pago bancario
    async updateBankPayment(id: number, amount: number, snapshot?: OrderMutationSnapshot): Promise<BankPayment> {
        return this.put<BankPayment>(`/bankpayments/${id}`, { amount }, orderMutationConfig(snapshot));
    }

    // Alias para mantener consistencia con el plan
    async verify(id: number, snapshot?: OrderMutationSnapshot): Promise<void> {
        await this.verifyBankPayment(id, undefined, snapshot);
    }

    async unverify(id: number, snapshot?: OrderMutationSnapshot): Promise<void> {
        await this.unverifyBankPayment(id, snapshot);
    }

    async update(id: number, amount: number, snapshot?: OrderMutationSnapshot): Promise<BankPayment> {
        return this.updateBankPayment(id, amount, snapshot);
    }

    // 9. Eliminar pago bancario
    async deletePayment(id: number, snapshot?: OrderMutationSnapshot): Promise<void> {
        await this.delete(`/bankpayments/${id}`, orderMutationConfig(snapshot))
    }
}

export const bankPaymentApi = new BankPaymentApi();
