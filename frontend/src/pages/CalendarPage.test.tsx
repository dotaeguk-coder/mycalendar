import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { resetApiClient } from '../api/client';
import type { Category, Occurrence, Schedule, UserSummary } from '../api/types';
import {
  authResponse,
  deferred,
  errorResponse,
  jsonResponse,
  renderWithProviders,
  stubFetch,
} from '../test/helpers';
import * as appModule from '../App';

// 시각 계산은 일정 타임존(서울) 기준이다. 실행 환경 타임존과 무관하게 맞춘다.
process.env.TZ = 'Asia/Seoul';

// 캘린더 라이브러리 로드를 피한다. 실제 CalendarView 대신 props를 드러내는 stub.
const { revert } = vi.hoisted(() => ({ revert: vi.fn() }));
vi.mock('../features/calendar/CalendarView', () => {
  const CalendarView = (p: {
    view: string;
    date: string;
    items: { id: string; label: string; scheduleId: string; color: string }[];
    onEventClick(id: string): void;
    onDateClick(d: string): void;
    onMoreClick(d: string): void;
    onEventMove?(m: {
      scheduleId: string;
      isRecurring: boolean;
      delta: { days: number; minutes: number };
      revert(): void;
    }): void;
  }) => (
    <div
      data-testid="calendar-stub"
      data-view={p.view}
      data-date={p.date}
      data-count={p.items.length}
    >
      {p.items.map((i) => (
        <button
          key={i.id}
          type="button"
          data-color={i.color}
          onClick={() => p.onEventClick(i.scheduleId)}
        >
          {i.label}
        </button>
      ))}
      <button type="button" onClick={() => p.onDateClick('2026-12-24')}>
        stub-date
      </button>
      <button type="button" onClick={() => p.onMoreClick('2026-12-10')}>
        stub-more
      </button>
      <button type="button" onClick={() => p.onMoreClick('2026-11-30')}>
        stub-more-other
      </button>
      {p.onEventMove && (
        <>
          <button
            type="button"
            onClick={() =>
              p.onEventMove?.({
                scheduleId: 's1',
                isRecurring: false,
                delta: { days: 1, minutes: 0 },
                revert,
              })
            }
          >
            stub-move
          </button>
          <button
            type="button"
            onClick={() =>
              p.onEventMove?.({
                scheduleId: 's1',
                isRecurring: true,
                delta: { days: 0, minutes: 30 },
                revert,
              })
            }
          >
            stub-move-recurring
          </button>
        </>
      )}
    </div>
  );
  return { CalendarView, default: CalendarView };
});
vi.mock('../features/calendar', () => import('../features/calendar/CalendarView'));

const App = ((appModule as Record<string, unknown>).App ??
  (appModule as Record<string, unknown>).default) as ComponentType;

let fetchMock: Mock;

const me: UserSummary = { id: 'u1', displayName: '홍길동' };
const B: UserSummary = { id: 'b', displayName: '비' };
const C: UserSummary = { id: 'c', displayName: '씨' };

const occ = (extra: Partial<Occurrence> = {}): Occurrence => ({
  scheduleId: 's1',
  title: 'X',
  startAt: '2026-12-10T01:00:00.000Z',
  endAt: '2026-12-10T02:00:00.000Z',
  isAllDay: false,
  isRecurring: false,
  progressStatus: 'NOT_STARTED',
  isMine: true,
  owner: me,
  category: { id: 'c1', name: '업무' },
  ...extra,
});
const sharedOcc = (owner: UserSummary, extra: Partial<Occurrence> = {}) =>
  occ({
    scheduleId: `sh-${owner.id}`,
    title: `${owner.displayName}일정`,
    isMine: false,
    owner,
    ...extra,
  });

const cat = (id: string, owner: UserSummary, isMine: boolean): Category => ({
  id,
  name: id,
  isDefault: false,
  isMine,
  owner,
  scheduleCount: isMine ? 0 : null,
  isShared: isMine ? false : null,
});

