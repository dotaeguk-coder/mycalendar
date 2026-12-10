import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { resetApiClient } from '../api/client';
import type { Category } from '../api/types';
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
let cats: Category[];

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
const defaultCat = (count = 0) => cat('c0', '기본', { isDefault: true, scheduleCount: count });

const list = () => jsonResponse({ categories: cats });

function setup(extra: Record<string, RouteHandler> = {}, initial?: Category[]) {
  cats = initial ?? [defaultCat()];
  routeFetch(fetchMock, {
    'POST /auth/refresh': () => jsonResponse(authResponse()),
    'GET /categories': list,
    ...extra,
  });
  return renderWithProviders(<App />, { route: '/categories' });
}

const rows = async () => within(await screen.findByRole('list', { name: '내 카테고리' }));
const bodyOf = (init: RequestInit | undefined) => JSON.parse(String(init?.body));
const addInput = () => screen.getByLabelText('새 카테고리');

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
});

describe('FR-02 CategoryPage 목록', () => {
  it('SC-01 R1 새 가입자는 기본 1행만 보인다', async () => {
    setup();
    const r = await rows();
    expect(r.getAllByRole('listitem')).toHaveLength(1);
    expect(r.getByText('기본')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: '카테고리' })).toBeInTheDocument();
  });

  it('SC-01 R2 기본 행에는 이름 변경·삭제·메뉴 버튼이 없고 변경 불가가 보인다', async () => {
    setup();
    const r = await rows();
    expect(r.getByText('변경 불가')).toBeInTheDocument();
    expect(r.queryByRole('button')).not.toBeInTheDocument();
  });

  it('WF-08 행에 첫 글자 아이콘·이름·일정 N건이 보인다', async () => {
    setup({}, [defaultCat(), cat('c1', '업무', { scheduleCount: 3 })]);
    const r = await rows();
    const row = r.getByText('업무').closest('li') as HTMLElement;
    expect(within(row).getByText('업', { selector: '[aria-hidden="true"]' })).toBeInTheDocument();
    expect(within(row).getByText('일정 3건')).toBeInTheDocument();
  });

  it('FR-02 공유받은 카테고리(isMine=false)는 목록에 없다', async () => {
    setup({}, [
      defaultCat(),
      cat('c9', '가족', { isMine: false, scheduleCount: null, isShared: null }),
    ]);
    const r = await rows();
    expect(r.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByText('가족')).not.toBeInTheDocument();
  });

  it('WF-08 로딩 중에는 스켈레톤(aria-busy)이 보인다', async () => {
    const d = deferred<Response>();
    setup({ 'GET /categories': () => d.promise });
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).not.toBeNull());
    d.resolve(list());
    await rows();
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it('WF-13 목록 조회 실패 시 불러오지 못했습니다와 다시 시도로 재조회한다', async () => {
    const user = userEvent.setup();
    let n = 0;
    setup({
      'GET /categories': () => (n++ === 0 ? errorResponse(500, 'INTERNAL', '오류') : list()),
    });
    expect(await screen.findByText(/불러오지 못했습니다/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '다시 시도' }));
    await rows();
    expect(callsTo(fetchMock, 'GET /categories')).toHaveLength(2);
  });
});

