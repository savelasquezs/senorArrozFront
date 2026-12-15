import type { AccountType } from './employeeLeave';

export const UserRole = {
  SUPERADMIN: 'Superadmin', ADMIN: 'Admin', CASHIER: 'Cashier', KITCHEN: 'Kitchen', DELIVERYMAN: 'Deliveryman',
} as const;
export type UserRoleType = (typeof UserRole)[keyof typeof UserRole];
export interface User {
  id: number; name: string; email: string; phone: string; active: boolean; role: UserRoleType;
  /** Ausente solo en sesiones anteriores a la migración; nunca implica Terminal. */
  accountType?: AccountType;
  branchId: number; branchName: string; branchAddress?: string; branchPhone1?: string;
  branchPhone2?: string | null; branchLatitude?: number | null; branchLongitude?: number | null; profileImageUrl?: string;
}
export type MfaChannel = 'whatsapp' | 'email';
export interface MfaChallenge {
  id: string; codeId: string | null; channel: MfaChannel | null; channels: MfaChannel[]; expiresIn: number;
  trustedDeviceHours?: number;
}
export interface MfaSettings {
  channels: MfaChannel[]; canAddEmail: boolean; recoveryCodesLeft: number; trustedDevicesCount?: number;
}
export interface LoginResponse { token: string; refreshToken: string; expiresAt: string; user: User; recoveryCodes?: string[] }
export type LoginResult = LoginResponse | { mfa: MfaChallenge };
export interface LoginCredentials {
  email: string; password?: string; mfaId?: string; mfaCodeId?: string;
  mfaChannel?: MfaChannel; mfaCode?: string; recoveryCode?: string;
  trustDevice?: boolean;
}
export interface ApiError { message: string; code?: string; details?: any }
export interface ChangePasswordCredentials { currentPassword: string; newPassword: string; confirmPassword: string }
export interface resetPasswordCredentials { token: string; email: string; newPassword: string; confirmPassword: string }
