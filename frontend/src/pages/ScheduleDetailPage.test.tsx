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
  isDefault: false,
  isMine,
  owner,
  scheduleCount: isMine ? 0 : null,
  isShared: isMine ? false : null,
});

const schedule = (extra: Partial<Schedule> = {}): Schedule => ({
  id: 's1',
  title: '주간 회의',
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

const shared = (extra: Partial<Schedule> = {}) =>
  schedule({
    isMine: false,
    owner: { id: 'u5', displayName: '비' },
    category: { id: 'c9', name: '가족' },
    memo: '저녁 식사',
    ...extra,
  });

type Route = string | { pathname: string; search?: string; state?: unknown };
const withFrom: Route = { pathname: '/schedules/s1', state: { from: '/list' } };

function setup(
  s: Schedule | RouteHandler,
  route: Route = withFrom,
  extra: Record<string, RouteHandler> = {},
) {
  routeFetch(fetchMock, {
    'POST /auth/refresh': () => jsonResponse(authResponse()),
    'GET /schedules/s1': typeof s === 'function' ? s : () => jsonResponse(s),
    'GET /categories': () =>
      jsonResponse({
        categories: [
          cat('c1', '업무'),
          cat('c7', '친구', { id: 'u3', displayName: '다' }, false),
          cat('c9', '가족', { id: 'u5', displayName: '비' }, false),
          cat('c8', '동호회', { id: 'u2', displayName: '나' }, false),
        ],
      }),
    'GET /schedules': () => jsonResponse({ schedules: [] }),
    ...extra,
  });
  return renderWithProviders(<App />, { route });
}

const loaded = () => screen.findByRole('heading', { level: 2 });
const listShown = () => screen.findByRole('heading', { name: /일정 목록/ });
const bodyOf = (init: RequestInit | undefined) => JSON.parse(String(init?.body));
const toggleBtn = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
});

describe('FR-12 일정 상세 표시', () => {
  it('FR-12 기본 표시', async () => {
    setup(schedule());
    expect(await screen.findByRole('heading', { level: 1, name: '일정 상세' })).toBeVisible();
    expect(await loaded()).toHaveTextContent('주간 회의');
    expect(screen.getByText('2026-12-10 14:00 ~ 15:00')).toBeInTheDocument();
    expect(screen.getByText('업무')).toBeInTheDocument();
    expect(screen.getByText('시작 전')).toBeInTheDocument();
    expect(screen.getByText('메모 없음')).toBeInTheDocument();
  });

  it('BR-36 종일 하루와 여러 날', async () => {
    setup(
      schedule({
        isAllDay: true,
        startTime: null,
        endTime: null,
        startDate: '2026-12-15',
        endDate: '2026-12-15',
      }),
    );
    expect(await screen.findByText('2026-12-15 종일')).toBeInTheDocument();
  });

  it('BR-36 종일 여러 날', async () => {
    setup(
      schedule({
        isAllDay: true,
        startTime: null,
        endTime: null,
        startDate: '2026-12-15',
        endDate: '2026-12-17',
      }),
    );
    expect(await screen.findByText('2026-12-15 ~ 2026-12-17 종일')).toBeInTheDocument();
  });

  it('FR-12 여러 날 시간 일정', async () => {
    setup(
      schedule({
        startDate: '2026-12-14',
        endDate: '2026-12-15',
        startTime: '09:00',
        endTime: '18:00',
      }),
    );
    expect(await screen.findByText('2026-12-14 09:00 ~ 2026-12-15 18:00')).toBeInTheDocument();
  });

  it('FR-11 반복 요약 두 형태와 비반복은 반복 행이 없다', async () => {
    setup(schedule({ recurrence: { frequency: 'WEEKLY', until: null } }));
    expect(await screen.findByText('매주 · 무기한')).toBeInTheDocument();
  });

  it('FR-11 종료일이 있는 반복 요약', async () => {
    setup(schedule({ recurrence: { frequency: 'MONTHLY', until: '2027-06-30' } }));
    expect(await screen.findByText('매월 · 2027-06-30까지')).toBeInTheDocument();
  });

  it('FR-11 비반복 일정에는 반복 행이 없다', async () => {
    setup(schedule());
    await loaded();
    expect(screen.queryByText('반복')).not.toBeInTheDocument();
  });

  it('WF-13 로딩 중에는 스켈레톤이 보인다', async () => {
    const d = deferred<Response>();
    setup(() => d.promise);
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).not.toBeNull());
    d.resolve(jsonResponse(schedule()));
    await loaded();
  });

  it('FR-12 메모가 있으면 메모를 보인다', async () => {
    setup(schedule({ memo: '준비물 확인' }));
    expect(await screen.findByText('준비물 확인')).toBeInTheDocument();
    expect(screen.queryByText('메모 없음')).not.toBeInTheDocument();
  });
});

