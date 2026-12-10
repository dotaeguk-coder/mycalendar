import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Mock } from 'vitest';
import { resetApiClient } from '../../api/client';
import {
  authResponse,
  deferred,
  errorResponse,
  jsonResponse,
  routeFetch,
  stubFetch,
} from '../../test/helpers';
import { AuthProvider, ProtectedRoute, useAuth } from './index';

let fetchMock: Mock;

function LoginProbe() {
  const location = useLocation();
  return (
    <div>
      <p>login screen</p>
      <pre data-testid="state">{JSON.stringify(location.state)}</pre>
    </div>
  );
}

function Secret() {
  const auth = useAuth();
  return (
    <div>
      <p>secret page</p>
      <button type="button" onClick={() => void auth.logout()}>
        out
      </button>
    </div>
  );
}

function renderRoutes(route = '/list?x=1') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginProbe />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/list" element={<Secret />} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
});

describe('SC-01 E3 보호 라우트', () => {
  it('SC-01 E3 anonymous면 /login으로 이동하고 state.from과 notice true를 담는다', async () => {
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => errorResponse(401, 'AUTH_REFRESH_INVALID', '만료'),
    });
    renderRoutes();
    expect(await screen.findByText('login screen')).toBeInTheDocument();
    expect(screen.queryByText('secret page')).not.toBeInTheDocument();
    expect(JSON.parse(screen.getByTestId('state').textContent ?? '')).toMatchObject({
      from: '/list?x=1',
      notice: true,
    });
  });

  it('SC-01 R4 loading 동안에는 Skeleton을 보여 주고 이동하지 않는다', async () => {
    const gate = deferred<Response>();
    routeFetch(fetchMock, { 'POST /auth/refresh': () => gate.promise });
    const { container } = renderRoutes();
    expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();
    expect(screen.queryByText('login screen')).not.toBeInTheDocument();
    expect(screen.queryByText('secret page')).not.toBeInTheDocument();
    gate.resolve(jsonResponse(authResponse('T0')));
    expect(await screen.findByText('secret page')).toBeInTheDocument();
  });

  it('AA-02 authenticated면 자식을 렌더한다', async () => {
    routeFetch(fetchMock, { 'POST /auth/refresh': () => jsonResponse(authResponse('T0')) });
    renderRoutes();
    expect(await screen.findByText('secret page')).toBeInTheDocument();
    expect(screen.queryByText('login screen')).not.toBeInTheDocument();
  });

  it('SC-02 R5 로그아웃으로 끝난 경우에는 notice가 false다', async () => {
    const user = userEvent.setup();
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => jsonResponse(authResponse('T0')),
      'POST /auth/logout': () => new Response(null, { status: 204 }),
    });
    renderRoutes();
    await user.click(await screen.findByRole('button', { name: 'out' }));
    await waitFor(() => expect(screen.getByText('login screen')).toBeInTheDocument());
    expect(JSON.parse(screen.getByTestId('state').textContent ?? '')).toMatchObject({
      notice: false,
    });
  });
});
