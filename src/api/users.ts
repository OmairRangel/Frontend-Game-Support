import { apiClient } from './client';
import type { PlayerAccount, PlayerStatus, UserAccount } from '../types/users';

function extractArray<T>(payload: unknown, keys: string[]): T[] {
  if (Array.isArray(payload)) {
    return payload as T[];
  }
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    for (const key of keys) {
      if (Array.isArray(obj[key])) {
        return obj[key] as T[];
      }
    }
  }
  return [];
}

export async function getUsers(): Promise<UserAccount[]> {
  const { data } = await apiClient.get<unknown>('/users');
  return extractArray<UserAccount>(data, ['users', 'items', 'data', 'results']);
}

export async function toggleUserStatus(
  userId: number,
  newStatus: 'ACTIVE' | 'SUSPENDED'
): Promise<UserAccount> {
  const { data } = await apiClient.patch<UserAccount>(`/users/${userId}/status`, {
    account_status: newStatus,
  });
  return data;
}

export async function getPlayers(): Promise<PlayerAccount[]> {
  const { data } = await apiClient.get<unknown>('/players');
  return extractArray<PlayerAccount>(data, ['players', 'items', 'data', 'results']);
}

export interface UpdatePlayerStatusPayload {
  player_status: PlayerStatus;
  status_reason?: string | null;
}

export async function updatePlayerStatus(
  playerCode: string,
  payload: UpdatePlayerStatusPayload
): Promise<PlayerAccount> {
  const attempts: Array<() => Promise<{ data: unknown }>> = [
    () => apiClient.patch<unknown>(`/players/${encodeURIComponent(playerCode)}/status`, payload),
    () => apiClient.put<unknown>(`/players/${encodeURIComponent(playerCode)}/status`, payload),
    () => apiClient.patch<unknown>(`/players/${encodeURIComponent(playerCode)}`, payload),
  ];

  let lastError: unknown = null;

  for (const request of attempts) {
    try {
      const { data } = await request();
      if (data && typeof data === 'object') {
        const obj = data as Record<string, unknown>;
        if (obj.player && typeof obj.player === 'object') {
          return obj.player as PlayerAccount;
        }
        return data as PlayerAccount;
      }
      return {
        id: 0,
        player_code: playerCode,
        nickname: '',
        game_username: '',
        player_status: payload.player_status,
        status_reason: payload.status_reason ?? null,
      };
    } catch (err) {
      lastError = err;
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status && status !== 404 && status !== 405) {
        throw err;
      }
    }
  }

  throw lastError;
}