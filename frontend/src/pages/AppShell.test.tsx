import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Mock } from 'vitest';
import { resetApiClient } from '../api/client';
import {
  authResponse,
  callsTo,
  errorResponse,
  jsonResponse,
  renderWithProviders,
  routeFetch,
  stubFetch,
} from '../test/helpers';
import * as shellModule from './AppShell';

const AppShell = ((shellModule as Record<string, unknown>).AppShell ??
  (shellModule as Record<string, unknown>).default) as ComponentType;

let fetchMock: Mock;

function ui() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/calendar" element={<p>inner page</p>} />
      </Route>
      <Route path="/login" element={<p>login screen</p>} />
    </Routes>
  );
}

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
});

async function openUserMenu(user: ReturnType<typeof userEvent.setup>) {
  if (!screen.queryByRole('button', { name: '로그아웃' })) {
    await user.click(await screen.findByRole('button', { name: /홍길동/ }));
  }
}

describe('WF-00 AppShell', () => {
  it('WF-00 Layout 안에 페이지를 렌더하고 사용자 이름과 메뉴를 보여 준다', async () => {
    routeFetch(fetchMock, { 'POST /auth/refresh': () => jsonResponse(authResponse('T0')) });
    renderWithProviders(ui(), { route: '/calendar' });
    expect(await screen.findByText('inner page')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /홍길동/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^목록/ })).toHaveAttribute('href', '/list');
    expect(screen.queryByLabelText(/받은 요청/)).not.toBeInTheDocument();
  });

  it('FR-01 로그아웃 버튼은 logout을 호출한 뒤 /login으로 이동한다', async () => {
    const user = userEvent.setup();
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => jsonResponse(authResponse('T0')),
      'POST /auth/logout': () => new Response(null, { status: 204 }),
    });
    renderWithProviders(ui(), { route: '/calendar' });
    await screen.findByText('inner page');
    await openUserMenu(user);
    await user.click(screen.getByRole('button', { name: '로그아웃' }));
    expect(await screen.findByText('login screen')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /auth/logout')).toHaveLength(1);
  });

  it('FR-01 로그아웃 API가 실패해도 /login으로 이동한다', async () => {
    const user = userEvent.setup();
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => jsonResponse(authResponse('T0')),
      'POST /auth/logout': () => errorResponse(500, 'INTERNAL', '오류'),
    });
    renderWithProviders(ui(), { route: '/calendar' });
    await screen.findByText('inner page');
    await openUserMenu(user);
    await user.click(screen.getByRole('button', { name: '로그아웃' }));
    await waitFor(() => expect(screen.getByText('login screen')).toBeInTheDocument());
  });
});
