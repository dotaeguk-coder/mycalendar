import { screen, waitFor } from '@testing-library/react';
import type { ComponentType } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { resetApiClient } from './api/client';
import {
  authResponse,
  callsTo,
  errorResponse,
  jsonResponse,
  renderWithProviders,
  routeFetch,
  stubFetch,
} from './test/helpers';
import * as appModule from './App';

// 캘린더 라이브러리 로드를 피한다(어느 경로로 import해도 대체).
vi.mock('./features/calendar/CalendarView', () => {
  const CalendarView = () => <div data-testid="calendar-stub">calendar view</div>;
  return { CalendarView, default: CalendarView };
});
vi.mock('./features/calendar', () => {
  const CalendarView = () => <div data-testid="calendar-stub">calendar view</div>;
  return { CalendarView, default: CalendarView };
});

const App = ((appModule as Record<string, unknown>).App ??
  (appModule as Record<string, unknown>).default) as ComponentType;

let fetchMock: Mock;

const loggedIn = () => jsonResponse(authResponse('T0'));
const loggedOut = () => errorResponse(401, 'AUTH_REFRESH_INVALID', '만료');

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
});

describe('SC-01 라우팅과 보호', () => {
  it('SC-01 E3 비로그인으로 /list에 접근하면 로그인 화면과 안내가 보인다', async () => {
    routeFetch(fetchMock, { 'POST /auth/refresh': loggedOut });
    renderWithProviders(<App />, { route: '/list' });
    expect(await screen.findByLabelText(/아이디/)).toBeInTheDocument();
    expect(screen.getByText('다시 로그인해 주세요')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'GET /schedules')).toHaveLength(0);
  });

  it('SC-01 R4 직접 /login을 방문하면 안내 없이 로그인 화면이 보인다', async () => {
    routeFetch(fetchMock, { 'POST /auth/refresh': loggedOut });
    renderWithProviders(<App />, { route: '/login' });
    expect(await screen.findByLabelText(/아이디/)).toBeInTheDocument();
    expect(screen.queryByText('다시 로그인해 주세요')).not.toBeInTheDocument();
  });

  it('AA-02 로그인 상태로 /login에 오면 /calendar가 보인다', async () => {
    routeFetch(fetchMock, { 'POST /auth/refresh': loggedIn });
    renderWithProviders(<App />, { route: '/login' });
    expect(await screen.findByTestId('calendar-stub')).toBeInTheDocument();
  });

  it('AA-02 로그인 상태로 /에 오면 /calendar가 보이고 로그인 화면을 거치지 않는다', async () => {
    routeFetch(fetchMock, { 'POST /auth/refresh': loggedIn });
    renderWithProviders(<App />, { route: '/' });
    expect(await screen.findByTestId('calendar-stub')).toBeInTheDocument();
    expect(screen.queryByLabelText(/아이디/)).not.toBeInTheDocument();
  });

  it('FR-01 알 수 없는 경로는 /calendar로 보낸다', async () => {
    routeFetch(fetchMock, { 'POST /auth/refresh': loggedIn });
    renderWithProviders(<App />, { route: '/no-such-page' });
    expect(await screen.findByTestId('calendar-stub')).toBeInTheDocument();
  });

  it('FR-01 /signup은 로그인 없이 열린다', async () => {
    routeFetch(fetchMock, { 'POST /auth/refresh': loggedOut });
    renderWithProviders(<App />, { route: '/signup' });
    await waitFor(() => expect(callsTo(fetchMock, 'POST /auth/refresh')).toHaveLength(1));
    expect(screen.queryByText('다시 로그인해 주세요')).not.toBeInTheDocument();
  });

  it.each(['/sharing', '/categories', '/account'])(
    'WF-00 %s는 로그인 상태에서 공통 레이아웃 안에 열린다',
    async (route) => {
      routeFetch(fetchMock, { 'POST /auth/refresh': loggedIn });
      renderWithProviders(<App />, { route });
      expect(await screen.findByText('MyCalendar')).toBeInTheDocument();
      expect(screen.queryByLabelText(/아이디/)).not.toBeInTheDocument();
    },
  );
});

describe('SC-02 R2 /list 동시 호출과 오류', () => {
  it('SC-02 R2 /list는 카테고리와 일정을 동시에 요청한다', async () => {
    routeFetch(fetchMock, {
      'POST /auth/refresh': loggedIn,
      'GET /categories': () => jsonResponse({ categories: [] }),
      'GET /schedules': () => jsonResponse({ schedules: [] }),
    });
    renderWithProviders(<App />, { route: '/list' });
    await waitFor(() => {
      expect(callsTo(fetchMock, 'GET /categories')).toHaveLength(1);
      expect(callsTo(fetchMock, 'GET /schedules')).toHaveLength(1);
    });
  });

  it('SC-02 R2 Access Token이 만료돼도 재발급 1회로 /list가 열린다', async () => {
    let refreshes = 0;
    const gate = (init: RequestInit | undefined) =>
      new Headers(init?.headers).get('Authorization') === 'Bearer T0';
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => {
        refreshes += 1;
        return jsonResponse(authResponse(refreshes === 1 ? 'T0' : 'T1'));
      },
      'GET /categories': (init) =>
        gate(init)
          ? errorResponse(401, 'AUTH_TOKEN_EXPIRED', '만료')
          : jsonResponse({ categories: [] }),
      'GET /schedules': (init) =>
        gate(init)
          ? errorResponse(401, 'AUTH_TOKEN_EXPIRED', '만료')
          : jsonResponse({ schedules: [] }),
    });
    renderWithProviders(<App />, { route: '/list' });
    await waitFor(() => expect(refreshes).toBe(2)); // 시작 복원 1 + 만료 재발급 1
    await waitFor(() => {
      expect(callsTo(fetchMock, 'GET /schedules')).toHaveLength(2);
    });
    expect(screen.queryByLabelText(/아이디/)).not.toBeInTheDocument();
    expect(refreshes).toBe(2);
  });

  it('WF-13 /list에서 조회가 실패하면 ErrorState를 보여 준다', async () => {
    routeFetch(fetchMock, {
      'POST /auth/refresh': loggedIn,
      'GET /categories': () => jsonResponse({ categories: [] }),
      'GET /schedules': () => errorResponse(500, 'INTERNAL', '서버 오류'),
    });
    renderWithProviders(<App />, { route: '/list' });
    expect(await screen.findByText('불러오지 못했습니다')).toBeInTheDocument();
  });
});
