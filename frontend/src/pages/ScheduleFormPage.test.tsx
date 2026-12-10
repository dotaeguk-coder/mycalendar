import { fireEvent, screen, waitFor, within } from '@testing-library/react';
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
const cat = (id: string, name: string, extra: Partial<Category> = {}): Category => ({
  id,
  name,
  isDefault: false,
  isMine: true,
  owner: me,
  scheduleCount: 0,
  isShared: false,
  ...extra,
});
const categories: Category[] = [
  cat('c0', '기본', { isDefault: true }),
  cat('c1', '업무'),
  cat('c9', '가족', {
    isMine: false,
    scheduleCount: null,
    isShared: null,
    owner: { id: 'u2', displayName: '비' },
  }),
];

const schedule = (extra: Partial<Schedule> = {}): Schedule => ({
  id: 's1',
  title: '기존 회의',
  memo: '기존 메모',
  startAt: '2026-12-10T07:00:00.000Z',
  endAt: '2026-12-10T08:00:00.000Z',
  isAllDay: false,
  timeZone: 'Asia/Seoul',
  startDate: '2026-12-10',
  endDate: '2026-12-10',
  startTime: '07:00',
  endTime: '08:00',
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

type Route = string | { pathname: string; search?: string; state?: unknown };
const fromList = (pathname: string, search = ''): Route => ({
  pathname,
  search,
  state: { from: '/list' },
});

function setup(route: Route, extra: Record<string, RouteHandler> = {}) {
  routeFetch(fetchMock, {
    'POST /auth/refresh': () => jsonResponse(authResponse()),
    'GET /categories': () => jsonResponse({ categories }),
    'GET /schedules': () => jsonResponse({ schedules: [] }),
    ...extra,
  });
  return renderWithProviders(<App />, { route });
}

const bodyOf = (init: RequestInit | undefined) => JSON.parse(String(init?.body));
const field = (name: string) => screen.getByLabelText(name);
const save = () => screen.getByRole('button', { name: '저장' });
const setTime = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const newForm = async (search = '?date=2026-12-14', extra: Record<string, RouteHandler> = {}) => {
  setup(fromList('/schedules/new', search), extra);
  await screen.findByRole('heading', { level: 1, name: '일정 등록' });
};
const editForm = async (s: Schedule, extra: Record<string, RouteHandler> = {}) => {
  setup(fromList(`/schedules/${s.id}/edit`), {
    [`GET /schedules/${s.id}`]: () => jsonResponse(s),
    ...extra,
  });
  await screen.findByRole('heading', { level: 1, name: '일정 수정' });
};
const listShown = () => screen.findByRole('heading', { name: /일정 목록/ });
const created = () => jsonResponse(schedule(), 201);
const bad = (message: string) => errorResponse(400, 'VALIDATION_ERROR', message);

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
});

