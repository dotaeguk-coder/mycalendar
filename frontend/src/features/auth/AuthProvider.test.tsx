import { StrictMode } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { apiFetch, resetApiClient, ApiError } from '../../api/client';
import {
  authResponse,
  callsTo,
  deferred,
  errorResponse,
  headerOf,
  jsonResponse,
  routeFetch,
  stubFetch,
} from '../../test/helpers';
import { AuthProvider, useAuth, type AuthContextValue } from './index';

let fetchMock: Mock;
let ctx: AuthContextValue;

function Probe() {
  ctx = useAuth();
  return (
    <div>
      <span data-testid="status">{ctx.status}</span>
      <span data-testid="user">{ctx.user?.displayName ?? ''}</span>
      <span data-testid="ended">{String(ctx.endedByLogout)}</span>
    </div>
  );
}

function renderProvider(strict = false) {
  const tree = (
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree);
}

const status = () => screen.getByTestId('status').textContent;

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
});

describe('AA-02 시작 시 로그인 복원', () => {
  it('AA-02 시작 재발급이 성공하면 authenticated와 user가 된다', async () => {
    routeFetch(fetchMock, { 'POST /auth/refresh': () => jsonResponse(authResponse('T0')) });
    renderProvider();
    expect(status()).toBe('loading');
    await waitFor(() => expect(status()).toBe('authenticated'));
    expect(screen.getByTestId('user')).toHaveTextContent('홍길동');
  });

  it('AA-02 시작 재발급이 401이면 anonymous가 된다', async () => {
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => errorResponse(401, 'AUTH_REFRESH_INVALID', '만료'),
    });
    renderProvider();
    await waitFor(() => expect(status()).toBe('anonymous'));
    expect(screen.getByTestId('user')).toHaveTextContent('');
    expect(ctx.user).toBeNull();
  });

  it('AA-02 시작 재발급이 네트워크 오류여도 anonymous가 되고 앱이 죽지 않는다', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    renderProvider();
    await waitFor(() => expect(status()).toBe('anonymous'));
  });

  it('AA-02 시작 재발급이 5xx여도 anonymous가 된다', async () => {
    routeFetch(fetchMock, { 'POST /auth/refresh': () => errorResponse(500, 'INTERNAL', '오류') });
    renderProvider();
    await waitFor(() => expect(status()).toBe('anonymous'));
  });

  it('AA-02 StrictMode에서도 시작 재발급은 1건이다', async () => {
    routeFetch(fetchMock, { 'POST /auth/refresh': () => jsonResponse(authResponse('T0')) });
    renderProvider(true);
    await waitFor(() => expect(status()).toBe('authenticated'));
    expect(callsTo(fetchMock, 'POST /auth/refresh')).toHaveLength(1);
  });

  it('AA-02 재발급이 끝나기 전에 언마운트해도 오류 없이 끝난다', async () => {
    const gate = deferred<Response>();
    routeFetch(fetchMock, { 'POST /auth/refresh': () => gate.promise });
    const { unmount } = renderProvider();
    unmount();
    await act(async () => {
      gate.resolve(jsonResponse(authResponse('T0')));
      await Promise.resolve();
    });
    expect(callsTo(fetchMock, 'POST /auth/refresh')).toHaveLength(1);
  });
});

