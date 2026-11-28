import type { UserRole } from './auth';

export type PlayerStatus = 'ACTIVE' | 'IN_REST' | 'BLOCKED' | 'SUSPENDED';

export interface UserAccount {
  id: number;
  email: string;
  full_name?: string;
  role: UserRole;
  account_status: 'ACTIVE' | 'SUSPENDED';
  created_at?: string;
}

export interface PlayerAccount {
  id: number;
  player_code: string;
  nickname: string;
  game_username: string;
  player_status: PlayerStatus;
  status_reason?: string | null;
  created_at?: string;
  updated_at?: string;
}