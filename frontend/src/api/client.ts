// 유일한 fetch 호출 지점(L-13). 인증 헤더, 타임존, 401 재발급(AA-01)을 여기서 처리한다.
import { getBrowserTimeZone } from '../lib/datetime.ts';
import { ERROR_MESSAGES, MESSAGES } from '../lib/labels.ts';
import { logger } from '../lib/logger.ts';
import type { AuthResponse, ErrorBody } from './types.ts';

export const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
export const UNKNOWN_ERROR_CODE = 'UNKNOWN_ERROR';
const NETWORK_ERROR_MESSAGE = MESSAGES.NETWORK_ERROR;
const UNKNOWN_ERROR_MESSAGE = MESSAGES.UNKNOWN_ERROR;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

type QueryValue = string | number | boolean | null | undefined | readonly (string | number)[];

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, QueryValue>;
  signal?: AbortSignal;
  auth?: boolean;
}

export interface AuthBridge {
  getAccessToken(): string | null;
  onSession(session: AuthResponse): void;
  onSessionLost(): void;
}

let bridge: AuthBridge | null = null;
let refreshing: Promise<AuthResponse> | null = null;

export function configureAuthBridge(next: AuthBridge | null): void {
  bridge = next;
}

export function resetApiClient(): void {
  bridge = null;
  refreshing = null;
}

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === null || value === undefined) continue;
    if (Array.isArray(value)) value.forEach((v) => params.append(key, String(v)));
    else params.append(key, String(value));
  }
  const qs = params.toString();
  return `${base}${path}${qs ? `?${qs}` : ''}`;
}

async function send(
  path: string,
  options: ApiRequestOptions,
  token: string | null,
): Promise<Response> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Timezone': getBrowserTimeZone(),
  };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await globalThis.fetch(buildUrl(path, options.query), {
      method,
      headers,
      credentials: 'include',
      signal: options.signal,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause;
    logger.warn(`api ${method} ${path} -> network error`, { path, method });
    throw new ApiError(0, NETWORK_ERROR_CODE, NETWORK_ERROR_MESSAGE);
  }
  logger.debug(`api ${method} ${path} -> ${res.status}`, { path, method, status: res.status });
  return res;
}

async function toApiError(res: Response): Promise<ApiError> {
  try {
    const { error } = (await res.json()) as ErrorBody;
    if (typeof error.code === 'string' && typeof error.message === 'string') {
      // 한국어 외에는 코드별 번역 문구를 쓰고, 없으면 서버 문구를 그대로 둔다.
      return new ApiError(res.status, error.code, ERROR_MESSAGES[error.code] ?? error.message);
    }
  } catch {
    // 본문이 JSON이 아니거나 형식이 다르면 아래 UNKNOWN으로 처리한다.
  }
  return new ApiError(res.status, UNKNOWN_ERROR_CODE, UNKNOWN_ERROR_MESSAGE);
}

async function parse<T>(res: Response): Promise<T> {
  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as T;
  try {
    return (await res.json()) as T;
  } catch {
    throw new ApiError(res.status, UNKNOWN_ERROR_CODE, UNKNOWN_ERROR_MESSAGE);
  }
}

async function doRefresh(): Promise<AuthResponse> {
  logger.debug('refresh start');
  try {
    const session = await parse<AuthResponse>(
      await send('/auth/refresh', { method: 'POST' }, null),
    );
    logger.info('refresh ok');
    bridge?.onSession(session);
    return session;
  } catch (err) {
    if (err instanceof ApiError) {
      logger.warn('refresh failed', { status: err.status, code: err.code });
      if (err.status === 401) {
        logger.warn('session lost');
        bridge?.onSessionLost();
      }
    }
    throw err;
  }
}

export function refreshSession(): Promise<AuthResponse> {
  if (refreshing) {
    logger.debug('refresh joined');
    return refreshing;
  }
  const p = doRefresh().finally(() => {
    if (refreshing === p) refreshing = null;
  });
  refreshing = p;
  return p;
}

export async function apiFetch<T = void>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const useAuth = options.auth !== false;
  let token = useAuth ? (bridge?.getAccessToken() ?? null) : null;
  const res = await send(path, options, token);
  if (res.status !== 401 || !useAuth || path.startsWith('/auth/')) return parse<T>(res);

  logger.info('401 detected', { path });
  const current = bridge?.getAccessToken() ?? null;
  // 이미 다른 요청이 재발급했다면(토큰이 바뀜) 재발급 없이 새 토큰으로 재시도한다.
  token = current !== token ? current : (await refreshSession()).accessToken;
  return parse<T>(await send(path, options, token));
}