describe('FR-01 로그인·가입·로그아웃', () => {
  async function startAnonymous(extra: Parameters<typeof routeFetch>[1] = {}) {
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => errorResponse(401, 'AUTH_REFRESH_INVALID', '만료'),
      ...extra,
    });
    renderProvider();
    await waitFor(() => expect(status()).toBe('anonymous'));
  }

  it('FR-01 login 성공이면 authenticated가 되고 user가 채워진다', async () => {
    await startAnonymous({
      'POST /auth/login': () => jsonResponse(authResponse('L1', '이몽룡')),
    });
    await act(async () => {
      await ctx.login({ loginId: 'hong', password: 'pw' });
    });
    expect(status()).toBe('authenticated');
    expect(screen.getByTestId('user')).toHaveTextContent('이몽룡');
  });

  it('FR-01 signup 성공이면 authenticated가 된다', async () => {
    await startAnonymous({
      'POST /auth/signup': () => jsonResponse(authResponse('S1', '성춘향'), 201),
    });
    await act(async () => {
      await ctx.signup({ loginId: 'sung', password: 'pw', displayName: '성춘향' });
    });
    expect(status()).toBe('authenticated');
    expect(screen.getByTestId('user')).toHaveTextContent('성춘향');
  });

  it('FR-01 login 실패(401)는 ApiError를 그대로 던지고 anonymous를 유지한다', async () => {
    await startAnonymous({
      'POST /auth/login': () => errorResponse(401, 'AUTH_INVALID_CREDENTIALS', '틀림'),
    });
    await act(async () => {
      const error = await ctx.login({ loginId: 'a', password: 'b' }).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 401, code: 'AUTH_INVALID_CREDENTIALS' });
    });
    expect(status()).toBe('anonymous');
    expect(ctx.user).toBeNull();
  });

  it('FR-01 signup 실패(409)는 ApiError를 던지고 anonymous를 유지한다', async () => {
    await startAnonymous({
      'POST /auth/signup': () => errorResponse(409, 'AUTH_LOGIN_ID_TAKEN', '중복'),
    });
    await act(async () => {
      await expect(
        ctx.signup({ loginId: 'a', password: 'b', displayName: 'c' }),
      ).rejects.toMatchObject({ status: 409 });
    });
    expect(status()).toBe('anonymous');
  });

  it('FR-01 로그인 후 요청에는 Bearer가 붙는다', async () => {
    await startAnonymous({
      'POST /auth/login': () => jsonResponse(authResponse('tok-login')),
      'GET /schedules': () => jsonResponse({ schedules: [] }),
    });
    await act(async () => {
      await ctx.login({ loginId: 'hong', password: 'pw' });
    });
    await apiFetch('/schedules');
    expect(headerOf(callsTo(fetchMock, 'GET /schedules')[0], 'Authorization')).toBe(
      'Bearer tok-login',
    );
  });

  it('FR-01 언마운트하면 브리지가 해제되어 Bearer가 붙지 않는다', async () => {
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => jsonResponse(authResponse('tok-1')),
      'GET /schedules': () => jsonResponse({}),
    });
    const { unmount } = renderProvider();
    await waitFor(() => expect(status()).toBe('authenticated'));
    unmount();
    await apiFetch('/schedules');
    expect(headerOf(callsTo(fetchMock, 'GET /schedules')[0], 'Authorization')).toBeNull();
  });

  it('FR-01 logout 성공이면 anonymous가 되고 endedByLogout이 true다', async () => {
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => jsonResponse(authResponse('T0')),
      'POST /auth/logout': () => new Response(null, { status: 204 }),
    });
    renderProvider();
    await waitFor(() => expect(status()).toBe('authenticated'));
    await act(async () => {
      await ctx.logout();
    });
    expect(status()).toBe('anonymous');
    expect(ctx.user).toBeNull();
    expect(screen.getByTestId('ended')).toHaveTextContent('true');
    expect(callsTo(fetchMock, 'POST /auth/logout')).toHaveLength(1);
  });

  it('FR-01 logout API가 실패해도 상태를 비우고 endedByLogout이 true다', async () => {
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => jsonResponse(authResponse('T0')),
      'POST /auth/logout': () => errorResponse(500, 'INTERNAL', '오류'),
    });
    renderProvider();
    await waitFor(() => expect(status()).toBe('authenticated'));
    await act(async () => {
      await expect(ctx.logout()).resolves.toBeUndefined();
    });
    expect(status()).toBe('anonymous');
    expect(screen.getByTestId('ended')).toHaveTextContent('true');
  });

  it('FR-01 logout 후 다시 로그인하면 endedByLogout이 false로 돌아간다', async () => {
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => jsonResponse(authResponse('T0')),
      'POST /auth/logout': () => new Response(null, { status: 204 }),
      'POST /auth/login': () => jsonResponse(authResponse('T2')),
    });
    renderProvider();
    await waitFor(() => expect(status()).toBe('authenticated'));
    await act(async () => {
      await ctx.logout();
    });
    await act(async () => {
      await ctx.login({ loginId: 'hong', password: 'pw' });
    });
    expect(status()).toBe('authenticated');
    expect(screen.getByTestId('ended')).toHaveTextContent('false');
  });
});

