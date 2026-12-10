import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import {
  ApiError,
  NETWORK_ERROR_CODE,
  UNKNOWN_ERROR_CODE,
  apiFetch,
  configureAuthBridge,
  refreshSession,
  resetApiClient,
  type AuthBridge,
} from './client';
import type { AuthResponse } from './types';
import { getBrowserTimeZone } from '../lib/datetime';
import {
  authResponse,
  callOf,
  callsTo,
  deferred,
  errorResponse,
  headerOf,
  jsonResponse,
  routeFetch,
  stubFetch,
} from '../test/helpers';

let fetchMock: Mock;

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
});

function setupBridge(initial: string | null = 'T0') {
  const state = { token: initial };
  const bridge: AuthBridge = {
    getAccessToken: vi.fn(() => state.token),
    onSession: vi.fn((s: AuthResponse) => {
      state.token = s.accessToken;
    }),
    onSessionLost: vi.fn(() => {
      state.token = null;
    }),
  };
  configureAuthBridge(bridge);
  return { state, bridge };
}

/** Bearer T0 이면 401, 그 외 토큰이면 200. 재발급은 T1 발급. */
function routesExpireT0(refreshCount: { n: number }) {
  return {
    'GET /schedules': (init: RequestInit | undefined) =>
      headerOf(init, 'Authorization') === 'Bearer T0'
        ? errorResponse(401, 'AUTH_TOKEN_EXPIRED', '만료')
        : jsonResponse({ ok: true }),
    'POST /auth/refresh': () => {
      refreshCount.n += 1;
      return jsonResponse(authResponse('T1'));
    },
  };
}

describe('NFR-09 요청 공통 헤더', () => {
  it('NFR-09 모든 요청에 credentials include, Accept, X-Timezone을 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }));
    await apiFetch('/schedules');
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/schedules');
    expect(init?.credentials).toBe('include');
    expect(headerOf(init, 'Accept')).toBe('application/json');
    expect(headerOf(init, 'X-Timezone')).toBe(getBrowserTimeZone());
    expect((init?.method ?? 'GET').toUpperCase()).toBe('GET');
  });

  it('NFR-09 토큰이 있으면 Bearer를 붙이고 없으면 붙이지 않는다', async () => {
    fetchMock.mockImplementation(async () => jsonResponse({}));
    setupBridge('abc');
    await apiFetch('/schedules');
    expect(headerOf(callOf(fetchMock, 0)[1], 'Authorization')).toBe('Bearer abc');

    resetApiClient();
    await apiFetch('/schedules');
    expect(headerOf(callOf(fetchMock, 1)[1], 'Authorization')).toBeNull();

    setupBridge(null);
    await apiFetch('/schedules');
    expect(headerOf(callOf(fetchMock, 2)[1], 'Authorization')).toBeNull();
  });

  it('NFR-09 auth:false면 토큰이 있어도 Bearer를 붙이지 않는다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));
    setupBridge('abc');
    await apiFetch('/something', { auth: false });
    expect(headerOf(callOf(fetchMock, 0)[1], 'Authorization')).toBeNull();
  });

  it('NFR-09 body는 JSON으로 직렬화하고 Content-Type을 지정한다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));
    await apiFetch('/schedules', { method: 'POST', body: { title: '회의' } });
    const [, init] = callOf(fetchMock, 0);
    expect(init?.method).toBe('POST');
    expect(headerOf(init, 'Content-Type')).toContain('application/json');
    expect(JSON.parse(String(init?.body))).toEqual({ title: '회의' });
  });

  it('NFR-09 signal을 fetch에 전달한다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));
    const controller = new AbortController();
    await apiFetch('/schedules', { signal: controller.signal });
    expect(callOf(fetchMock, 0)[1]?.signal).toBe(controller.signal);
  });
});

describe('NFR-09 query와 기본 경로', () => {
  it('NFR-09 query는 null·undefined를 생략하고 배열은 같은 키를 반복한다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));
    await apiFetch('/schedules', {
      query: { a: 1, b: null, c: undefined, d: 'x y', f: false, ids: ['1', 2] },
    });
    const url = new URL(callOf(fetchMock, 0)[0], 'http://localhost');
    expect(url.pathname).toBe('/api/v1/schedules');
    expect(url.searchParams.get('a')).toBe('1');
    expect(url.searchParams.has('b')).toBe(false);
    expect(url.searchParams.has('c')).toBe(false);
    expect(url.searchParams.get('d')).toBe('x y');
    expect(url.searchParams.get('f')).toBe('false');
    expect(url.searchParams.getAll('ids')).toEqual(['1', '2']);
  });

  it('NFR-09 query가 비어 있으면 물음표를 붙이지 않는다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));
    await apiFetch('/schedules', { query: { a: null } });
    expect(callOf(fetchMock, 0)[0]).toBe('/api/v1/schedules');
  });

  it('NFR-09 VITE_API_BASE_URL을 호출 시점에 읽고 끝 슬래시를 제거한다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.test/v2/');
    await apiFetch('/schedules');
    expect(callOf(fetchMock, 0)[0]).toBe('https://api.example.test/v2/schedules');
  });
});