describe('SC-04 CategoryPage 추가', () => {
  it('WF-08 추가 카운터가 0/20에서 입력 길이로 바뀐다', async () => {
    const user = userEvent.setup();
    setup();
    await rows();
    expect(screen.getByText('0/20')).toBeInTheDocument();
    await user.type(addInput(), '운동');
    expect(screen.getByText('2/20')).toBeInTheDocument();
  });

  it('SC-04 R1 운동 추가 시 POST {name}, 토스트, 재조회, 입력 비움', async () => {
    const user = userEvent.setup();
    setup({
      'POST /categories': () => {
        cats = [...cats, cat('c1', '운동')];
        return jsonResponse(cats[1], 201);
      },
    });
    await rows();
    await user.type(addInput(), ' 운동 ');
    await user.click(screen.getByRole('button', { name: '추가' }));
    expect(await screen.findByText('카테고리를 추가했습니다')).toBeInTheDocument();
    expect(bodyOf(callsTo(fetchMock, 'POST /categories')[0])).toEqual({ name: '운동' });
    expect((await rows()).getByText('운동')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'GET /categories')).toHaveLength(2);
    expect(addInput()).toHaveValue('');
  });

  it('SC-04 E1 공백만 입력하면 인라인 오류(aria-invalid, 설명 연결)이고 POST가 없다', async () => {
    const user = userEvent.setup();
    setup();
    await rows();
    await user.type(addInput(), '   ');
    await user.click(screen.getByRole('button', { name: '추가' }));
    const msg = await screen.findByText('카테고리 이름을 입력해 주세요.');
    expect(addInput()).toHaveAttribute('aria-invalid', 'true');
    const ids = (addInput().getAttribute('aria-describedby') ?? '').split(' ');
    expect(ids).toContain(msg.id);
    expect(callsTo(fetchMock, 'POST /categories')).toHaveLength(0);
  });

  it('SC-04 E1 21자는 20자 이내 문구를 보이고 입력값이 남는다', async () => {
    const user = userEvent.setup();
    setup();
    await rows();
    const long = '가'.repeat(21);
    await user.type(addInput(), long);
    await user.click(screen.getByRole('button', { name: '추가' }));
    expect(await screen.findByText('카테고리 이름은 20자 이내여야 합니다.')).toBeInTheDocument();
    expect(addInput()).toHaveValue(long);
    expect(callsTo(fetchMock, 'POST /categories')).toHaveLength(0);
  });

  it('SC-04 E2 업무 409는 인라인으로 보이고 목록을 다시 부르지 않는다', async () => {
    const user = userEvent.setup();
    setup({
      'POST /categories': () => errorResponse(409, 'CATEGORY_NAME_TAKEN', '이미 있는 이름입니다.'),
    });
    await rows();
    await user.type(addInput(), '업무');
    await user.click(screen.getByRole('button', { name: '추가' }));
    expect(await screen.findByText('이미 있는 이름입니다.')).toBeInTheDocument();
    expect(addInput()).toHaveValue('업무');
    expect(callsTo(fetchMock, 'GET /categories')).toHaveLength(1);
  });

  it('WF-13 추가 중 네트워크 오류는 서버에 연결할 수 없습니다. 인라인이고 입력값이 남는다', async () => {
    const user = userEvent.setup();
    setup({
      'POST /categories': () => {
        throw new TypeError('Failed to fetch');
      },
    });
    await rows();
    await user.type(addInput(), '운동');
    await user.click(screen.getByRole('button', { name: '추가' }));
    expect(await screen.findByText('서버에 연결할 수 없습니다.')).toBeInTheDocument();
    expect(addInput()).toHaveValue('운동');
  });
});

describe('SC-04 CategoryPage 이름 변경', () => {
  const two = () => [defaultCat(), cat('c1', '운동')];
  const startRename = async (user: ReturnType<typeof userEvent.setup>) => {
    await rows();
    await user.click(screen.getByRole('button', { name: '운동 이름 변경' }));
    return screen.getByLabelText('새 이름');
  };

  it('SC-04 R1 운동을 헬스로 바꾸면 PATCH 후 목록에 헬스만 있다', async () => {
    const user = userEvent.setup();
    setup(
      {
        'PATCH /categories/c1': () => {
          cats = [cats[0], cat('c1', '헬스')];
          return jsonResponse(cats[1]);
        },
      },
      two(),
    );
    const input = await startRename(user);
    expect(input).toHaveValue('운동');
    await user.clear(input);
    await user.type(input, '헬스');
    await user.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByText('이름을 변경했습니다')).toBeInTheDocument();
    expect(bodyOf(callsTo(fetchMock, 'PATCH /categories/c1')[0])).toEqual({ name: '헬스' });
    const r = await rows();
    await waitFor(() => expect(r.getByText('헬스')).toBeInTheDocument());
    expect(r.queryByText('운동')).not.toBeInTheDocument();
  });

  it('SC-04 E1 빈 이름은 인라인 오류이고 PATCH가 없다', async () => {
    const user = userEvent.setup();
    setup({}, two());
    const input = await startRename(user);
    await user.clear(input);
    await user.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByText('카테고리 이름을 입력해 주세요.')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'PATCH /categories/c1')).toHaveLength(0);
  });

  it('SC-04 E2 409는 편집 상태와 입력값을 유지한다', async () => {
    const user = userEvent.setup();
    setup(
      {
        'PATCH /categories/c1': () =>
          errorResponse(409, 'CATEGORY_NAME_TAKEN', '이미 있는 이름입니다.'),
      },
      two(),
    );
    const input = await startRename(user);
    await user.clear(input);
    await user.type(input, '기본2');
    await user.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByText('이미 있는 이름입니다.')).toBeInTheDocument();
    expect(screen.getByLabelText('새 이름')).toHaveValue('기본2');
  });

  it('WF-08 이름 변경 취소는 원래 행으로 돌아가고 PATCH가 없다', async () => {
    const user = userEvent.setup();
    setup({}, two());
    await startRename(user);
    await user.click(screen.getByRole('button', { name: '취소' }));
    expect(screen.queryByLabelText('새 이름')).not.toBeInTheDocument();
    expect((await rows()).getByText('운동')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'PATCH /categories/c1')).toHaveLength(0);
  });
});