describe('FE-15 withdraw', () => {
  it('SC-19 withdraw 성공이면 DELETE /account 후 anonymous이고 endedByLogout은 true다', async () => {
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => jsonResponse(authResponse('T0')),
      'DELETE /account': () => new Response(null, { status: 204 }),
    });
    renderProvider();
    await waitFor(() => expect(status()).toBe('authenticated'));
    await act(async () => {
      await ctx.withdraw();
    });
    expect(callsTo(fetchMock, 'DELETE /account')).toHaveLength(1);
    expect(headerOf(callsTo(fetchMock, 'DELETE /account')[0], 'Authorization')).toBe('Bearer T0');
    expect(status()).toBe('anonymous');
    expect(ctx.user).toBeNull();
    expect(screen.getByTestId('ended')).toHaveTextContent('true');
  });

  it('SC-19 withdraw 실패(500)는 ApiError를 던지고 로그인 상태를 유지한다', async () => {
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => jsonResponse(authResponse('T0')),
      'DELETE /account': () => errorResponse(500, 'INTERNAL_ERROR', '오류'),
    });
    renderProvider();
    await waitFor(() => expect(status()).toBe('authenticated'));
    await act(async () => {
      await expect(ctx.withdraw()).rejects.toMatchObject({ status: 500 });
    });
    expect(status()).toBe('authenticated');
    expect(ctx.user).not.toBeNull();
  });
});

describe('SC-02 R5 세션 상실·갱신', () => {
  it('SC-02 R5 세션이 사라지면 토큰·user를 비우고 anonymous가 되며 endedByLogout은 false다', async () => {
    routeFetch(fetchMock, {
      'POST /auth/refresh': (() => {
        let n = 0;
        return () =>
          n++ === 0
            ? jsonResponse(authResponse('T0'))
            : errorResponse(401, 'AUTH_REFRESH_INVALID', '만료');
      })(),
      'GET /schedules': () => errorResponse(401, 'AUTH_TOKEN_EXPIRED', '만료'),
    });
    renderProvider();
    await waitFor(() => expect(status()).toBe('authenticated'));
    await act(async () => {
      await expect(apiFetch('/schedules')).rejects.toMatchObject({ status: 401 });
    });
    expect(status()).toBe('anonymous');
    expect(ctx.user).toBeNull();
    expect(screen.getByTestId('ended')).toHaveTextContent('false');
  });

  it('SC-02 R2 재발급 성공이면 토큰과 user를 교체하고 authenticated를 유지한다', async () => {
    let refreshes = 0;
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => {
        refreshes += 1;
        return jsonResponse(
          authResponse(refreshes === 1 ? 'T0' : 'T1', refreshes === 1 ? '이전' : '이후'),
        );
      },
      'GET /schedules': (init) =>
        headerOf(init, 'Authorization') === 'Bearer T0'
          ? errorResponse(401, 'AUTH_TOKEN_EXPIRED', '만료')
          : jsonResponse({ ok: true }),
    });
    renderProvider();
    await waitFor(() => expect(status()).toBe('authenticated'));
    await act(async () => {
      await expect(apiFetch('/schedules')).resolves.toEqual({ ok: true });
    });
    expect(status()).toBe('authenticated');
    expect(screen.getByTestId('user')).toHaveTextContent('이후');
    expect(refreshes).toBe(2);
  });
});

describe('NFR-15 토큰 보관', () => {
  it('NFR-15 로그인 후 localStorage·sessionStorage·document.cookie에 토큰이 없다', async () => {
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => jsonResponse(authResponse('secret-token-xyz')),
    });
    renderProvider();
    await waitFor(() => expect(status()).toBe('authenticated'));
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(document.cookie).not.toContain('secret-token-xyz');
    expect(document.cookie).toBe('');
  });

  it('NFR-15 Context 값은 accessToken을 노출하지 않는다', async () => {
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => jsonResponse(authResponse('secret-token-xyz')),
    });
    renderProvider();
    await waitFor(() => expect(status()).toBe('authenticated'));
    expect(Object.keys(ctx)).not.toContain('accessToken');
    expect(Object.keys(ctx)).not.toContain('token');
    expect(JSON.stringify(ctx.user)).not.toContain('secret-token-xyz');
    expect(Object.values(ctx)).not.toContain('secret-token-xyz');
  });
});

describe('L-16 useAuth', () => {
  it('L-16 useAuth는 Provider 밖에서 Error를 던진다', () => {
    const spy = vi.spyOn(globalThis.console, 'error').mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow(Error);
    spy.mockRestore();
  });
});