describe('일정 등록 폼', () => {
  it('SC-11 R5 ?date 값이 시작·종료 일자에 채워진다', async () => {
    await newForm('?date=2026-12-14');
    expect(field('시작 일자')).toHaveValue('2026-12-14');
    expect(field('종료 일자')).toHaveValue('2026-12-14');
  });

  it.each(['', '?date=abc', '?date=2026-1-4'])(
    'WF-06 date가 없거나 형식 오류(%s)면 오늘로 채운다',
    async (search) => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 11, 9, 12, 0, 0));
      await newForm(search);
      expect(field('시작 일자')).toHaveValue('2026-12-09');
      expect(field('종료 일자')).toHaveValue('2026-12-09');
    },
  );

  it('WF-06 제목은 일정 등록이고 삭제 버튼·반복 안내가 없으며 카운터는 0/100이다', async () => {
    await newForm();
    expect(screen.queryByRole('button', { name: '삭제' })).not.toBeInTheDocument();
    expect(screen.queryByText('반복 일정은 모든 회차에 적용됩니다.')).not.toBeInTheDocument();
    expect(screen.getByText('0/100')).toBeInTheDocument();
  });

  it('BR-05 카테고리 선택지는 내 것만이고 기본값은 기본이다', async () => {
    await newForm();
    const select = field('카테고리');
    const names = within(select)
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(names).toEqual(['기본', '업무']);
    expect(select).toHaveValue('c0');
  });

  it('SC-05 1 주간 회의를 시간과 업무로 저장하면 POST 본문·토스트·from 이동', async () => {
    const user = userEvent.setup();
    await newForm('?date=2026-12-14', { 'POST /schedules': created });
    await user.type(field('제목'), '주간 회의');
    setTime('시작 시간', '14:00');
    setTime('종료 시간', '15:00');
    await user.selectOptions(field('카테고리'), '업무');
    await user.click(save());
    expect(await screen.findByText('일정을 저장했습니다')).toBeInTheDocument();
    expect(bodyOf(callsTo(fetchMock, 'POST /schedules')[0])).toEqual({
      title: '주간 회의',
      startDate: '2026-12-14',
      endDate: '2026-12-14',
      startTime: '14:00',
      endTime: '15:00',
      isAllDay: false,
      memo: null,
      categoryId: 'c1',
      recurrence: null,
    });
    await listShown();
  });

  it('SC-05 2 BR-36 시간을 비우면 isAllDay true, 시간 null, 기본 id로 보낸다', async () => {
    const user = userEvent.setup();
    await newForm('?date=2026-12-14', { 'POST /schedules': created });
    await user.type(field('제목'), '휴가');
    await user.click(save());
    await listShown();
    expect(bodyOf(callsTo(fetchMock, 'POST /schedules')[0])).toMatchObject({
      isAllDay: true,
      startTime: null,
      endTime: null,
      categoryId: 'c0',
    });
  });

  it('BR-36 종일을 체크하면 시간 칸이 disabled이고 시간은 전송하지 않는다', async () => {
    const user = userEvent.setup();
    await newForm('?date=2026-12-14', { 'POST /schedules': created });
    await user.type(field('제목'), '출장');
    setTime('시작 시간', '09:00');
    setTime('종료 시간', '10:00');
    await user.click(field('종일'));
    expect(field('시작 시간')).toBeDisabled();
    expect(field('종료 시간')).toBeDisabled();
    await user.click(save());
    await listShown();
    expect(bodyOf(callsTo(fetchMock, 'POST /schedules')[0])).toMatchObject({
      isAllDay: true,
      startTime: null,
      endTime: null,
    });
  });

  it('FR-11 반복이 없으면 종료 조건이 없고, 매월이면 무기한이 선택된 채 나타난다', async () => {
    const user = userEvent.setup();
    await newForm();
    expect(screen.queryByRole('group', { name: '종료 조건' })).not.toBeInTheDocument();
    await user.selectOptions(field('반복'), '매월');
    const group = screen.getByRole('group', { name: '종료 조건' });
    expect(within(group).getByRole('radio', { name: '무기한' })).toBeChecked();
    expect(screen.queryByLabelText('반복 종료일')).not.toBeInTheDocument();
  });

  it('SC-06 1 월말 정산 매월·종료일 2027-06-30·종일을 보낸다', async () => {
    const user = userEvent.setup();
    await newForm('?date=2026-12-14', { 'POST /schedules': created });
    await user.type(field('제목'), '월말 정산');
    await user.selectOptions(field('반복'), '매월');
    await user.click(screen.getByRole('radio', { name: '종료일' }));
    fireEvent.change(field('반복 종료일'), { target: { value: '2027-06-30' } });
    await user.click(save());
    await listShown();
    expect(bodyOf(callsTo(fetchMock, 'POST /schedules')[0])).toMatchObject({
      isAllDay: true,
      recurrence: { frequency: 'MONTHLY', until: '2027-06-30' },
    });
  });

  it('SC-06 2 운동 매주 무기한은 until null로 보낸다', async () => {
    const user = userEvent.setup();
    await newForm('?date=2026-12-14', { 'POST /schedules': created });
    await user.type(field('제목'), '운동');
    await user.selectOptions(field('반복'), '매주');
    await user.click(save());
    await listShown();
    expect(bodyOf(callsTo(fetchMock, 'POST /schedules')[0]).recurrence).toEqual({
      frequency: 'WEEKLY',
      until: null,
    });
  });

  it('WF-06 저장 중에는 저장 중… 이고 비활성이다', async () => {
    const user = userEvent.setup();
    const d = deferred<Response>();
    await newForm('?date=2026-12-14', { 'POST /schedules': () => d.promise });
    await user.type(field('제목'), '회의');
    await user.click(save());
    const busy = await screen.findByRole('button', { name: '저장 중…' });
    expect(busy).toBeDisabled();
    d.resolve(created());
    await listShown();
  });

  it('WF-13 카테고리 조회 실패 시 불러오지 못했습니다가 보인다', async () => {
    setup(fromList('/schedules/new'), {
      'GET /categories': () => errorResponse(500, 'INTERNAL', '오류'),
    });
    expect(await screen.findByText(/불러오지 못했습니다/)).toBeInTheDocument();
  });
});

