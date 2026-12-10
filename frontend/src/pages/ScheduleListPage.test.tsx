import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { resetApiClient } from '../api/client';
import type { Category, Schedule } from '../api/types';
import {
  authResponse,
  callsTo,
  deferred,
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

const me = { id: 'u1', displayName: '홍길동' };
const cat = (id: string, name: string, owner = me, isMine = true): Category => ({
  id,
  name,
  isDefault: id === 'c0',
  isMine,
  owner,
  scheduleCount: isMine ? 0 : null,
  isShared: isMine ? false : null,
});
// 서버 순서: 기본·업무·가족 (비)·식사 (씨). 공유자 id 정렬은 u2(씨) < u5(비).
const CATEGORIES = [
  cat('c0', '기본'),
  cat('c1', '업무'),
  cat('c9', '가족', { id: 'u5', displayName: '비' }, false),
  cat('c8', '식사', { id: 'u2', displayName: '씨' }, false),
];

const schedule = (id: string, title: string, extra: Partial<Schedule> = {}): Schedule => ({
  id,
  title,
  memo: null,
  startAt: '2026-12-10T05:00:00.000Z',
  endAt: '2026-12-10T06:00:00.000Z',
  isAllDay: false,
  timeZone: 'Asia/Seoul',
  startDate: '2026-12-10',
  endDate: '2026-12-10',
  startTime: '14:00',
  endTime: '15:00',
  recurrence: null,
  isCompleted: false,
  progressStatus: 'NOT_STARTED',
  isMine: true,
  owner: me,
  category: { id: 'c1', name: '업무' },
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...extra,
});

const X = schedule('sx', '일정 X');
const Y = schedule('sy', '일정 Y', { progressStatus: 'IN_PROGRESS' });
const Z = schedule('sz', '일정 Z', { progressStatus: 'OVERDUE' });
const W = schedule('sw', '일정 W', { progressStatus: 'COMPLETED', isCompleted: true });
const EXERCISE = schedule('se', '운동', {
  recurrence: { frequency: 'WEEKLY', until: null },
  category: { id: 'c0', name: '기본' },
});
const FAMILY = schedule('sf', '가족 모임', {
  isMine: false,
  owner: { id: 'u5', displayName: '비' },
  category: { id: 'c9', name: '가족' },
});
const DEFAULT_LIST = [EXERCISE, Z, W, Y, X];

interface World {
  schedules: Schedule[];
  extra?: Record<string, RouteHandler>;
}

function setup({ schedules, extra = {} }: World) {
  const world = { schedules };
  routeFetch(fetchMock, {
    'POST /auth/refresh': () => jsonResponse(authResponse()),
    'GET /categories': () => jsonResponse({ categories: CATEGORIES }),
    'GET /schedules': () => jsonResponse({ schedules: world.schedules }),
    ...extra,
  });
  const view = renderWithProviders(<App />, { route: '/list' });
  return { world, view };
}

/** GET /schedules 호출의 URL 목록(상세 GET /schedules/{id}는 제외). */
const listCalls = () =>
  fetchMock.mock.calls
    .map((c) => c as [unknown, RequestInit | undefined])
    .filter(([url, init]) => {
      const method = (init?.method ?? 'GET').toUpperCase();
      return method === 'GET' && new URL(String(url), 'http://x').pathname === '/api/v1/schedules';
    })
    .map(([url]) => new URL(String(url), 'http://x'));
const lastQuery = () => listCalls().at(-1)!.searchParams;

const listEl = () => screen.findByRole('list', { name: '일정 목록' });
const rowsOf = (list: HTMLElement) => within(list).getAllByRole('listitem');
const rowOf = (title: string) => {
  const row = rowsOf(screen.getByRole('list', { name: '일정 목록' })).find((r) =>
    r.textContent?.includes(title),
  );
  if (!row) throw new Error(`row not found: ${title}`);
  return row;
};
const check = (name: string) => screen.getByRole('checkbox', { name });
const group = (name: string) => screen.getByRole('group', { name });

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
});