describe('내 일정 동작', () => {
  it('FR-12 내 일정은 버튼 3개가 있고 읽기 전용이 없으며 카테고리를 요청하지 않는다', async () => {
    setup(schedule());
    await loaded();
    expect(toggleBtn('완료 처리')).toBeInTheDocument();
    expect(toggleBtn('수정')).toBeInTheDocument();
    expect(toggleBtn('삭제')).toBeInTheDocument();
    expect(screen.queryByText('읽기 전용')).not.toBeInTheDocument();
    expect(callsTo(fetchMock, 'GET /categories')).toHaveLength(0);
  });

  it('SC-08 R1 완료 처리는 PATCH {isCompleted:true} 후 완료 배지·완료 해제이고 재조회가 없다', async () => {
    const user = userEvent.setup();
    setup(schedule(), withFrom, {
      'PATCH /schedules/s1': () =>
        jsonResponse(schedule({ isCompleted: true, progressStatus: 'COMPLETED' })),
    });
    await loaded();
    await user.click(toggleBtn('완료 처리'));
    expect(await screen.findByText('완료')).toBeInTheDocument();
    expect(toggleBtn('완료 해제')).toBeInTheDocument();
    expect(bodyOf(callsTo(fetchMock, 'PATCH /schedules/s1')[0])).toEqual({ isCompleted: true });
    expect(callsTo(fetchMock, 'GET /schedules/s1')).toHaveLength(1);
  });

  it('SC-08 R2 완료 해제는 PATCH {isCompleted:false} 후 지연으로 바뀐다', async () => {
    const user = userEvent.setup();
    setup(schedule({ isCompleted: true, progressStatus: 'COMPLETED' }), withFrom, {
      'PATCH /schedules/s1': () => jsonResponse(schedule({ progressStatus: 'OVERDUE' })),
    });
    await loaded();
    await user.click(toggleBtn('완료 해제'));
    expect(await screen.findByText('지연')).toBeInTheDocument();
    expect(bodyOf(callsTo(fetchMock, 'PATCH /schedules/s1')[0])).toEqual({ isCompleted: false });
  });

  it('FR-13 토글 중에는 완료 버튼이 비활성이다', async () => {
    const user = userEvent.setup();
    const d = deferred<Response>();
    setup(schedule(), withFrom, { 'PATCH /schedules/s1': () => d.promise });
    await loaded();
    await user.click(toggleBtn('완료 처리'));
    await waitFor(() => expect(toggleBtn('완료 처리')).toBeDisabled());
    d.resolve(jsonResponse(schedule({ isCompleted: true, progressStatus: 'COMPLETED' })));
    expect(await screen.findByText('완료')).toBeInTheDocument();
  });

  it('WF-13 토글 실패는 alert로 알리고 배지는 그대로다', async () => {
    const user = userEvent.setup();
    setup(schedule(), withFrom, {
      'PATCH /schedules/s1': () => errorResponse(500, 'INTERNAL', '서버 오류입니다.'),
    });
    await loaded();
    await user.click(toggleBtn('완료 처리'));
    expect(await screen.findByRole('alert')).toHaveTextContent('서버 오류입니다.');
    expect(screen.getByText('시작 전')).toBeInTheDocument();
    expect(toggleBtn('완료 처리')).toBeEnabled();
  });

  it('BR-14a 반복 일정이면 모든 회차 안내가 보인다', async () => {
    setup(schedule({ recurrence: { frequency: 'DAILY', until: null } }));
    expect(await screen.findByText('수정·삭제는 모든 회차에 적용됩니다.')).toBeInTheDocument();
  });

  it('SC-07 R2 삭제 대화상자에 모든 회차 문구가 없고 확인 시 DELETE·토스트·from 이동', async () => {
    const user = userEvent.setup();
    setup(schedule(), withFrom, {
      'DELETE /schedules/s1': () => new Response(null, { status: 204 }),
    });
    await loaded();
    await user.click(toggleBtn('삭제'));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('일정을 삭제할까요?')).toBeInTheDocument();
    expect(within(dialog).queryByText(/모든 회차/)).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '삭제' }));
    expect(await screen.findByText('일정을 삭제했습니다')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'DELETE /schedules/s1')).toHaveLength(1);
    await listShown();
  });

  it('SC-07 R3 반복 일정 삭제 대화상자에 모든 회차 삭제 문구가 있다', async () => {
    const user = userEvent.setup();
    setup(schedule({ recurrence: { frequency: 'DAILY', until: null } }));
    await loaded();
    await user.click(toggleBtn('삭제'));
    expect(
      within(screen.getByRole('dialog')).getByText('반복 일정의 모든 회차가 삭제됩니다.'),
    ).toBeInTheDocument();
  });

  it('WF-13 삭제 대화상자 취소는 DELETE를 보내지 않는다', async () => {
    const user = userEvent.setup();
    setup(schedule());
    await loaded();
    await user.click(toggleBtn('삭제'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(callsTo(fetchMock, 'DELETE /schedules/s1')).toHaveLength(0);
  });

  it('WF-13 삭제 실패는 alert로 알린다', async () => {
    const user = userEvent.setup();
    setup(schedule(), withFrom, {
      'DELETE /schedules/s1': () => errorResponse(500, 'INTERNAL', '삭제하지 못했습니다.'),
    });
    await loaded();
    await user.click(toggleBtn('삭제'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '삭제' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('삭제하지 못했습니다.');
  });

  it('FR-12 수정 버튼은 일정 수정 폼으로 가고 저장 후 원래 from으로 돌아간다', async () => {
    const user = userEvent.setup();
    setup(schedule(), withFrom, {
      'PATCH /schedules/s1': () => jsonResponse(schedule()),
    });
    await loaded();
    await user.click(toggleBtn('수정'));
    expect(await screen.findByRole('heading', { level: 1, name: '일정 수정' })).toBeVisible();
    await user.click(await screen.findByRole('button', { name: '저장' }));
    await listShown();
  });
});

describe('공유 일정', () => {
  it('SC-17 R2 BR-43 공유 일정은 제목·기간·메모·카테고리·공유자·읽기 전용을 보인다', async () => {
    setup(shared());
    expect(await loaded()).toHaveTextContent('주간 회의');
    expect(screen.getByText('2026-12-10 14:00 ~ 15:00')).toBeInTheDocument();
    expect(screen.getByText('저녁 식사')).toBeInTheDocument();
    expect(screen.getByText('가족')).toBeInTheDocument();
    expect(screen.getByText('공유자')).toBeInTheDocument();
    expect(screen.getByText('비')).toBeInTheDocument();
    expect(screen.getByText('읽기 전용')).toBeInTheDocument();
  });

  it('SC-08 R3 BR-20a BR-20b 공유 일정에는 완료·수정·삭제 버튼이 없다', async () => {
    setup(shared());
    await loaded();
    expect(screen.queryByRole('button', { name: '완료 처리' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '완료 해제' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '수정' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '삭제' })).not.toBeInTheDocument();
  });

  it('BR-28 공유자 점 색은 GET /categories 공유자 정렬 슬롯이다', async () => {
    // 공유자 id 정렬: u2(나) < u3(다) < u5(비) → u5는 세 번째 슬롯
    setup(shared());
    const dot = await screen.findByTestId('sharer-dot');
    await waitFor(() => expect(dot.getAttribute('style')).toContain('var(--sharer-3)'));
    expect(callsTo(fetchMock, 'GET /categories')).toHaveLength(1);
  });

  it('BR-28 공유자 목록 조회가 실패해도 칩은 보인다', async () => {
    setup(shared(), withFrom, {
      'GET /categories': () => errorResponse(500, 'INTERNAL', '오류'),
    });
    expect(await screen.findByText('비')).toBeInTheDocument();
    expect(screen.getByText('읽기 전용')).toBeInTheDocument();
  });
});

describe('일정 상세 오류·이동', () => {
  it.each([
    [404, 'SCHEDULE_NOT_FOUND'],
    [403, 'FORBIDDEN'],
  ])(
    'SC-17 E2 %i는 볼 수 없는 일정입니다와 캘린더로 이동 링크이고 버튼이 없다',
    async (status, code) => {
      setup(() => errorResponse(status, code, '오류'));
      expect(await screen.findByText('볼 수 없는 일정입니다')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: '캘린더로 이동' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '수정' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '삭제' })).not.toBeInTheDocument();
    },
  );

  it('WF-13 500은 다시 시도로 성공한다', async () => {
    const user = userEvent.setup();
    let n = 0;
    setup(() => (n++ === 0 ? errorResponse(500, 'INTERNAL', '오류') : jsonResponse(schedule())));
    expect(await screen.findByText(/불러오지 못했습니다/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(await loaded()).toHaveTextContent('주간 회의');
  });

  it('WF-07 닫기는 from으로 가고 from이 없으면 /calendar로 간다', async () => {
    const user = userEvent.setup();
    setup(schedule());
    await loaded();
    await user.click(screen.getByRole('button', { name: '닫기' }));
    await listShown();
  });

  it('WF-07 from이 없으면 닫기는 /calendar로 간다', async () => {
    const user = userEvent.setup();
    setup(schedule(), '/schedules/s1');
    await loaded();
    await user.click(screen.getByRole('button', { name: '닫기' }));
    expect(await screen.findByTestId('calendar-stub')).toBeInTheDocument();
  });
});