const detail = (): Schedule => ({
  id: 's1',
  title: 'X',
  memo: null,
  startAt: '2026-12-10T01:00:00.000Z',
  endAt: '2026-12-10T02:00:00.000Z',
  isAllDay: false,
  timeZone: 'Asia/Seoul',
  startDate: '2026-12-10',
  endDate: '2026-12-10',
  startTime: '10:00',
  endTime: '11:00',
  recurrence: null,
  isCompleted: false,
  progressStatus: 'NOT_STARTED',
  isMine: true,
  owner: me,
  category: { id: 'c1', name: '업무' },
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
});

type OccHandler = (n: number) => Response | Promise<Response>;
interface SetupOptions {
  route?: string;
  occurrences?: OccHandler;
  categories?: Category[] | 'fail';
  mobile?: boolean;
  patch?: (init: RequestInit | undefined) => Response | Promise<Response>;
}

function setup({
  route = '/calendar?month=2026-12',
  occurrences = () => jsonResponse({ occurrences: [] }),
  categories = [cat('k1', me, true)],
  mobile = false,
  patch = () => jsonResponse(detail()),
}: SetupOptions = {}) {
  let occCalls = 0;
  fetchMock.mockImplementation(async (input: unknown, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = (init?.method ?? 'GET').toUpperCase();
    if (method === 'POST' && path === '/auth/refresh') return jsonResponse(authResponse());
    if (path === '/occurrences') return occurrences(occCalls++);
    if (path === '/categories') {
      return categories === 'fail'
        ? errorResponse(500, 'INTERNAL', '오류')
        : jsonResponse({ categories });
    }
    if (path === '/schedules/s1') return method === 'PATCH' ? patch(init) : jsonResponse(detail());
    throw new Error(`unmocked fetch: ${method} ${path}`);
  });
  if (mobile) {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  }
  return renderWithProviders(<App />, { route });
}

const patchBodies = () =>
  fetchMock.mock.calls
    .map((c) => c as [unknown, RequestInit | undefined])
    .filter(([u, i]) => String(u).endsWith('/schedules/s1') && i?.method === 'PATCH')
    .map(([, i]) => JSON.parse(String(i?.body)) as Record<string, unknown>);
const rangeOf = (search: string) => {
  const q = new URLSearchParams(search);
  return `${q.get('from')}~${q.get('to')}`;
};
const lastOcc = () => occRequests().at(-1) ?? '';
const viewButton = (name: string) =>
  within(screen.getByRole('group', { name: '보기 전환' })).getByRole('button', { name });
const emptyPeriod = () => screen.findByText('이 기간에는 일정이 없습니다');
const occRequests = () =>
  fetchMock.mock.calls
    .map((c) => String((c as unknown[])[0]))
    .filter((u) => u.includes('/occurrences'))
    .map((u) => new URL(u, 'http://localhost').search);
const h1 = () => screen.getByRole('heading', { level: 1 });
const stub = () => screen.getByTestId('calendar-stub');
const ready = () => screen.findByText('이 달에는 일정이 없습니다');
const withItems =
  (...list: Occurrence[]) =>
  () =>
    jsonResponse({ occurrences: list });
const detailShown = () => screen.findByRole('heading', { level: 2, name: 'X' });
const dayCell = (name: string) => screen.findByRole('button', { name });

beforeEach(() => {
  revert.mockReset();
  resetApiClient();
  fetchMock = stubFetch();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-09T03:00:00Z'));
});