describe('SC-04 CategoryPage 삭제', () => {
  const withShared = (isShared: boolean) => [
    defaultCat(1),
    cat('c1', '운동', { scheduleCount: 1, isShared }),
  ];
  const openDelete = async (user: ReturnType<typeof userEvent.setup>) => {
    await rows();
    await user.click(screen.getByRole('button', { name: '운동 삭제' }));
    return screen.getByRole('dialog');
  };

  it('SC-04 R2 삭제 대화상자에 기본으로 이동 안내가 있고 isShared=false면 공유 경고가 없다', async () => {
    const user = userEvent.setup();
    setup({}, withShared(false));
    const dialog = await openDelete(user);
    expect(within(dialog).getByText('카테고리를 삭제할까요?')).toBeInTheDocument();
    expect(within(dialog).getByText(/소속 일정은 '기본'으로 이동합니다\./)).toBeInTheDocument();
    expect(within(dialog).queryByText(/공유 카테고리에서 제외/)).not.toBeInTheDocument();
  });

  it('SC-04 A1 BR-35 isShared=true면 공유 종료 경고가 보인다', async () => {
    const user = userEvent.setup();
    setup({}, withShared(true));
    const dialog = await openDelete(user);
    expect(
      within(dialog).getByText(/공유 카테고리에서 제외됩니다\. 마지막 공유 카테고리이면/),
    ).toBeInTheDocument();
  });

  it('SC-04 R2 삭제 확인 시 DELETE, 토스트, 재조회로 기본 건수가 늘어난다', async () => {
    const user = userEvent.setup();
    setup(
      {
        'DELETE /categories/c1': () => {
          cats = [defaultCat(2)];
          return new Response(null, { status: 204 });
        },
      },
      withShared(false),
    );
    const dialog = await openDelete(user);
    await user.click(within(dialog).getByRole('button', { name: '삭제' }));
    expect(await screen.findByText('카테고리를 삭제했습니다')).toBeInTheDocument();
    expect(await screen.findByText('일정 2건')).toBeInTheDocument();
    expect(screen.queryByText('운동')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('WF-13 삭제 대화상자 취소는 DELETE를 보내지 않는다', async () => {
    const user = userEvent.setup();
    setup({}, withShared(false));
    const dialog = await openDelete(user);
    await user.click(within(dialog).getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(callsTo(fetchMock, 'DELETE /categories/c1')).toHaveLength(0);
  });

  it('WF-13 삭제 404는 role=alert로 알리고 재조회한다', async () => {
    const user = userEvent.setup();
    setup(
      {
        'DELETE /categories/c1': () =>
          errorResponse(404, 'CATEGORY_NOT_FOUND', '카테고리를 찾을 수 없습니다.'),
      },
      withShared(false),
    );
    const dialog = await openDelete(user);
    await user.click(within(dialog).getByRole('button', { name: '삭제' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('카테고리를 찾을 수 없습니다.');
    await waitFor(() => expect(callsTo(fetchMock, 'GET /categories')).toHaveLength(2));
  });
});

describe('WF-08 CategoryPage 메뉴', () => {
  it('WF-08 ⋯ 메뉴 버튼의 aria-expanded가 토글된다', async () => {
    const user = userEvent.setup();
    setup({}, [defaultCat(), cat('c1', '운동')]);
    await rows();
    const menu = screen.getByRole('button', { name: '운동 메뉴' });
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    await user.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');
    expect(menu).toHaveAttribute('aria-controls');
    await user.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'false');
  });
});