describe('SC-09 목록 조회·정렬', () => {
  it('SC-09 R1 기본은 sort=startAt·order=asc이고 서버 순서 그대로, 요청은 1회다', async () => {
    setup({ schedules: DEFAULT_LIST });
    const rows = rowsOf(await listEl());
    ['운동', '일정 Z', '일정 W', '일정 Y', '일정 X'].forEach((t, i) =>
      expect(rows[i]).toHaveTextContent(t),
    );
    expect(rows).toHaveLength(5);
    expect(listCalls()).toHaveLength(1);
    expect(lastQuery().get('sort')).toBe('startAt');
    expect(lastQuery().get('order')).toBe('asc');
    expect(lastQuery().getAll('status')).toEqual([]);
    expect(screen.getByRole('heading', { level: 1, name: '일정 목록' })).toBeInTheDocument();
    expect(screen.getByLabelText('정렬 기준')).toHaveValue('startAt');
    expect(screen.getByLabelText('정렬 방향')).toHaveValue('asc');
  });

  it('SC-09 R1 배지는 서버 progressStatus 라벨이다', async () => {
    setup({ schedules: DEFAULT_LIST });
    await listEl();
    expect(rowOf('일정 X')).toHaveTextContent('시작 전');
    expect(rowOf('일정 Y')).toHaveTextContent('진행 중');
    expect(rowOf('일정 Z')).toHaveTextContent('지연');
    expect(rowOf('일정 W')).toHaveTextContent('완료');
  });

  it('BR-12 반복 일정은 1행이고 반복 표시가 있다', async () => {
    setup({ schedules: DEFAULT_LIST });
    await listEl();
    const rows = rowsOf(screen.getByRole('list', { name: '일정 목록' }));
    expect(rows.filter((r) => r.textContent?.includes('운동'))).toHaveLength(1);
    expect(within(rowOf('운동')).getByRole('img', { name: '반복' })).toBeInTheDocument();
    expect(within(rowOf('일정 X')).queryByRole('img', { name: '반복' })).not.toBeInTheDocument();
  });

  it('SC-09 R2 BR-46 카테고리 필터는 기본·업무·가족 (비)·식사 (씨) 순서다', async () => {
    setup({ schedules: DEFAULT_LIST });
    await listEl();
    const names = await within(group('카테고리')).findAllByRole('checkbox');
    expect(
      names.map(
        (c) => c.getAttribute('aria-label') ?? (c as HTMLInputElement).labels?.[0]?.textContent,
      ),
    ).toEqual(['기본', '업무', '가족 (비)', '식사 (씨)']);
    const statuses = within(group('진행 상태')).getAllByRole('checkbox');
    expect(statuses.map((c) => (c as HTMLInputElement).labels?.[0]?.textContent)).toEqual([
      '시작 전',
      '진행 중',
      '완료',
      '지연',
    ]);
  });

  it('SC-09 R3 BR-24 시작 전+지연을 고르면 status 두 값으로 재조회하고 응답만 그린다', async () => {
    const user = userEvent.setup();
    const { world } = setup({ schedules: DEFAULT_LIST });
    await listEl();
    world.schedules = [Z, X];
    await user.click(check('시작 전'));
    await user.click(check('지연'));
    await waitFor(() =>
      expect(lastQuery().getAll('status').sort()).toEqual(['NOT_STARTED', 'OVERDUE']),
    );
    const rows = rowsOf(await listEl());
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('일정 Z');
    expect(rows[1]).toHaveTextContent('일정 X');
  });

  it('SC-09 R4 업무를 추가하면 categoryId가 status와 함께 전달된다', async () => {
    const user = userEvent.setup();
    setup({ schedules: DEFAULT_LIST });
    await listEl();
    await user.click(check('시작 전'));
    await user.click(check('업무'));
    await waitFor(() => expect(lastQuery().getAll('categoryId')).toEqual(['c1']));
    expect(lastQuery().getAll('status')).toEqual(['NOT_STARTED']);
  });

  it('SC-09 R5 종료 일시·내림차순을 고르면 sort=endAt·order=desc로 재조회한다', async () => {
    const user = userEvent.setup();
    const { world } = setup({ schedules: DEFAULT_LIST });
    await listEl();
    world.schedules = [...DEFAULT_LIST].reverse();
    await user.selectOptions(screen.getByLabelText('정렬 기준'), 'endAt');
    await user.selectOptions(screen.getByLabelText('정렬 방향'), 'desc');
    await waitFor(() => {
      expect(lastQuery().get('sort')).toBe('endAt');
      expect(lastQuery().get('order')).toBe('desc');
    });
    const rows = rowsOf(await listEl());
    expect(rows[0]).toHaveTextContent('일정 X');
    expect(rows[4]).toHaveTextContent('운동');
  });

  it('WF-03 필터 초기화는 status·categoryId만 비우고 정렬은 유지한다', async () => {
    const user = userEvent.setup();
    setup({ schedules: DEFAULT_LIST });
    await listEl();
    await user.selectOptions(screen.getByLabelText('정렬 기준'), 'endAt');
    await user.click(check('시작 전'));
    await user.click(check('업무'));
    await listEl();
    await user.click(screen.getByRole('button', { name: '필터 초기화' }));
    await waitFor(() => {
      expect(lastQuery().getAll('status')).toEqual([]);
      expect(lastQuery().getAll('categoryId')).toEqual([]);
    });
    expect(lastQuery().get('sort')).toBe('endAt');
    expect(screen.getByLabelText('정렬 기준')).toHaveValue('endAt');
    expect(check('시작 전')).not.toBeChecked();
    expect(check('업무')).not.toBeChecked();
  });
});