describe('월 조회와 이동', () => {
  it('FR-30 ?month=2026-12 제목과 42일 범위를 한 번만 요청한다', async () => {
    setup();
    await ready();
    expect(h1()).toHaveTextContent('2026년 12월');
    expect(stub()).toHaveAttribute('data-view', 'month');
    expect(stub()).toHaveAttribute('data-date', '2026-12-09');
    expect(occRequests()).toEqual(['?from=2026-11-29&to=2027-01-10']);
  });

  it('FR-30 month가 없거나 형식이 틀리면 현재 달(fake Date)을 쓴다', async () => {
    setup({ route: '/calendar' });
    await ready();
    expect(h1()).toHaveTextContent('2026년 12월');
    expect(occRequests()).toEqual(['?from=2026-11-29&to=2027-01-10']);
  });

  it('FR-30 month 형식 오류도 현재 달', async () => {
    setup({ route: '/calendar?month=2026-13' });
    await ready();
    expect(h1()).toHaveTextContent('2026년 12월');
  });

  it('SC-11 R3 다음 달·이전 달 이동과 범위 재요청', async () => {
    const user = userEvent.setup();
    setup();
    await ready();
    await user.click(screen.getByRole('button', { name: '다음 달' }));
    await waitFor(() => expect(h1()).toHaveTextContent('2027년 1월'));
    await ready();
    expect(stub()).toHaveAttribute('data-date', '2027-01-01');
    expect(occRequests()).toContain('?from=2026-12-27&to=2027-02-07');
    await user.click(screen.getByRole('button', { name: '이전 달' }));
    await waitFor(() => expect(h1()).toHaveTextContent('2026년 12월'));
  });

  it('WF-04 오늘 버튼은 현재 달로 돌아온다', async () => {
    const user = userEvent.setup();
    setup({ route: '/calendar?month=2027-03' });
    await ready();
    expect(h1()).toHaveTextContent('2027년 3월');
    await user.click(screen.getByRole('button', { name: '오늘' }));
    await waitFor(() => expect(h1()).toHaveTextContent('2026년 12월'));
  });
});

describe('표시', () => {
  it('L-14 서버 회차를 개수·순서 그대로 전달한다(반복 회차 포함)', async () => {
    const r1 = occ({ scheduleId: 'r', title: '운동', isRecurring: true });
    const r2 = { ...r1, startAt: '2026-12-17T01:00:00.000Z', endAt: '2026-12-17T02:00:00.000Z' };
    setup({ occurrences: withItems(r2, occ({ title: 'X' }), r1) });
    await screen.findAllByRole('button', { name: '운동, 10:00~11:00, 시작 전' });
    expect(stub()).toHaveAttribute('data-count', '3');
    const names = within(stub())
      .getAllByRole('button')
      .map((b) => b.textContent)
      .filter((t) => !t?.startsWith('stub-'));
    expect(names).toEqual([
      '운동, 10:00~11:00, 시작 전',
      'X, 10:00~11:00, 시작 전',
      '운동, 10:00~11:00, 시작 전',
    ]);
  });

  it('SC-11 R1 R2 범례는 나, 이어서 공유자 순서와 색', async () => {
    setup({
      occurrences: withItems(sharedOcc(C), sharedOcc(B)),
      categories: [cat('k1', me, true), cat('k2', C, false), cat('k3', B, false)],
    });
    const legend = await screen.findByRole('list', { name: '색 범례' });
    await waitFor(() => expect(within(legend).getAllByRole('listitem')).toHaveLength(3));
    const items = within(legend).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual(['나', '비', '씨']);
    const marks = within(legend).getAllByTestId('legend-mark');
    expect(marks.map((m) => m.style.background)).toEqual([
      'var(--ev-me)',
      'var(--sharer-1)',
      'var(--sharer-2)',
    ]);
  });

  it('BR-28 회차에는 C만 있어도 카테고리 기준으로 C는 --sharer-2', async () => {
    setup({
      occurrences: withItems(sharedOcc(C)),
      categories: [cat('k1', me, true), cat('k2', B, false), cat('k3', C, false)],
    });
    const btn = await screen.findByRole('button', { name: /씨일정/ });
    await waitFor(() => expect(btn).toHaveAttribute('data-color', 'var(--sharer-2)'));
  });

  it('D19 카테고리 조회가 실패해도 회차 공유자로 색을 정하고 달력은 보인다', async () => {
    setup({ occurrences: withItems(sharedOcc(B)), categories: 'fail' });
    const btn = await screen.findByRole('button', { name: /비일정/ });
    expect(btn).toHaveAttribute('data-color', 'var(--sharer-1)');
    // 회차 영역에는 오류 상태가 없다(실패는 필터 패널의 카테고리 그룹에만 표시)
    expect(screen.getAllByText('불러오지 못했습니다')).toHaveLength(1);
  });

  it('WF-13 로딩 중에는 aria-busy 스켈레톤을 보이고 달력은 유지한다', async () => {
    const d = deferred<Response>();
    setup({ occurrences: () => d.promise });
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).not.toBeNull());
    expect(stub()).toBeInTheDocument();
    d.resolve(jsonResponse({ occurrences: [] }));
    await ready();
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it('FR-30 빈 월에는 안내 문구, 일정이 있으면 없다', async () => {
    setup();
    expect(await ready()).toBeInTheDocument();
  });

  it('FR-30 일정이 있는 달에는 빈 월 문구가 없다', async () => {
    setup({ occurrences: withItems(occ()) });
    await screen.findByRole('button', { name: 'X, 10:00~11:00, 시작 전' });
    expect(screen.queryByText('이 달에는 일정이 없습니다')).not.toBeInTheDocument();
  });

  it('WF-13 오류는 다시 시도로 회복하고 그동안 달력은 보인다', async () => {
    const user = userEvent.setup();
    setup({
      occurrences: (n) =>
        n === 0 ? errorResponse(500, 'INTERNAL', '오류') : jsonResponse({ occurrences: [occ()] }),
    });
    expect(await screen.findByText('불러오지 못했습니다')).toBeInTheDocument();
    expect(stub()).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '다시 시도' }));
    await screen.findByRole('button', { name: 'X, 10:00~11:00, 시작 전' });
    expect(screen.queryByText('불러오지 못했습니다')).not.toBeInTheDocument();
    expect(occRequests()).toHaveLength(2);
  });
});