describe('NFR-09 응답과 오류 처리', () => {
  it('NFR-09 성공 응답은 JSON을 반환한다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ n: 1 }));
    await expect(apiFetch<{ n: number }>('/x')).resolves.toEqual({ n: 1 });
  });

  it('NFR-09 204 응답은 undefined를 반환한다', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(apiFetch('/x', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('NFR-09 오류 본문을 ApiError(status, code, message)로 파싱한다', async () => {
    fetchMock.mockResolvedValue(errorResponse(404, 'SCHEDULE_NOT_FOUND', '일정이 없습니다.'));
    const error = await apiFetch('/schedules/1').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({
      name: 'ApiError',
      status: 404,
      code: 'SCHEDULE_NOT_FOUND',
      message: '일정이 없습니다.',
    });
  });

  it('NFR-09 JSON이 아닌 오류 본문은 UNKNOWN_ERROR와 실제 status로 던진다', async () => {
    fetchMock.mockResolvedValue(new Response('<html>Bad Gateway</html>', { status: 502 }));
    const error = await apiFetch('/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 502, code: UNKNOWN_ERROR_CODE });
    expect((error as ApiError).message.length).toBeGreaterThan(0);
  });

  it('NFR-09 오류 형태가 다른 JSON 본문도 UNKNOWN_ERROR로 던진다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ foo: 'bar' }, 500));
    await expect(apiFetch('/x')).rejects.toMatchObject({ status: 500, code: UNKNOWN_ERROR_CODE });
  });

  it('NFR-09 fetch가 throw하면 NETWORK_ERROR(status 0)로 던진다', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const error = await apiFetch('/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 0,
      code: NETWORK_ERROR_CODE,
      message: '서버에 연결할 수 없습니다.',
    });
  });
});

