export type UserRole = 'OWNER' | 'ADMIN' | 'HELPER' | 'CUSTOMER';

export type AccountStatus = 'ACTIVE' | 'SUSPENDED';

export interface AuthUser {
  id: number;
  email: string;
  role: UserRole;
  account_status: AccountStatus;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: AuthUser;
}

export interface ApiErrorPayload {
  detail?: string;
}