describe('공유 일정 행', () => {
  it('SC-17 R1 공유 행은 공유자 칩·읽기 전용이 있고 완료 체크박스가 없다', async () => {
    setup({ schedules: [FAMILY, X] });
    await listEl();
    const row = rowOf('가족 모임');
    expect(within(row).getByText('비')).toBeInTheDocument();
    expect(within(row).getByText('읽기 전용')).toBeInTheDocument();
    expect(within(row).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(rowOf('일정 X')).getByRole('checkbox')).toBeInTheDocument();
  });

  it('BR-28 공유자 점 색은 GET /categories 공유자 정렬 슬롯이다', async () => {
    setup({ schedules: [FAMILY] });
    await listEl();
    const dot = within(rowOf('가족 모임')).getByTestId('sharer-dot');
    // 공유자 id 정렬: u2(씨) < u5(비) → u5는 두 번째 슬롯
    await waitFor(() => expect(dot.getAttribute('style')).toContain('var(--sharer-2)'));
  });
});

describe('SC-22 필터 토글', () => {
  it('SC-22 R1 aria-expanded=false로 시작하고 접었다 펴도 선택이 유지된다', async () => {
    const user = userEvent.setup();
    setup({ schedules: DEFAULT_LIST });
    await listEl();
    const toggle = screen.getByRole('button', { name: '필터' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(screen.getByRole('button', { name: '필터' })).toHaveAttribute('aria-expanded', 'true');
    await user.click(check('시작 전'));
    await user.click(screen.getByRole('button', { name: '필터 (1)' }));
    expect(screen.getByRole('button', { name: '필터 (1)' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await user.click(screen.getByRole('button', { name: '필터 (1)' }));
    expect(check('시작 전')).toBeChecked();
  });

  it('SC-22 R1 토글 이름은 선택 건수를 포함해 필터 (N)이다', async () => {
    const user = userEvent.setup();
    setup({ schedules: DEFAULT_LIST });
    await listEl();
    await user.click(check('시작 전'));
    await user.click(check('지연'));
    await user.click(check('업무'));
    expect(await screen.findByRole('button', { name: '필터 (3)' })).toBeInTheDocument();
  });
});

describe('FR-13 완료 토글', () => {
  it('FR-13 완료 체크는 PATCH {isCompleted:true}이고 응답으로 배지를 바꾸며 재조회하지 않는다', async () => {
    const user = userEvent.setup();
    setup({
      schedules: DEFAULT_LIST,
      extra: {
        'PATCH /schedules/sx': () =>
          jsonResponse({ ...X, isCompleted: true, progressStatus: 'COMPLETED' }),
      },
    });
    await listEl();
    await user.click(check('일정 X 완료 표시'));
    await waitFor(() => expect(rowOf('일정 X')).not.toHaveTextContent('시작 전'));
    expect(rowOf('일정 X')).toHaveTextContent('완료');
    expect(check('일정 X 완료 표시')).toBeChecked();
    const patches = callsTo(fetchMock, 'PATCH /schedules/sx');
    expect(patches).toHaveLength(1);
    expect(JSON.parse(String(patches[0].body))).toEqual({ isCompleted: true });
    expect(listCalls()).toHaveLength(1);
  });

  it('FR-13 토글 중에는 그 체크박스가 비활성이다', async () => {
    const user = userEvent.setup();
    const gate = deferred<void>();
    setup({
      schedules: DEFAULT_LIST,
      extra: {
        'PATCH /schedules/sx': async () => {
          await gate.promise;
          return jsonResponse({ ...X, isCompleted: true, progressStatus: 'COMPLETED' });
        },
      },
    });
    await listEl();
    await user.click(check('일정 X 완료 표시'));
    await waitFor(() => expect(check('일정 X 완료 표시')).toBeDisabled());
    expect(check('일정 Y 완료 표시')).toBeEnabled();
    gate.resolve();
    await waitFor(() => expect(check('일정 X 완료 표시')).toBeEnabled());
  });

  it('WF-03 토글 실패는 체크를 원상 복구하고 토스트를 띄운다', async () => {
    const user = userEvent.setup();
    setup({
      schedules: DEFAULT_LIST,
      extra: { 'PATCH /schedules/sx': () => errorResponse(500, 'INTERNAL', '오류') },
    });
    await listEl();
    await user.click(check('일정 X 완료 표시'));
    expect(await screen.findByText('완료 상태를 바꾸지 못했습니다')).toBeInTheDocument();
    expect(check('일정 X 완료 표시')).not.toBeChecked();
    expect(check('일정 X 완료 표시')).toBeEnabled();
    expect(rowOf('일정 X')).toHaveTextContent('시작 전');
  });
});

describe('이동', () => {
  it('WF-03 행 링크는 /schedules/{id}로 가고 닫으면 /list로 돌아온다', async () => {
    const user = userEvent.setup();
    setup({
      schedules: DEFAULT_LIST,
      extra: { 'GET /schedules/sx': () => jsonResponse(X) },
    });
    await listEl();
    const link = within(rowOf('일정 X')).getByRole('link');
    expect(link).toHaveAttribute('href', '/schedules/sx');
    await user.click(link);
    expect(await screen.findByRole('heading', { level: 1, name: '일정 상세' })).toBeVisible();
    await screen.findByRole('heading', { level: 2, name: /일정 X/ });
    await user.click(screen.getByRole('button', { name: '닫기' }));
    expect(await screen.findByRole('heading', { level: 1, name: '일정 목록' })).toBeVisible();
  });

  it('WF-03 일정 등록 링크는 /schedules/new로 간다', async () => {
    const user = userEvent.setup();
    setup({ schedules: DEFAULT_LIST });
    await listEl();
    const link = screen.getByRole('link', { name: '일정 등록' });
    expect(link).toHaveAttribute('href', '/schedules/new');
    await user.click(link);
    expect(await screen.findByRole('heading', { level: 1, name: '일정 등록' })).toBeVisible();
  });
});

describe('빈 상태', () => {
  it('WF-03 일정이 없으면 안내 문구와 일정 등록 링크가 있다', async () => {
    setup({ schedules: [] });
    expect(await screen.findByText('아직 일정이 없습니다')).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: '일정 등록' });
    expect(links).toHaveLength(2);
    links.forEach((l) => expect(l).toHaveAttribute('href', '/schedules/new'));
  });

  it('WF-03 필터 결과가 없으면 안내 문구와 필터 초기화로 재조회한다', async () => {
    const user = userEvent.setup();
    const { world } = setup({ schedules: DEFAULT_LIST });
    await listEl();
    world.schedules = [];
    await user.click(check('진행 중'));
    expect(await screen.findByText('조건에 맞는 일정이 없습니다')).toBeInTheDocument();
    const resets = screen.getAllByRole('button', { name: '필터 초기화' });
    expect(resets).toHaveLength(2);
    world.schedules = DEFAULT_LIST;
    await user.click(resets[1]);
    expect(rowsOf(await listEl())).toHaveLength(5);
    expect(lastQuery().getAll('status')).toEqual([]);
    expect(check('진행 중')).not.toBeChecked();
  });
});

describe('WF-13 로딩·오류', () => {
  it('WF-13 로딩 중에는 목록 영역에 스켈레톤이 있고 패널·정렬은 남는다', async () => {
    const gate = deferred<void>();
    const { view } = setup({
      schedules: DEFAULT_LIST,
      extra: {
        'GET /schedules': async () => {
          await gate.promise;
          return jsonResponse({ schedules: DEFAULT_LIST });
        },
      },
    });
    await screen.findByRole('heading', { level: 1, name: '일정 목록' });
    expect(view.container.querySelector('[aria-busy="true"]')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: '일정 목록' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '필터' })).toBeInTheDocument();
    expect(screen.getByLabelText('정렬 기준')).toBeInTheDocument();
    gate.resolve();
    await listEl();
  });

  it('WF-13 목록 조회 실패는 다시 시도로 복구한다', async () => {
    const user = userEvent.setup();
    let fail = true;
    setup({
      schedules: DEFAULT_LIST,
      extra: {
        'GET /schedules': () =>
          fail ? errorResponse(500, 'INTERNAL', '서버 오류') : jsonResponse({ schedules: [X] }),
      },
    });
    expect(await screen.findByText('불러오지 못했습니다')).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(rowsOf(await listEl())).toHaveLength(1);
  });

  it('WF-13 카테고리 조회 실패는 그룹 안에 다시 시도가 있고 목록은 보인다', async () => {
    const user = userEvent.setup();
    let fail = true;
    setup({
      schedules: DEFAULT_LIST,
      extra: {
        'GET /categories': () =>
          fail ? errorResponse(500, 'INTERNAL', '오류') : jsonResponse({ categories: CATEGORIES }),
      },
    });
    const list = await listEl();
    expect(rowsOf(list)).toHaveLength(5);
    const catGroup = group('카테고리');
    expect(await within(catGroup).findByText('불러오지 못했습니다')).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    fail = false;
    await user.click(within(catGroup).getByRole('button', { name: '다시 시도' }));
    expect(await within(group('카테고리')).findByRole('checkbox', { name: '업무' })).toBeVisible();
  });
});

describe('FE-11 공유자·기간 필터', () => {
  const dateInput = (name: '시작일' | '종료일') => screen.getByLabelText(name) as HTMLInputElement;

  it('SC-10 공유자 그룹은 나, 이어서 id 오름차순 공유자이고 모두 체크돼 있다', async () => {
    setup({ schedules: DEFAULT_LIST });
    await listEl();
    const boxes = await within(group('공유자')).findAllByRole('checkbox');
    expect(boxes.map((c) => (c as HTMLInputElement).labels?.[0]?.textContent)).toEqual([
      '나',
      '씨',
      '비',
    ]);
    boxes.forEach((b) => expect(b).toBeChecked());
    expect(lastQuery().getAll('sharerId')).toEqual([]);
    expect(lastQuery().has('from')).toBe(false);
    expect(lastQuery().has('to')).toBe(false);
  });

  it('SC-10 공유자 하나를 해제하면 남은 공유자 ID가 sharerId 키 반복으로 간다', async () => {
    const user = userEvent.setup();
    setup({ schedules: DEFAULT_LIST });
    await listEl();
    await user.click(await within(group('공유자')).findByRole('checkbox', { name: '비' }));
    await waitFor(() => expect(lastQuery().getAll('sharerId').length).toBe(2));
    expect(lastQuery().getAll('sharerId').sort()).toEqual(['u1', 'u2']);
  });

  it('SC-10 공유자를 모두 해제하면 요청 없이 빈 결과(조건 불일치)와 필터 초기화를 보인다', async () => {
    const user = userEvent.setup();
    setup({ schedules: DEFAULT_LIST });
    await listEl();
    const g = group('공유자');
    for (const n of ['나', '씨', '비'])
      await user.click(await within(g).findByRole('checkbox', { name: n }));
    expect(await screen.findByText('조건에 맞는 일정이 없습니다')).toBeInTheDocument();
    const resets = screen.getAllByRole('button', { name: '필터 초기화' });
    await user.click(resets[resets.length - 1]);
    expect(rowsOf(await listEl())).toHaveLength(5);
    expect(within(group('공유자')).getByRole('checkbox', { name: '나' })).toBeChecked();
  });

  it('SC-10 기간을 입력하면 from·to를 함께 보낸다', async () => {
    const user = userEvent.setup();
    setup({ schedules: DEFAULT_LIST });
    await listEl();
    await user.type(dateInput('시작일'), '2026-12-01');
    // 하나만 있으면 기간 파라미터는 보내지 않는다
    expect(lastQuery().has('from')).toBe(false);
    await user.type(dateInput('종료일'), '2026-12-31');
    await waitFor(() => expect(lastQuery().get('from')).toBe('2026-12-01'));
    expect(lastQuery().get('to')).toBe('2026-12-31');
  });

  it('SC-10 from=to(같은 날)도 유효하다', async () => {
    const user = userEvent.setup();
    setup({ schedules: DEFAULT_LIST });
    await listEl();
    await user.type(dateInput('시작일'), '2026-12-10');
    await user.type(dateInput('종료일'), '2026-12-10');
    await waitFor(() => expect(lastQuery().get('to')).toBe('2026-12-10'));
    expect(screen.queryByText('종료일은 시작일보다 빠를 수 없습니다.')).not.toBeInTheDocument();
  });

  it('SC-10 from>to면 인라인 오류를 보이고 기간 파라미터를 보내지 않는다', async () => {
    const user = userEvent.setup();
    setup({ schedules: DEFAULT_LIST });
    await listEl();
    await user.type(dateInput('시작일'), '2026-12-31');
    await user.type(dateInput('종료일'), '2026-12-01');
    expect(await screen.findByText('종료일은 시작일보다 빠를 수 없습니다.')).toBeInTheDocument();
    expect(lastQuery().has('from')).toBe(false);
    expect(lastQuery().has('to')).toBe(false);
  });

  it('SC-10 필터 건수는 공유자 해제 수와 기간(1)을 포함한다', async () => {
    const user = userEvent.setup();
    setup({ schedules: DEFAULT_LIST });
    await listEl();
    await user.click(await within(group('공유자')).findByRole('checkbox', { name: '비' }));
    await user.type(dateInput('시작일'), '2026-12-01');
    expect(await screen.findByRole('button', { name: '필터 (2)' })).toBeInTheDocument();
  });

  it('SC-10 필터 초기화는 공유자·기간까지 모두 되돌리고 정렬은 유지한다', async () => {
    const user = userEvent.setup();
    setup({ schedules: DEFAULT_LIST });
    await listEl();
    await user.selectOptions(screen.getByLabelText('정렬 기준'), 'endAt');
    await user.click(await within(group('공유자')).findByRole('checkbox', { name: '비' }));
    await user.type(dateInput('시작일'), '2026-12-01');
    await user.type(dateInput('종료일'), '2026-12-31');
    await waitFor(() => expect(lastQuery().get('from')).toBe('2026-12-01'));
    await user.click(screen.getByRole('button', { name: '필터 초기화' }));
    await waitFor(() => {
      expect(lastQuery().getAll('sharerId')).toEqual([]);
      expect(lastQuery().has('from')).toBe(false);
    });
    expect(dateInput('시작일')).toHaveValue('');
    expect(dateInput('종료일')).toHaveValue('');
    expect(within(group('공유자')).getByRole('checkbox', { name: '비' })).toBeChecked();
    expect(lastQuery().get('sort')).toBe('endAt');
  });

  it('SC-10 서버 400(VALIDATION_ERROR)이면 오류 상태와 다시 시도를 보인다', async () => {
    setup({
      schedules: DEFAULT_LIST,
      extra: {
        'GET /schedules': () =>
          errorResponse(400, 'VALIDATION_ERROR', '종료일은 시작일보다 빠를 수 없습니다.'),
      },
    });
    expect(await screen.findByRole('button', { name: '다시 시도' })).toBeInTheDocument();
  });
});