describe('데스크톱 이동', () => {
  it('SC-11 R4 일정 클릭은 상세로, 닫으면 같은 달로 돌아온다', async () => {
    const user = userEvent.setup();
    setup({
      route: '/calendar?month=2027-01',
      occurrences: withItems(
        occ({ startAt: '2027-01-10T01:00:00.000Z', endAt: '2027-01-10T02:00:00.000Z' }),
      ),
    });
    await user.click(await screen.findByRole('button', { name: 'X, 10:00~11:00, 시작 전' }));
    await detailShown();
    await user.click(screen.getByRole('button', { name: '닫기' }));
    await waitFor(() => expect(h1()).toHaveTextContent('2027년 1월'));
    expect(stub()).toHaveAttribute('data-date', '2027-01-01');
  });

  it('SC-11 R5 날짜 클릭은 그 날짜가 채워진 등록 폼으로', async () => {
    const user = userEvent.setup();
    setup();
    await ready();
    await user.click(screen.getByRole('button', { name: 'stub-date' }));
    await screen.findByRole('heading', { level: 1, name: '일정 등록' });
    expect(screen.getByLabelText('시작 일자')).toHaveValue('2026-12-24');
  });

  it('FR-10 일정 등록 링크는 폼으로, 취소하면 같은 달로 복귀', async () => {
    const user = userEvent.setup();
    setup({ route: '/calendar?month=2027-01' });
    await ready();
    const link = screen.getByRole('link', { name: '일정 등록' });
    expect(link).toHaveAttribute('href', '/schedules/new');
    await user.click(link);
    await screen.findByRole('heading', { level: 1, name: '일정 등록' });
    await user.click(screen.getByRole('button', { name: '취소' }));
    await waitFor(() => expect(h1()).toHaveTextContent('2027년 1월'));
  });

  it('SC-07 R1 상세에서 돌아오면 재조회해 바뀐 시간을 반영한다', async () => {
    const user = userEvent.setup();
    const moved = occ({ startAt: '2026-12-10T05:00:00.000Z', endAt: '2026-12-10T06:00:00.000Z' });
    setup({ occurrences: (n) => jsonResponse({ occurrences: [n === 0 ? occ() : moved] }) });
    await user.click(await screen.findByRole('button', { name: 'X, 10:00~11:00, 시작 전' }));
    await detailShown();
    await user.click(screen.getByRole('button', { name: '닫기' }));
    expect(
      await screen.findByRole('button', { name: 'X, 14:00~15:00, 시작 전' }),
    ).toBeInTheDocument();
    expect(occRequests()).toHaveLength(2);
  });
});

