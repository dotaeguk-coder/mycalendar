import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { configureAuthBridge, refreshSession, resetApiClient } from './client';
import { deleteAccount, login, logout, refresh, signup } from './auth';
import {
  authResponse,
  callOf,
  deferred,
  errorResponse,
  headerOf,
  jsonResponse,
  stubFetch,
} from '../test/helpers';

let fetchMock: Mock;

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
  configureAuthBridge({
    getAccessToken: () => 'T-existing',
    onSession: vi.fn(),
    onSessionLost: vi.fn(),
  });
});

describe('FR-01 auth API', () => {
  it('FR-01 login은 POST /auth/login에 본문을 보내고 Bearer·clientType을 보내지 않는다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(authResponse('L1')));
    await expect(login({ loginId: 'hong', password: 'pw-1234!' })).resolves.toEqual(
      authResponse('L1'),
    );
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/auth/login');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ loginId: 'hong', password: 'pw-1234!' });
    expect(headerOf(init, 'Authorization')).toBeNull();
  });

  it('FR-01 login 401은 재발급 없이 ApiError로 던진다', async () => {
    fetchMock.mockResolvedValue(errorResponse(401, 'AUTH_INVALID_CREDENTIALS', '틀림'));
    await expect(login({ loginId: 'a', password: 'b' })).rejects.toMatchObject({
      status: 401,
      code: 'AUTH_INVALID_CREDENTIALS',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('FR-01 signup은 POST /auth/signup에 본문을 보내고 Bearer를 보내지 않는다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(authResponse('S1'), 201));
    const input = { loginId: 'new', password: 'pw-1234!', displayName: '새 사용자' };
    await expect(signup(input)).resolves.toEqual(authResponse('S1'));
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/auth/signup');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual(input);
    expect(headerOf(init, 'Authorization')).toBeNull();
  });

  it('FR-01 logout은 POST /auth/logout을 호출하고 204면 undefined를 반환한다', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(logout()).resolves.toBeUndefined();
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/auth/logout');
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('include');
    expect(headerOf(init, 'Authorization')).toBeNull();
  });

  it('AA-01 refresh는 진행 중인 재발급에 합류한다', async () => {
    const gate = deferred<Response>();
    fetchMock.mockReturnValueOnce(gate.promise);
    const p1 = refreshSession();
    const p2 = refresh();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    gate.resolve(jsonResponse(authResponse('R1')));
    await expect(Promise.all([p1, p2])).resolves.toEqual([authResponse('R1'), authResponse('R1')]);
  });

  it('FR-05 deleteAccount는 DELETE /account를 Bearer와 함께 보내고 204면 undefined를 반환한다', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(deleteAccount()).resolves.toBeUndefined();
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/account');
    expect(init?.method).toBe('DELETE');
    expect(headerOf(init, 'Authorization')).toBe('Bearer T-existing');
  });

  it('FR-01 login 429 AUTH_TOO_MANY_ATTEMPTS는 ApiError로 던진다', async () => {
    fetchMock.mockResolvedValue(errorResponse(429, 'AUTH_TOO_MANY_ATTEMPTS', '많음'));
    await expect(login({ loginId: 'a', password: 'b' })).rejects.toMatchObject({
      status: 429,
      code: 'AUTH_TOO_MANY_ATTEMPTS',
    });
  });
});