describe('일정 폼 클라이언트 검증', () => {
  it('SC-05 E1 빈 제목은 인라인 오류·포커스이고 POST가 없다', async () => {
    const user = userEvent.setup();
    await newForm();
    await user.click(save());
    const msg = await screen.findByText('제목을 입력해 주세요.');
    expect(field('제목')).toHaveAttribute('aria-invalid', 'true');
    expect(field('제목').getAttribute('aria-describedby')).toContain(msg.id);
    expect(field('제목')).toHaveFocus();
    expect(callsTo(fetchMock, 'POST /schedules')).toHaveLength(0);
  });

  it('SC-05 E1 공백 제목도 동일하다', async () => {
    const user = userEvent.setup();
    await newForm();
    await user.type(field('제목'), '   ');
    await user.click(save());
    expect(await screen.findByText('제목을 입력해 주세요.')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /schedules')).toHaveLength(0);
  });

  it('SC-05 E1 101자는 문구와 101/100 카운터를 보이고 값이 남는다', async () => {
    const user = userEvent.setup();
    await newForm();
    const long = '가'.repeat(101);
    fireEvent.change(field('제목'), { target: { value: long } });
    expect(screen.getByText('101/100')).toBeInTheDocument();
    await user.click(save());
    expect(await screen.findByText('제목은 100자 이내여야 합니다.')).toBeInTheDocument();
    expect(field('제목')).toHaveValue(long);
    expect(callsTo(fetchMock, 'POST /schedules')).toHaveLength(0);
  });

  it('WF-06 날짜를 비우면 날짜를 입력해 주세요이고 POST가 없다', async () => {
    const user = userEvent.setup();
    await newForm();
    await user.type(field('제목'), '회의');
    fireEvent.change(field('시작 일자'), { target: { value: '' } });
    await user.click(save());
    expect(await screen.findByText('날짜를 입력해 주세요.')).toBeInTheDocument();
    expect(field('시작 일자')).toHaveAttribute('aria-invalid', 'true');
    expect(callsTo(fetchMock, 'POST /schedules')).toHaveLength(0);
  });

  it('PA-03 메모 2001자는 문구가 보이고 POST가 없다', async () => {
    const user = userEvent.setup();
    await newForm();
    await user.type(field('제목'), '회의');
    fireEvent.change(field('메모'), { target: { value: 'a'.repeat(2001) } });
    await user.click(save());
    expect(await screen.findByText('메모는 2,000자 이내여야 합니다.')).toBeInTheDocument();
    expect(field('메모')).toHaveAttribute('aria-invalid', 'true');
    expect(callsTo(fetchMock, 'POST /schedules')).toHaveLength(0);
  });

  it('WF-06 종료일을 고르고 날짜를 비우면 반복 종료일을 입력해 주세요이다', async () => {
    const user = userEvent.setup();
    await newForm();
    await user.type(field('제목'), '회의');
    await user.selectOptions(field('반복'), '매월');
    await user.click(screen.getByRole('radio', { name: '종료일' }));
    await user.click(save());
    expect(await screen.findByText('반복 종료일을 입력해 주세요.')).toBeInTheDocument();
    expect(field('반복 종료일')).toHaveAttribute('aria-invalid', 'true');
    expect(callsTo(fetchMock, 'POST /schedules')).toHaveLength(0);
  });
});

describe('일정 폼 서버 오류', () => {
  const submitWith = async (handler: RouteHandler) => {
    const user = userEvent.setup();
    await newForm('?date=2026-12-14', { 'POST /schedules': handler });
    await user.type(field('제목'), '회의');
    await user.click(save());
    return user;
  };

  it('SC-05 E2 BR-07b END_BEFORE_START는 종료 일자 인라인이고 값 유지·이동 없음', async () => {
    await submitWith(() => bad('종료는 시작보다 빠를 수 없습니다.'));
    expect(await screen.findByText('종료는 시작보다 빠를 수 없습니다.')).toBeInTheDocument();
    expect(field('종료 일자')).toHaveAttribute('aria-invalid', 'true');
    expect(field('제목')).toHaveValue('회의');
    expect(screen.getByRole('heading', { name: '일정 등록' })).toBeInTheDocument();
  });

  it('BR-07a TIME_PAIR_REQUIRED는 종료 일자 인라인이다', async () => {
    await submitWith(() => bad('시작·종료 시간을 함께 입력해 주세요.'));
    expect(await screen.findByText('시작·종료 시간을 함께 입력해 주세요.')).toBeInTheDocument();
    expect(field('종료 일자')).toHaveAttribute('aria-invalid', 'true');
  });

  it('SC-06 E1 UNTIL_BEFORE_START는 반복 종료일 인라인이다', async () => {
    const user = userEvent.setup();
    await newForm('?date=2026-12-14', {
      'POST /schedules': () => bad('반복 종료일은 시작일보다 빠를 수 없습니다.'),
    });
    await user.type(field('제목'), '회의');
    await user.selectOptions(field('반복'), '매월');
    await user.click(screen.getByRole('radio', { name: '종료일' }));
    fireEvent.change(field('반복 종료일'), { target: { value: '2026-01-01' } });
    await user.click(save());
    expect(
      await screen.findByText('반복 종료일은 시작일보다 빠를 수 없습니다.'),
    ).toBeInTheDocument();
    expect(field('반복 종료일')).toHaveAttribute('aria-invalid', 'true');
    expect(field('반복 종료일')).toHaveValue('2026-01-01');
  });

  it('S-08 대응표에 없는 메시지는 상단 배너로 보인다', async () => {
    await submitWith(() => bad('알 수 없는 검증 오류'));
    expect(await screen.findByRole('alert')).toHaveTextContent('알 수 없는 검증 오류');
    expect(field('제목')).not.toHaveAttribute('aria-invalid');
  });

  it('BR-06 404 CATEGORY_NOT_FOUND는 카테고리 인라인이다', async () => {
    await submitWith(() =>
      errorResponse(404, 'CATEGORY_NOT_FOUND', '카테고리를 찾을 수 없습니다.'),
    );
    expect(await screen.findByText('카테고리를 찾을 수 없습니다.')).toBeInTheDocument();
    expect(field('카테고리')).toHaveAttribute('aria-invalid', 'true');
  });

  it('WF-13 네트워크 오류는 배너로 보이고 값이 남는다', async () => {
    await submitWith(() => {
      throw new TypeError('Failed to fetch');
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('서버에 연결할 수 없습니다.');
    expect(field('제목')).toHaveValue('회의');
  });

  it('WF-13 본문이 깨진 500 응답도 배너로 보인다', async () => {
    await submitWith(() => new Response('<html>', { status: 500 }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('일정 폼 이탈', () => {
  it('WF-06 변경 없이 취소하면 대화상자 없이 from으로 간다', async () => {
    const user = userEvent.setup();
    await newForm();
    await user.click(screen.getByRole('button', { name: '취소' }));
    await listShown();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('WF-13 변경 후 취소하면 대화상자이고 취소는 머물고 나가기는 from으로 간다', async () => {
    const user = userEvent.setup();
    await newForm();
    await user.type(field('제목'), '작성 중');
    await user.click(screen.getByRole('button', { name: '취소' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('저장하지 않고 나갈까요?')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(field('제목')).toHaveValue('작성 중');
    await user.click(screen.getByRole('button', { name: '취소' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '나가기' }));
    await listShown();
  });

  it('WF-13 변경 후 닫기도 동일하게 확인한다', async () => {
    const user = userEvent.setup();
    await newForm();
    await user.type(field('제목'), '작성 중');
    await user.click(screen.getByRole('button', { name: '닫기' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '나가기' }));
    await listShown();
  });

  it('WF-06 from이 없으면 /calendar로 간다', async () => {
    const user = userEvent.setup();
    setup('/schedules/new');
    await screen.findByRole('heading', { name: '일정 등록' });
    await user.click(screen.getByRole('button', { name: '닫기' }));
    expect(await screen.findByTestId('calendar-stub')).toBeInTheDocument();
  });

  it('WF-06 변경이 있을 때만 beforeunload를 막는다', async () => {
    const user = userEvent.setup();
    await newForm();
    const clean = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);
    await user.type(field('제목'), '작성 중');
    const dirty = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });
});

describe('일정 수정 폼', () => {
  const recurring = () => schedule({ recurrence: { frequency: 'WEEKLY', until: null } });

  it('FR-12 기존 값이 채워지고 일정 수정 제목과 삭제 버튼이 보인다', async () => {
    await editForm(schedule());
    expect(field('제목')).toHaveValue('기존 회의');
    expect(field('시작 시간')).toHaveValue('07:00');
    expect(field('종료 시간')).toHaveValue('08:00');
    expect(field('메모')).toHaveValue('기존 메모');
    expect(field('카테고리')).toHaveValue('c1');
    expect(screen.getByRole('button', { name: '삭제' })).toBeInTheDocument();
  });

  it('SC-07 E1 BR-14a 반복 일정이면 안내가 있고 이 회차만 선택지는 없다', async () => {
    await editForm(recurring());
    expect(screen.getByText('반복 일정은 모든 회차에 적용됩니다.')).toBeInTheDocument();
    expect(screen.queryByText(/이 회차만/)).not.toBeInTheDocument();
    expect(field('반복')).toHaveValue('WEEKLY');
  });

  it('BR-14a 비반복 일정은 안내가 없다', async () => {
    await editForm(schedule());
    expect(screen.queryByText('반복 일정은 모든 회차에 적용됩니다.')).not.toBeInTheDocument();
  });

  it('FR-11 종료일이 있는 반복 일정은 종료일 라디오와 날짜가 채워진다', async () => {
    await editForm(schedule({ recurrence: { frequency: 'MONTHLY', until: '2027-06-30' } }));
    expect(screen.getByRole('radio', { name: '종료일' })).toBeChecked();
    expect(field('반복 종료일')).toHaveValue('2027-06-30');
  });

  it('SC-07 1 시간을 07:30~08:30으로 바꾸면 PATCH 후 from으로 간다', async () => {
    const user = userEvent.setup();
    await editForm(schedule(), { 'PATCH /schedules/s1': () => jsonResponse(schedule()) });
    setTime('시작 시간', '07:30');
    setTime('종료 시간', '08:30');
    await user.click(save());
    expect(await screen.findByText('일정을 저장했습니다')).toBeInTheDocument();
    expect(bodyOf(callsTo(fetchMock, 'PATCH /schedules/s1')[0])).toMatchObject({
      startTime: '07:30',
      endTime: '08:30',
      isAllDay: false,
    });
    await listShown();
  });

  it('WF-06 로딩 중에는 스켈레톤이 보인다', async () => {
    const d = deferred<Response>();
    setup(fromList('/schedules/s1/edit'), { 'GET /schedules/s1': () => d.promise });
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).not.toBeNull());
    d.resolve(jsonResponse(schedule()));
    await screen.findByRole('heading', { name: '일정 수정' });
  });

  it('WF-13 404는 볼 수 없는 일정입니다이고 폼이 없다', async () => {
    setup(fromList('/schedules/s1/edit'), {
      'GET /schedules/s1': () => errorResponse(404, 'SCHEDULE_NOT_FOUND', '없음'),
    });
    expect(await screen.findByText('볼 수 없는 일정입니다')).toBeInTheDocument();
    expect(screen.queryByLabelText('제목')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: '캘린더로 이동' })).toBeInTheDocument();
  });

  it('BR-20a isMine=false 수정 URL도 볼 수 없는 일정입니다이다', async () => {
    setup(fromList('/schedules/s1/edit'), {
      'GET /schedules/s1': () => jsonResponse(schedule({ isMine: false })),
    });
    expect(await screen.findByText('볼 수 없는 일정입니다')).toBeInTheDocument();
    expect(screen.queryByLabelText('제목')).not.toBeInTheDocument();
  });

  it('BR-14a 수정 폼에서 반복 일정을 삭제하면 문구 → DELETE → 토스트 → from', async () => {
    const user = userEvent.setup();
    await editForm(recurring(), {
      'DELETE /schedules/s1': () => new Response(null, { status: 204 }),
    });
    await user.click(screen.getByRole('button', { name: '삭제' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('일정을 삭제할까요?')).toBeInTheDocument();
    expect(within(dialog).getByText('반복 일정의 모든 회차가 삭제됩니다.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '삭제' }));
    expect(await screen.findByText('일정을 삭제했습니다')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'DELETE /schedules/s1')).toHaveLength(1);
    await listShown();
  });

  it('WF-13 500은 불러오지 못했습니다이다', async () => {
    setup(fromList('/schedules/s1/edit'), {
      'GET /schedules/s1': () => errorResponse(500, 'INTERNAL', '오류'),
    });
    expect(await screen.findByText(/불러오지 못했습니다/)).toBeInTheDocument();
  });
});