describe('+N건 시트', () => {
  it('RS-03 +N건은 그 날짜 시트를 연다', async () => {
    const user = userEvent.setup();
    setup({ occurrences: withItems(occ()) });
    await screen.findByRole('button', { name: /^X,/ });
    await user.click(screen.getByRole('button', { name: 'stub-more' }));
    const sheet = screen.getByRole('region', { name: '12월 10일 (목)' });
    expect(
      within(sheet).getByRole('button', { name: 'X, 10:00~11:00, 시작 전' }),
    ).toBeInTheDocument();
  });

  it('RS-03 다른 달 날짜의 +N건은 그 달로 이동하며 시트를 연다', async () => {
    const user = userEvent.setup();
    setup();
    await ready();
    await user.click(screen.getByRole('button', { name: 'stub-more-other' }));
    await waitFor(() => expect(h1()).toHaveTextContent('2026년 11월'));
    expect(screen.getByRole('region', { name: '11월 30일 (월)' })).toBeInTheDocument();
  });

  it('WF-04 달을 이동하면 시트가 닫힌다', async () => {
    const user = userEvent.setup();
    setup();
    await ready();
    await user.click(screen.getByRole('button', { name: 'stub-more' }));
    expect(screen.getByRole('region')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '다음 달' }));
    await waitFor(() => expect(screen.queryByRole('region')).not.toBeInTheDocument());
  });
});

