import { apiFetch, refreshSession } from './client.ts';
import type { AuthResponse, LoginRequest, SignupRequest } from './types.ts';

export function signup(input: SignupRequest): Promise<AuthResponse> {
  return apiFetch<AuthResponse>('/auth/signup', { method: 'POST', body: input, auth: false });
}

export function login(input: LoginRequest): Promise<AuthResponse> {
  return apiFetch<AuthResponse>('/auth/login', { method: 'POST', body: input, auth: false });
}

export function logout(): Promise<void> {
  return apiFetch('/auth/logout', { method: 'POST', auth: false });
}

export function deleteAccount(): Promise<void> {
  return apiFetch('/account', { method: 'DELETE' });
}

export function refresh(): Promise<AuthResponse> {
  return refreshSession();
}
