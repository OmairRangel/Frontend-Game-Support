import { apiClient } from './client';

export interface VerifyPlayerCredentialsPayload {
  game_username: string;
  password: string;
}

export interface VerifiedPlayerCode {
  player_code: string;
  nickname: string;
}

export async function verifyPlayerCredentials(
  payload: VerifyPlayerCredentialsPayload
): Promise<VerifiedPlayerCode> {
  const { data } = await apiClient.post<VerifiedPlayerCode>('/players/verify-credentials', {
    game_username: payload.game_username.trim(),
    password: payload.password,
  });
  return data;
}