describe('AA-01 401 재발급과 재시도', () => {
  it('AA-01 401이면 재발급 1회 후 새 토큰으로 원요청을 재시도한다', async () => {
    const count = { n: 0 };
    routeFetch(fetchMock, routesExpireT0(count));
    const { bridge } = setupBridge('T0');

    await expect(apiFetch('/schedules')).resolves.toEqual({ ok: true });

    expect(count.n).toBe(1);
    const schedules = callsTo(fetchMock, 'GET /schedules');
    expect(schedules).toHaveLength(2);
    expect(headerOf(schedules[0], 'Authorization')).toBe('Bearer T0');
    expect(headerOf(schedules[1], 'Authorization')).toBe('Bearer T1');
    expect(bridge.onSession).toHaveBeenCalledTimes(1);
    expect(bridge.onSession).toHaveBeenCalledWith(authResponse('T1'));
    expect(bridge.onSessionLost).not.toHaveBeenCalled();
  });

  it('AA-01 재발급 요청에는 Bearer를 붙이지 않는다', async () => {
    routeFetch(fetchMock, routesExpireT0({ n: 0 }));
    setupBridge('T0');
    await apiFetch('/schedules');
    const [refreshInit] = callsTo(fetchMock, 'POST /auth/refresh');
    expect(headerOf(refreshInit, 'Authorization')).toBeNull();
    expect(refreshInit.credentials).toBe('include');
  });

  it('AA-01 동시에 401이 여러 건이어도 재발급은 1건이다', async () => {
    const count = { n: 0 };
    const gate = deferred<Response>();
    const routes = routesExpireT0(count);
    routeFetch(fetchMock, {
      ...routes,
      'POST /auth/refresh': async () => {
        count.n += 1;
        return gate.promise;
      },
    });
    setupBridge('T0');

    const all = Promise.all([
      apiFetch('/schedules'),
      apiFetch('/schedules'),
      apiFetch('/schedules'),
    ]);
    await vi.waitFor(() => expect(count.n).toBe(1));
    gate.resolve(jsonResponse(authResponse('T1')));
    await expect(all).resolves.toHaveLength(3);

    expect(count.n).toBe(1);
    expect(callsTo(fetchMock, 'GET /schedules')).toHaveLength(6);
  });

  it('AA-01 이미 재발급된 뒤 도착한 늦은 401은 재발급 없이 새 토큰으로 재시도한다', async () => {
    const first = deferred<Response>();
    const { state } = setupBridge('T0');
    let schedulesCalls = 0;
    routeFetch(fetchMock, {
      'GET /schedules': (init) => {
        schedulesCalls += 1;
        if (schedulesCalls === 1) return first.promise;
        return headerOf(init, 'Authorization') === 'Bearer T1'
          ? jsonResponse({ ok: true })
          : errorResponse(401, 'X', 'x');
      },
      'POST /auth/refresh': () => jsonResponse(authResponse('T2')),
    });

    const pending = apiFetch('/schedules');
    await vi.waitFor(() => expect(schedulesCalls).toBe(1));
    state.token = 'T1'; // 다른 요청이 그 사이 재발급을 마쳤다
    first.resolve(errorResponse(401, 'AUTH_TOKEN_EXPIRED', '만료'));

    await expect(pending).resolves.toEqual({ ok: true });
    expect(callsTo(fetchMock, 'POST /auth/refresh')).toHaveLength(0);
    expect(callsTo(fetchMock, 'GET /schedules')).toHaveLength(2);
  });

  it('AA-01 재시도 후에도 401이면 ApiError를 던지고 재발급을 반복하지 않는다', async () => {
    const { bridge } = setupBridge('T0');
    routeFetch(fetchMock, {
      'GET /schedules': () => errorResponse(401, 'AUTH_TOKEN_INVALID', '무효'),
      'POST /auth/refresh': () => jsonResponse(authResponse('T1')),
    });

    await expect(apiFetch('/schedules')).rejects.toMatchObject({
      status: 401,
      code: 'AUTH_TOKEN_INVALID',
    });
    expect(callsTo(fetchMock, 'POST /auth/refresh')).toHaveLength(1);
    expect(callsTo(fetchMock, 'GET /schedules')).toHaveLength(2);
    expect(bridge.onSessionLost).not.toHaveBeenCalled();
  });

  it('AA-01 /auth/login 401은 재발급 없이 호출자에게 던진다', async () => {
    const { bridge } = setupBridge('T0');
    routeFetch(fetchMock, {
      'POST /auth/login': () =>
        errorResponse(401, 'AUTH_INVALID_CREDENTIALS', '아이디 또는 비밀번호'),
    });
    await expect(
      apiFetch('/auth/login', { method: 'POST', auth: false, body: {} }),
    ).rejects.toMatchObject({ status: 401, code: 'AUTH_INVALID_CREDENTIALS' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(bridge.onSessionLost).not.toHaveBeenCalled();
  });

  it('AA-01 /auth/ 경로는 auth 기본값이어도 401에서 재발급하지 않는다', async () => {
    setupBridge('T0');
    routeFetch(fetchMock, { 'GET /auth/me': () => errorResponse(401, 'X', 'x') });
    await expect(apiFetch('/auth/me')).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('AA-01 auth:false 요청은 401이어도 재발급하지 않는다', async () => {
    setupBridge('T0');
    routeFetch(fetchMock, { 'GET /public': () => errorResponse(401, 'X', 'x') });
    await expect(apiFetch('/public', { auth: false })).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('AA-01 브리지가 없어도 401은 재발급 없이 ApiError로 던진다', async () => {
    routeFetch(fetchMock, { 'GET /schedules': () => errorResponse(401, 'X', 'x') });
    await expect(apiFetch('/schedules')).rejects.toBeInstanceOf(ApiError);
  });
});

describe('SC-02 R5 재발급 실패', () => {
  it('SC-02 R5 재발급이 401이면 onSessionLost를 1회 호출하고 대기 요청 모두 reject한다', async () => {
    const { bridge } = setupBridge('T0');
    const gate = deferred<Response>();
    let refreshCalls = 0;
    routeFetch(fetchMock, {
      'GET /schedules': () => errorResponse(401, 'AUTH_TOKEN_EXPIRED', '만료'),
      'POST /auth/refresh': () => {
        refreshCalls += 1;
        return gate.promise;
      },
    });

    const results = Promise.allSettled([apiFetch('/schedules'), apiFetch('/schedules')]);
    await vi.waitFor(() => expect(refreshCalls).toBe(1));
    gate.resolve(errorResponse(401, 'AUTH_REFRESH_INVALID', '세션 만료'));
    const settled = await results;

    expect(settled.map((r) => r.status)).toEqual(['rejected', 'rejected']);
    for (const r of settled) {
      expect((r as PromiseRejectedResult).reason).toMatchObject({
        status: 401,
        code: 'AUTH_REFRESH_INVALID',
      });
    }
    expect(refreshCalls).toBe(1);
    expect(bridge.onSessionLost).toHaveBeenCalledTimes(1);
    expect(bridge.onSession).not.toHaveBeenCalled();
  });

  it('SC-02 R5 재발급이 5xx면 onSessionLost를 호출하지 않고 ApiError만 전파한다', async () => {
    const { bridge } = setupBridge('T0');
    routeFetch(fetchMock, {
      'GET /schedules': () => errorResponse(401, 'AUTH_TOKEN_EXPIRED', '만료'),
      'POST /auth/refresh': () => errorResponse(503, 'SERVICE_UNAVAILABLE', '점검 중'),
    });
    await expect(apiFetch('/schedules')).rejects.toMatchObject({ status: 503 });
    expect(bridge.onSessionLost).not.toHaveBeenCalled();
  });

  it('SC-02 R5 재발급이 네트워크 오류면 onSessionLost를 호출하지 않는다', async () => {
    const { bridge } = setupBridge('T0');
    routeFetch(fetchMock, {
      'GET /schedules': () => errorResponse(401, 'AUTH_TOKEN_EXPIRED', '만료'),
      'POST /auth/refresh': () => {
        throw new TypeError('Failed to fetch');
      },
    });
    await expect(apiFetch('/schedules')).rejects.toMatchObject({
      status: 0,
      code: NETWORK_ERROR_CODE,
    });
    expect(bridge.onSessionLost).not.toHaveBeenCalled();
  });
});

describe('AA-01 refreshSession', () => {
  it('AA-01 refreshSession은 POST /auth/refresh를 쿠키 포함으로 호출하고 onSession에 전달한다', async () => {
    const { bridge } = setupBridge(null);
    fetchMock.mockResolvedValue(jsonResponse(authResponse('N1')));
    await expect(refreshSession()).resolves.toEqual(authResponse('N1'));
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/auth/refresh');
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('include');
    expect(bridge.onSession).toHaveBeenCalledWith(authResponse('N1'));
  });

  it('AA-01 진행 중인 재발급에는 합류하고 끝나면 새로 시작한다', async () => {
    setupBridge(null);
    const gate = deferred<Response>();
    fetchMock.mockReturnValueOnce(gate.promise);
    const p1 = refreshSession();
    const p2 = refreshSession();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    gate.resolve(jsonResponse(authResponse('N1')));
    await expect(Promise.all([p1, p2])).resolves.toEqual([authResponse('N1'), authResponse('N1')]);

    fetchMock.mockResolvedValueOnce(jsonResponse(authResponse('N2')));
    await expect(refreshSession()).resolves.toEqual(authResponse('N2'));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('AA-01 refreshSession이 401로 실패해도 다음 호출은 다시 시도한다', async () => {
    const { bridge } = setupBridge(null);
    fetchMock.mockResolvedValueOnce(errorResponse(401, 'AUTH_REFRESH_INVALID', '만료'));
    await expect(refreshSession()).rejects.toMatchObject({ status: 401 });
    expect(bridge.onSessionLost).toHaveBeenCalledTimes(1);
    fetchMock.mockResolvedValueOnce(jsonResponse(authResponse('N1')));
    await expect(refreshSession()).resolves.toEqual(authResponse('N1'));
  });

  it('AA-01 resetApiClient는 브리지와 진행 중 재발급을 초기화한다', async () => {
    const { bridge } = setupBridge('T0');
    resetApiClient();
    fetchMock.mockResolvedValue(jsonResponse({}));
    await apiFetch('/x');
    expect(bridge.getAccessToken).not.toHaveBeenCalled();
    expect(headerOf(callOf(fetchMock, 0)[1], 'Authorization')).toBeNull();
  });

  it('AA-01 configureAuthBridge(null)은 브리지를 해제한다', async () => {
    const { bridge } = setupBridge('T0');
    configureAuthBridge(null);
    fetchMock.mockResolvedValue(jsonResponse({}));
    await apiFetch('/x');
    expect(bridge.getAccessToken).not.toHaveBeenCalled();
  });
});
