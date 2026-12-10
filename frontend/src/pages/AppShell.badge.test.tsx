import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { resetApiClient } from '../api/client';
import type { ShareRequest, ShareRequestStatus, ShareRole } from '../api/types';
import {
  authResponse,
  callsTo,
  errorResponse,
  jsonResponse,
  renderWithProviders,
  routeFetch,
  stubFetch,
  type RouteHandler,
} from '../test/helpers';
import * as appModule from '../App';

vi.mock('../features/calendar/CalendarView', () => {
  const CalendarView = () => <div data-testid="calendar-stub">calendar view</div>;
  return { CalendarView, default: CalendarView };
});
vi.mock('../features/calendar', () => {
  const CalendarView = () => <div data-testid="calendar-stub">calendar view</div>;
  return { CalendarView, default: CalendarView };
});

const App = ((appModule as Record<string, unknown>).App ??
  (appModule as Record<string, unknown>).default) as ComponentType;

let fetchMock: Mock;

const req = (id: string, role: ShareRole, status: ShareRequestStatus): ShareRequest => ({
  id,
  role,
  status,
  message: '안녕',
  counterpart: { id: `u-${id}`, loginId: `user-${id}`, displayName: null },
  sharedCategories: [],
  requestedAt: '2026-12-01T00:00:00.000Z',
  decidedAt: null,
  updatedAt: '2026-12-01T00:00:00.000Z',
});

function setup(getList: RouteHandler) {
  routeFetch(fetchMock, {
    'POST /auth/refresh': () => jsonResponse(authResponse()),
    'GET /share-requests': getList,
    'GET /categories': () => jsonResponse({ categories: [] }),
    'GET /schedules': () => jsonResponse({ schedules: [] }),
  });
  return renderWithProviders(<App />, { route: '/calendar' });
}

const listOf =
  (shareRequests: ShareRequest[]): RouteHandler =>
  () =>
    jsonResponse({ shareRequests });
const gets = () => callsTo(fetchMock, 'GET /share-requests').length;
const settle = () => act(async () => new Promise((r) => setTimeout(r, 30)));

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
});

describe('WF-00 받은 요청 배지', () => {
  it('SC-16 R1 받은 요청이 2건이면 받은 요청 2건 배지가 보인다', async () => {
    setup(
      listOf([
        req('a', 'SHARER', 'REQUESTED'),
        req('b', 'SHARER', 'REQUESTED'),
        req('c', 'SUBSCRIBER', 'REQUESTED'),
      ]),
    );
    expect(await screen.findByLabelText('받은 요청 2건')).toHaveTextContent('2');
  });

  it('WF-00 보낸 요청·승인만 있으면 배지가 없다', async () => {
    setup(
      listOf([
        req('a', 'SUBSCRIBER', 'REQUESTED'),
        req('b', 'SUBSCRIBER', 'APPROVED'),
        req('c', 'SHARER', 'APPROVED'),
      ]),
    );
    await screen.findByTestId('calendar-stub');
    await waitFor(() => expect(gets()).toBeGreaterThanOrEqual(1));
    await settle();
    expect(screen.queryByLabelText(/받은 요청/)).not.toBeInTheDocument();
  });

  it('WF-00 다른 메뉴로 이동하면 GET /share-requests를 다시 부른다', async () => {
    const user = userEvent.setup();
    setup(listOf([]));
    await screen.findByTestId('calendar-stub');
    await waitFor(() => expect(gets()).toBeGreaterThanOrEqual(1));
    const before = gets();
    await user.click(screen.getByRole('link', { name: /^목록/ }));
    await screen.findByRole('heading', { level: 1, name: '일정 목록' });
    await waitFor(() => expect(gets()).toBeGreaterThan(before));
  });

  it('WF-13 조회가 실패해도 배지는 없고 화면은 보인다', async () => {
    setup(() => errorResponse(500, 'INTERNAL', '오류'));
    expect(await screen.findByTestId('calendar-stub')).toBeInTheDocument();
    await waitFor(() => expect(gets()).toBeGreaterThanOrEqual(1));
    await settle();
    expect(screen.queryByLabelText(/받은 요청/)).not.toBeInTheDocument();
    expect(screen.getByTestId('calendar-stub')).toBeVisible();
  });
});