describe('모바일', () => {
  it('SC-21 R1 모바일이면 MonthGrid만, 데스크톱이면 라이브러리 뷰만 렌더한다', async () => {
    setup({ mobile: true });
    expect(await dayCell('11월 29일 (일), 일정 0건')).toBeInTheDocument();
    expect(screen.queryByTestId('calendar-stub')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /일정 \d+건$/ })).toHaveLength(42);
  });

  it('SC-21 R1 데스크톱에는 MonthGrid가 없다', async () => {
    setup();
    await ready();
    expect(screen.queryByRole('button', { name: /일정 \d+건$/ })).not.toBeInTheDocument();
  });

  it('SC-21 R2 모바일에서 날짜를 탭하면 시트가 열린다', async () => {
    const user = userEvent.setup();
    setup({ mobile: true, occurrences: withItems(occ()) });
    await user.click(await dayCell('12월 10일 (목), 일정 1건'));
    const sheet = screen.getByRole('region', { name: '12월 10일 (목)' });
    expect(
      within(sheet).getByRole('button', { name: 'X, 10:00~11:00, 시작 전' }),
    ).toBeInTheDocument();
    expect(h1()).toHaveTextContent('2026년 12월');
  });

  it('SC-21 R3 시트 항목은 상세로, 돌아오면 재조회가 반영된다', async () => {
    const user = userEvent.setup();
    setup({
      mobile: true,
      occurrences: (n) =>
        jsonResponse({
          occurrences: n === 0 ? [occ()] : [occ(), occ({ scheduleId: 's2', title: 'Y' })],
        }),
    });
    await user.click(await dayCell('12월 10일 (목), 일정 1건'));
    await user.click(screen.getByRole('button', { name: 'X, 10:00~11:00, 시작 전' }));
    await detailShown();
    await user.click(screen.getByRole('button', { name: '닫기' }));
    expect(await dayCell('12월 10일 (목), 일정 2건')).toBeInTheDocument();
  });

  it('FR-10 시트의 이 날짜에 등록은 그 날짜의 폼으로', async () => {
    const user = userEvent.setup();
    setup({ mobile: true });
    await user.click(await dayCell('12월 10일 (목), 일정 0건'));
    await user.click(screen.getByRole('button', { name: '이 날짜에 등록' }));
    await screen.findByRole('heading', { level: 1, name: '일정 등록' });
    expect(screen.getByLabelText('시작 일자')).toHaveValue('2026-12-10');
  });

  it('WF-04 시트 닫기는 시트를 없앤다', async () => {
    const user = userEvent.setup();
    setup({ mobile: true });
    await user.click(await dayCell('12월 10일 (목), 일정 0건'));
    await user.click(screen.getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});

describe('FE-12 주·일뷰', () => {
  const week = '/calendar?month=2026-12&date=2026-12-10';

  it('SC-12 월뷰에서 주로 전환하면 일요일~다음 일요일(to 제외)로 조회한다', async () => {
    const user = userEvent.setup();
    setup({ route: week });
    await ready();
    expect(rangeOf(lastOcc())).toBe('2026-11-29~2027-01-10');
    await user.click(viewButton('주'));
    await emptyPeriod();
    expect(rangeOf(lastOcc())).toBe('2026-12-06~2026-12-13');
    expect(stub()).toHaveAttribute('data-view', 'week');
    expect(stub()).toHaveAttribute('data-date', '2026-12-10');
    expect(h1()).toHaveTextContent('12월 6일 ~ 12월 12일');
    expect(viewButton('주')).toHaveAttribute('aria-pressed', 'true');
    expect(viewButton('월')).toHaveAttribute('aria-pressed', 'false');
  });

  it('SC-12 일뷰로 전환하면 그 날 하루(to 제외)만 조회한다', async () => {
    const user = userEvent.setup();
    setup({ route: week });
    await ready();
    await user.click(viewButton('일'));
    await emptyPeriod();
    expect(rangeOf(lastOcc())).toBe('2026-12-10~2026-12-11');
    expect(stub()).toHaveAttribute('data-view', 'day');
  });

  it('SC-12 주뷰의 이전 주·다음 주는 7일씩 이동하고 조회 범위가 바뀐다', async () => {
    const user = userEvent.setup();
    setup({ route: '/calendar?view=week&date=2026-12-10' });
    await emptyPeriod();
    await user.click(screen.getByRole('button', { name: '다음 주' }));
    await waitFor(() => expect(stub()).toHaveAttribute('data-date', '2026-12-17'));
    await waitFor(() => expect(rangeOf(lastOcc())).toBe('2026-12-13~2026-12-20'));
    await user.click(screen.getByRole('button', { name: '이전 주' }));
    await user.click(screen.getByRole('button', { name: '이전 주' }));
    await waitFor(() => expect(stub()).toHaveAttribute('data-date', '2026-12-03'));
  });

  it('SC-12 일뷰의 이전 날·다음 날은 하루씩 이동한다', async () => {
    const user = userEvent.setup();
    setup({ route: '/calendar?view=day&date=2026-12-10' });
    await emptyPeriod();
    await user.click(screen.getByRole('button', { name: '다음 날' }));
    await waitFor(() => expect(stub()).toHaveAttribute('data-date', '2026-12-11'));
    await waitFor(() => expect(rangeOf(lastOcc())).toBe('2026-12-11~2026-12-12'));
    await user.click(screen.getByRole('button', { name: '이전 날' }));
    await waitFor(() => expect(stub()).toHaveAttribute('data-date', '2026-12-10'));
  });

  it('SC-12 주에서 월로 돌아가면 그 날짜가 속한 달의 월뷰가 된다', async () => {
    const user = userEvent.setup();
    setup({ route: '/calendar?view=week&date=2027-01-02' });
    await emptyPeriod();
    await user.click(viewButton('월'));
    await ready();
    expect(stub()).toHaveAttribute('data-view', 'month');
    expect(stub()).toHaveAttribute('data-date', '2027-01-02');
    expect(h1()).toHaveTextContent('2027년 1월');
  });

  it('SC-12 view가 week·day가 아니면 월뷰, date가 잘못되면 오늘', async () => {
    setup({ route: '/calendar?view=year&date=2026-12-10' });
    await ready();
    expect(stub()).toHaveAttribute('data-view', 'month');
  });

  it('SC-12 date가 유효하지 않으면 오늘(2026-12-09)로 대체한다', async () => {
    setup({ route: '/calendar?view=day&date=bad' });
    await emptyPeriod();
    expect(stub()).toHaveAttribute('data-date', '2026-12-09');
  });

  it('SC-12 month만 있고 오늘의 달이 아니면 그 달 1일', async () => {
    setup({ route: '/calendar?month=2027-03' });
    await ready();
    expect(stub()).toHaveAttribute('data-date', '2027-03-01');
  });

  it('SC-12 뷰 전환 그룹 접근성 이름과 [월][주][일] 버튼', async () => {
    setup({ route: week });
    await ready();
    const group = screen.getByRole('group', { name: '보기 전환' });
    expect(
      within(group)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['월', '주', '일']);
  });

  it('SC-12 일정이 있으면 기간 빈 문구가 없다', async () => {
    setup({ route: '/calendar?view=week&date=2026-12-10', occurrences: withItems(occ()) });
    await screen.findByRole('button', { name: 'X, 10:00~11:00, 시작 전' });
    expect(screen.queryByText('이 기간에는 일정이 없습니다')).not.toBeInTheDocument();
  });

  it('SC-20 모바일은 [월][일]만 있고 주는 일로 취급한다', async () => {
    setup({ mobile: true, route: '/calendar?view=week&date=2026-12-10' });
    await emptyPeriod();
    expect(stub()).toHaveAttribute('data-view', 'day');
    const group = screen.getByRole('group', { name: '보기 전환' });
    expect(
      within(group)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['월', '일']);
    expect(rangeOf(lastOcc())).toBe('2026-12-10~2026-12-11');
  });

  it('SC-20 모바일은 드래그 이동 props를 넘기지 않는다', async () => {
    setup({ mobile: true, route: '/calendar?view=day&date=2026-12-10' });
    await emptyPeriod();
    expect(screen.queryByRole('button', { name: 'stub-move' })).not.toBeInTheDocument();
  });

  it('SC-12 일뷰에서 +N건/날짜 클릭도 동작한다', async () => {
    const user = userEvent.setup();
    setup({ route: '/calendar?view=day&date=2026-12-10' });
    await emptyPeriod();
    await user.click(screen.getByRole('button', { name: 'stub-date' }));
    await screen.findByRole('heading', { level: 1, name: '일정 등록' });
  });
});

describe('FE-12 카테고리·공유자 필터', () => {
  const cats = [cat('k1', me, true), cat('k2', B, false), cat('k3', C, false)];
  const params = () => new URLSearchParams(lastOcc());

  it('SC-12 기본은 모두 체크이고 필터 파라미터를 보내지 않는다', async () => {
    setup({ categories: cats });
    await ready();
    const panel = screen.getByRole('group', { name: '공유자' });
    expect(within(panel).getAllByRole('checkbox')).toHaveLength(3);
    within(panel)
      .getAllByRole('checkbox')
      .forEach((c) => expect(c).toBeChecked());
    expect(params().has('categoryId')).toBe(false);
    expect(params().has('sharerId')).toBe(false);
    // 캘린더는 진행 상태·기간 그룹이 없다
    expect(screen.queryByRole('group', { name: '기간' })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: '진행 상태' })).not.toBeInTheDocument();
  });

  it('SC-12 공유자 하나를 해제하면 남은 공유자 ID로 재조회한다', async () => {
    const user = userEvent.setup();
    setup({ categories: cats });
    await ready();
    await user.click(screen.getByRole('checkbox', { name: '비' }));
    await waitFor(() => expect(params().getAll('sharerId').length).toBe(2));
    expect(params().getAll('sharerId').sort()).toEqual(['c', 'u1']);
    expect(params().has('categoryId')).toBe(false);
  });

  it('SC-12 카테고리 하나를 해제하면 남은 카테고리 ID로 재조회한다', async () => {
    const user = userEvent.setup();
    setup({ categories: cats });
    await ready();
    await user.click(screen.getByRole('checkbox', { name: 'k2 (비)' }));
    await waitFor(() => expect(params().getAll('categoryId').length).toBe(2));
    expect(params().getAll('categoryId').sort()).toEqual(['k1', 'k3']);
  });

  it('SC-12 카테고리를 전부 해제하면 일정을 비우고 빈 문구를 보인다', async () => {
    const user = userEvent.setup();
    setup({ categories: cats, occurrences: withItems(occ()) });
    await screen.findByRole('button', { name: 'X, 10:00~11:00, 시작 전' });
    for (const n of ['k1', 'k2 (비)', 'k3 (씨)'])
      await user.click(screen.getByRole('checkbox', { name: n }));
    await waitFor(() => expect(stub()).toHaveAttribute('data-count', '0'));
    expect(await screen.findByText('이 달에는 일정이 없습니다')).toBeInTheDocument();
  });

  it('SC-12 필터 초기화는 모두 체크로 되돌린다', async () => {
    const user = userEvent.setup();
    setup({ categories: cats });
    await ready();
    await user.click(screen.getByRole('checkbox', { name: '비' }));
    await waitFor(() => expect(params().has('sharerId')).toBe(true));
    await user.click(screen.getByRole('button', { name: /초기화/ }));
    await waitFor(() => expect(params().has('sharerId')).toBe(false));
    expect(screen.getByRole('checkbox', { name: '비' })).toBeChecked();
  });
});

describe('FE-13·16 드래그 이동', () => {
  it('SC-13 이동하면 PATCH로 기간을 바꾸고 성공 토스트 후 재조회한다', async () => {
    const user = userEvent.setup();
    setup({ occurrences: withItems(occ()) });
    await screen.findByRole('button', { name: /^X,/ });
    const before = occRequests().length;
    await user.click(screen.getByRole('button', { name: 'stub-move' }));
    expect(await screen.findByText('일정 기간을 변경했습니다')).toBeInTheDocument();
    expect(patchBodies()).toHaveLength(1);
    expect(patchBodies()[0]).toMatchObject({
      startDate: '2026-12-11',
      endDate: '2026-12-11',
      startTime: '10:00',
      endTime: '11:00',
    });
    await waitFor(() => expect(occRequests().length).toBe(before + 1));
    expect(revert).not.toHaveBeenCalled();
  });

  it('SC-14 반복 일정도 전체 이동을 요청한다(분 이동)', async () => {
    const user = userEvent.setup();
    setup({ occurrences: withItems(occ({ isRecurring: true })) });
    await screen.findByRole('button', { name: /^X,/ });
    await user.click(screen.getByRole('button', { name: 'stub-move-recurring' }));
    expect(await screen.findByText('일정 기간을 변경했습니다')).toBeInTheDocument();
    expect(patchBodies()[0]).toMatchObject({ startTime: '10:30', endTime: '11:30' });
  });

  it('SC-13 403 SCHEDULE_READ_ONLY면 revert하고 서버 메시지를 토스트로 보인다', async () => {
    const user = userEvent.setup();
    setup({
      occurrences: withItems(occ()),
      patch: () => errorResponse(403, 'SCHEDULE_READ_ONLY', '읽기 전용 일정은 수정할 수 없습니다.'),
    });
    await screen.findByRole('button', { name: /^X,/ });
    await user.click(screen.getByRole('button', { name: 'stub-move' }));
    expect(await screen.findByText('읽기 전용 일정은 수정할 수 없습니다.')).toBeInTheDocument();
    expect(revert).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('일정 기간을 변경했습니다')).not.toBeInTheDocument();
  });

  it('SC-13 404 SCHEDULE_NOT_FOUND·400 VALIDATION_ERROR도 revert한다', async () => {
    const user = userEvent.setup();
    let n = 0;
    setup({
      occurrences: withItems(occ()),
      patch: () =>
        n++ === 0
          ? errorResponse(404, 'SCHEDULE_NOT_FOUND', '일정을 찾을 수 없습니다.')
          : errorResponse(400, 'VALIDATION_ERROR', '입력값이 올바르지 않습니다.'),
    });
    await screen.findByRole('button', { name: /^X,/ });
    await user.click(screen.getByRole('button', { name: 'stub-move' }));
    expect(await screen.findByText('일정을 찾을 수 없습니다.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'stub-move' }));
    expect(await screen.findByText('입력값이 올바르지 않습니다.')).toBeInTheDocument();
    expect(revert).toHaveBeenCalledTimes(2);
  });

  it('SC-13 네트워크 오류도 revert하고 성공 토스트는 없다', async () => {
    const user = userEvent.setup();
    setup({
      occurrences: withItems(occ()),
      patch: () => {
        throw new TypeError('network');
      },
    });
    await screen.findByRole('button', { name: /^X,/ });
    await user.click(screen.getByRole('button', { name: 'stub-move' }));
    await waitFor(() => expect(revert).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('일정 기간을 변경했습니다')).not.toBeInTheDocument();
  });
});
