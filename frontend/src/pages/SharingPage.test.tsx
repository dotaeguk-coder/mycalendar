import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { resetApiClient } from '../api/client';
import type { Category, ShareRequest, ShareRequestStatus, ShareRole } from '../api/types';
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
const cat = (id: string, name: string, isMine = true): Category => ({
  id,
  name,
  isDefault: id === 'c0',
  isMine,
  owner: isMine ? me : { id: 'u5', displayName: '비' },
  scheduleCount: isMine ? 0 : null,
  isShared: isMine ? false : null,
});
const CATEGORIES = [
  cat('c0', '기본'),
  cat('c1', '업무'),
  cat('c2', '가족'),
  cat('c9', '여행', false),
];

const req = (
  id: string,
  role: ShareRole,
  status: ShareRequestStatus,
  counterpart: ShareRequest['counterpart'],
  extra: Partial<ShareRequest> = {},
): ShareRequest => ({
  id,
  role,
  status,
  message: `${id} 메시지`,
  counterpart,
  sharedCategories: [],
  requestedAt: '2026-12-01T00:00:00.000Z',
  decidedAt: null,
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...extra,
});

const userB = { id: 'u2', loginId: 'userb', displayName: '비' };
const userC = { id: 'u3', loginId: 'userc', displayName: '씨' };
const userD = { id: 'u4', loginId: 'userd', displayName: null };
const userE = { id: 'u7', loginId: 'usere', displayName: '이' };

const SENT = req('r-sent', 'SUBSCRIBER', 'REQUESTED', userB);
const RECEIVED = req('r-recv', 'SHARER', 'REQUESTED', userC);
const RECEIVED2 = req('r-recv2', 'SHARER', 'REQUESTED', userD);
const SHARING = req('r-share', 'SHARER', 'APPROVED', userD, {
  sharedCategories: [{ id: 'c1', name: '업무' }],
});
const SUBSCRIBED = req('r-sub', 'SUBSCRIBER', 'APPROVED', userE, {
  sharedCategories: [{ id: 'c9', name: '여행' }],
});

interface World {
  list: ShareRequest[];
}

function setup(
  list: ShareRequest[],
  extra: Record<string, RouteHandler> = {},
  getList?: RouteHandler,
) {
  const world: World = { list };
  routeFetch(fetchMock, {
    'POST /auth/refresh': () => jsonResponse(authResponse()),
    'GET /share-requests': getList ?? (() => jsonResponse({ shareRequests: world.list })),
    'GET /categories': () => jsonResponse({ categories: CATEGORIES }),
    ...extra,
  });
  renderWithProviders(<App />, { route: '/sharing' });
  return world;
}

const setStatus = (w: World, id: string, status: ShareRequestStatus, extra = {}) => {
  w.list = w.list.map((r) => (r.id === id ? { ...r, status, ...extra } : r));
};
const gets = () => callsTo(fetchMock, 'GET /share-requests').length;
const body = (init: RequestInit | undefined) => JSON.parse(String(init?.body));
const ready = () => screen.findByRole('region', { name: /^보낸 요청/ });
const region = (name: string) => screen.getByRole('region', { name });
const btn = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
});

describe('WF-09 구역 표시', () => {
  it('WF-09 4구역 제목과 건수를 보인다', async () => {
    setup([SENT, RECEIVED, SHARING, SUBSCRIBED]);
    await ready();
    expect(screen.getByRole('heading', { level: 1, name: '공유' })).toBeInTheDocument();
    for (const name of ['보낸 요청 (1)', '받은 요청 (1)', '공유 중 (1)', '구독 중 (1)']) {
      expect(region(name)).toBeInTheDocument();
      expect(btn(name)).toBeInTheDocument();
    }
    expect(within(region('보낸 요청 (1)')).getByText('비(userb)')).toBeInTheDocument();
    expect(within(region('보낸 요청 (1)')).getByText('요청됨')).toHaveAttribute(
      'data-status',
      'REQUESTED',
    );
    expect(within(region('받은 요청 (1)')).getByText('씨(userc)')).toBeInTheDocument();
    expect(within(region('받은 요청 (1)')).getByText('r-recv 메시지')).toBeInTheDocument();
    expect(within(region('공유 중 (1)')).getByText('userd')).toBeInTheDocument();
    expect(within(region('공유 중 (1)')).getByText('업무')).toBeInTheDocument();
  });

  it('WF-09 구역별 빈 문구를 보인다', async () => {
    setup([]);
    await ready();
    expect(screen.getByText('보낸 요청이 없습니다')).toBeInTheDocument();
    expect(screen.getByText('받은 요청이 없습니다')).toBeInTheDocument();
    expect(screen.getByText('공유 중인 상대가 없습니다')).toBeInTheDocument();
    expect(
      screen.getByText('구독 중인 상대가 없습니다. 위에서 공유를 요청해 보세요'),
    ).toBeInTheDocument();
  });

  it('WF-09 승인된 구독 요청은 보낸 요청이 아니라 구독 중에 있다', async () => {
    setup([SUBSCRIBED]);
    await ready();
    expect(region('보낸 요청 (0)')).toBeInTheDocument();
    expect(within(region('구독 중 (1)')).getByText('이(usere)')).toBeInTheDocument();
  });

  it('SC-22 R3 받은 요청이 있으면 받은 요청이 펼쳐지고 공유 중·구독 중은 접힌다', async () => {
    setup([RECEIVED, SHARING, SUBSCRIBED]);
    await ready();
    expect(btn('보낸 요청 (0)')).toHaveAttribute('aria-expanded', 'true');
    expect(btn('받은 요청 (1)')).toHaveAttribute('aria-expanded', 'true');
    expect(btn('공유 중 (1)')).toHaveAttribute('aria-expanded', 'false');
    expect(btn('구독 중 (1)')).toHaveAttribute('aria-expanded', 'false');
  });

  it('SC-22 R3 받은 요청이 없으면 받은 요청도 접혀 있고 눌러서 펼친다', async () => {
    const user = userEvent.setup();
    setup([SHARING]);
    await ready();
    expect(btn('받은 요청 (0)')).toHaveAttribute('aria-expanded', 'false');
    await user.click(btn('받은 요청 (0)'));
    expect(btn('받은 요청 (0)')).toHaveAttribute('aria-expanded', 'true');
  });

  it('BR-28 구독 중 공유자 점 색은 구독 중 상대 id 정렬 슬롯이다', async () => {
    // u7이 서버 순서로 먼저: id 정렬은 u2 < u7 → u7=2번, u2=1번
    setup([SUBSCRIBED, req('r-sub2', 'SUBSCRIBER', 'APPROVED', userB)]);
    await ready();
    const dots = within(region('구독 중 (2)')).getAllByTestId('sharer-dot');
    expect(dots[0].getAttribute('style')).toContain('var(--sharer-2)');
    expect(dots[1].getAttribute('style')).toContain('var(--sharer-1)');
  });
});

describe('SC-15 공유 요청 보내기', () => {
  it('SC-15 R1 요청 성공 시 토스트·폼 닫힘·재조회로 요청됨이 보인다', async () => {
    const user = userEvent.setup();
    const w = setup([], {
      'POST /share-requests': (init) => {
        const input = body(init);
        w.list = [req('r-new', 'SUBSCRIBER', 'REQUESTED', userB, { message: input.message })];
        return jsonResponse(w.list[0], 201);
      },
    });
    await ready();
    await user.click(btn('공유 요청 보내기'));
    expect(screen.queryByRole('button', { name: '공유 요청 보내기' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: '공유 요청 보내기' })).toBeVisible();
    await user.type(screen.getByLabelText('상대 아이디'), ' userb ');
    await user.type(screen.getByLabelText('요청 메시지'), '같이 봐요');
    const before = gets();
    await user.click(btn('요청 보내기'));
    expect(await screen.findByText('공유 요청을 보냈습니다')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /share-requests').map((i) => body(i))).toEqual([
      { loginId: 'userb', message: '같이 봐요' },
    ]);
    await waitFor(() => expect(region('보낸 요청 (1)')).toHaveTextContent('요청됨'));
    expect(gets()).toBeGreaterThan(before);
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
    expect(btn('공유 요청 보내기')).toBeInTheDocument();
  });

  it('WF-10 요청 폼의 취소는 폼을 닫고 버튼을 되돌린다', async () => {
    const user = userEvent.setup();
    setup([]);
    await ready();
    await user.click(btn('공유 요청 보내기'));
    await user.click(btn('취소'));
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
    expect(btn('공유 요청 보내기')).toBeInTheDocument();
  });
});

describe('SC-16 요청 승인·거절', () => {
  it('SC-16 R1 승인·거절하면 받은 요청 배지가 줄고 사라진다', async () => {
    const user = userEvent.setup();
    const w = setup([RECEIVED, RECEIVED2], {
      'POST /share-requests/r-recv/approve': () => {
        setStatus(w, 'r-recv', 'APPROVED', { sharedCategories: [{ id: 'c1', name: '업무' }] });
        return jsonResponse(w.list[0]);
      },
      'POST /share-requests/r-recv2/reject': () => {
        setStatus(w, 'r-recv2', 'REJECTED');
        return jsonResponse(w.list[1]);
      },
    });
    expect(await screen.findByLabelText('받은 요청 2건')).toBeInTheDocument();

    await user.click(btn('씨(userc) 요청 승인'));
    await user.click(await screen.findByRole('checkbox', { name: '업무' }));
    await user.click(btn('승인'));
    expect(await screen.findByLabelText('받은 요청 1건')).toBeInTheDocument();

    await user.click(btn('userd 요청 거절'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '거절' }));
    await waitFor(() => expect(screen.queryByLabelText(/받은 요청 \d건/)).not.toBeInTheDocument());
  });

  it('SC-16 E1 BR-18b 카테고리를 고르지 않고 승인하면 오류이고 approve를 보내지 않는다', async () => {
    const user = userEvent.setup();
    setup([RECEIVED]);
    await ready();
    await user.click(btn('씨(userc) 요청 승인'));
    await screen.findByRole('checkbox', { name: '업무' });
    await user.click(btn('승인'));
    expect(screen.getByText('카테고리를 1개 이상 선택해 주세요.')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: '업무' })).toHaveAttribute('aria-invalid', 'true');
    expect(callsTo(fetchMock, 'POST /share-requests/r-recv/approve')).toHaveLength(0);
  });

  it('WF-11 승인 패널은 내 카테고리만(기본 포함) 보이고 BR-23 안내가 있다', async () => {
    const user = userEvent.setup();
    setup([RECEIVED, RECEIVED2]);
    await ready();
    const opener = btn('씨(userc) 요청 승인');
    expect(opener).toHaveAttribute('aria-expanded', 'false');
    await user.click(opener);
    expect(opener).toHaveAttribute('aria-expanded', 'true');
    const panel = await screen.findByRole('group', { name: '공유할 카테고리 선택' });
    const names = within(panel)
      .getAllByRole('checkbox')
      .map((c) => (c as HTMLInputElement).labels?.[0]?.textContent);
    expect(names).toEqual(['기본', '업무', '가족']);
    expect(
      screen.getByText('승인 이후 새로 만든 카테고리는 자동으로 공유되지 않습니다'),
    ).toBeInTheDocument();
    // 한 번에 하나만 펼친다
    await user.click(btn('userd 요청 승인'));
    expect(screen.getAllByRole('group', { name: '공유할 카테고리 선택' })).toHaveLength(1);
    expect(opener).toHaveAttribute('aria-expanded', 'false');
  });

  it('SC-16 R2 가족만 승인하면 sharedCategoryIds [가족 id], 토스트, 공유 중에 가족 칩이 보인다', async () => {
    const user = userEvent.setup();
    const w = setup([RECEIVED], {
      'POST /share-requests/r-recv/approve': () => {
        setStatus(w, 'r-recv', 'APPROVED', { sharedCategories: [{ id: 'c2', name: '가족' }] });
        return jsonResponse(w.list[0]);
      },
    });
    await ready();
    await user.click(btn('씨(userc) 요청 승인'));
    await user.click(await screen.findByRole('checkbox', { name: '가족' }));
    await user.click(btn('승인'));
    expect(await screen.findByText('요청을 승인했습니다')).toBeInTheDocument();
    expect(body(callsTo(fetchMock, 'POST /share-requests/r-recv/approve')[0])).toEqual({
      sharedCategoryIds: ['c2'],
    });
    const chips = await within(
      await screen.findByRole('region', { name: '공유 중 (1)' }),
    ).findByRole('list', { name: '공유 카테고리' });
    expect(within(chips).getByText('가족')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: '공유할 카테고리 선택' })).not.toBeInTheDocument();
  });

  it('WF-09 승인 409는 알림을 띄우고 패널을 닫고 재조회한다', async () => {
    const user = userEvent.setup();
    const w = setup([RECEIVED], {
      'POST /share-requests/r-recv/approve': () => {
        w.list = [];
        return errorResponse(409, 'SHARE_REQUEST_INVALID_STATE', '이미 처리된 요청입니다.');
      },
    });
    await ready();
    await user.click(btn('씨(userc) 요청 승인'));
    await user.click(await screen.findByRole('checkbox', { name: '업무' }));
    const before = gets();
    await user.click(btn('승인'));
    expect(await screen.findByRole('alert')).toHaveTextContent('이미 처리된 요청입니다.');
    expect(screen.queryByRole('group', { name: '공유할 카테고리 선택' })).not.toBeInTheDocument();
    await waitFor(() => expect(region('받은 요청 (0)')).toBeInTheDocument());
    expect(gets()).toBeGreaterThan(before);
  });

  it('WF-11 승인 중 서버 오류(500)는 패널 인라인 오류이고 선택을 유지한다', async () => {
    const user = userEvent.setup();
    setup([RECEIVED], {
      'POST /share-requests/r-recv/approve': () =>
        errorResponse(500, 'INTERNAL', '승인하지 못했습니다.'),
    });
    await ready();
    await user.click(btn('씨(userc) 요청 승인'));
    await user.click(await screen.findByRole('checkbox', { name: '업무' }));
    await user.click(btn('승인'));
    expect(await screen.findByText('승인하지 못했습니다.')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: '업무' })).toBeChecked();
  });

  it('SC-16 R3 거절 확인하면 reject를 보내고 토스트를 띄운다', async () => {
    const user = userEvent.setup();
    const w = setup([RECEIVED], {
      'POST /share-requests/r-recv/reject': () => {
        setStatus(w, 'r-recv', 'REJECTED');
        return jsonResponse(w.list[0]);
      },
    });
    await ready();
    await user.click(btn('씨(userc) 요청 거절'));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('요청을 거절할까요?')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '거절' }));
    expect(await screen.findByText('요청을 거절했습니다')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /share-requests/r-recv/reject')).toHaveLength(1);
    await waitFor(() => expect(region('받은 요청 (0)')).toBeInTheDocument());
  });

  it('WF-13 거절 대화상자를 취소하면 reject를 보내지 않는다', async () => {
    const user = userEvent.setup();
    setup([RECEIVED]);
    await ready();
    await user.click(btn('씨(userc) 요청 거절'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /share-requests/r-recv/reject')).toHaveLength(0);
  });
});

describe('SC-18 공유 중지·구독 해지', () => {
  it('SC-18 R4 공유 중지는 안내 문구 확인 후 stop을 보내고 목록에서 사라진다', async () => {
    const user = userEvent.setup();
    const w = setup([SHARING], {
      'POST /share-requests/r-share/stop': () => {
        setStatus(w, 'r-share', 'STOPPED');
        return jsonResponse(w.list[0]);
      },
    });
    await ready();
    await user.click(btn('userd 공유 중지'));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('공유를 중지할까요?')).toBeInTheDocument();
    expect(within(dialog).getByText(/새 요청이 필요합니다/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '공유 중지' }));
    expect(await screen.findByText('공유를 중지했습니다')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /share-requests/r-share/stop')).toHaveLength(1);
    await waitFor(() => expect(region('공유 중 (0)')).toBeInTheDocument());
    expect(screen.queryByText('userd')).not.toBeInTheDocument();
  });

  it('SC-18 R3 구독 해지는 안내 문구 확인 후 unsubscribe를 보내고 사라진다', async () => {
    const user = userEvent.setup();
    const w = setup([SUBSCRIBED], {
      'POST /share-requests/r-sub/unsubscribe': () => {
        setStatus(w, 'r-sub', 'UNSUBSCRIBED');
        return jsonResponse(w.list[0]);
      },
    });
    await ready();
    await user.click(btn('이(usere) 구독 해지'));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('구독을 해지할까요?')).toBeInTheDocument();
    expect(within(dialog).getByText(/새 요청이 필요합니다/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '구독 해지' }));
    expect(await screen.findByText('구독을 해지했습니다')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /share-requests/r-sub/unsubscribe')).toHaveLength(1);
    await waitFor(() => expect(region('구독 중 (0)')).toBeInTheDocument());
  });

  it('WF-09 처리 중인 행의 버튼은 비활성이다', async () => {
    const user = userEvent.setup();
    const gate = deferred<void>();
    const w = setup([SHARING, SUBSCRIBED], {
      'POST /share-requests/r-share/stop': async () => {
        await gate.promise;
        setStatus(w, 'r-share', 'STOPPED');
        return jsonResponse(w.list[0]);
      },
    });
    await ready();
    await user.click(btn('userd 공유 중지'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '공유 중지' }));
    await waitFor(() => expect(btn('userd 공유 중지')).toBeDisabled());
    expect(btn('이(usere) 구독 해지')).toBeEnabled();
    gate.resolve();
    await waitFor(() => expect(region('공유 중 (0)')).toBeInTheDocument());
  });

  it('WF-13 동작이 실패하면 alert를 띄우고 재조회한다', async () => {
    const user = userEvent.setup();
    setup([SHARING], {
      'POST /share-requests/r-share/stop': () =>
        errorResponse(500, 'INTERNAL', '공유를 중지하지 못했습니다.'),
    });
    await ready();
    const before = gets();
    await user.click(btn('userd 공유 중지'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '공유 중지' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('공유를 중지하지 못했습니다.');
    await waitFor(() => expect(gets()).toBeGreaterThan(before));
    expect(btn('userd 공유 중지')).toBeEnabled();
  });
});

describe('FE-14 요청 취소·다시 요청', () => {
  const REJECTED = req('r-rej', 'SUBSCRIBER', 'REJECTED', userC);
  const CANCELED = req('r-can', 'SUBSCRIBER', 'CANCELED', userD);

  it('SC-03 보낸 요청(REQUESTED)에 요청 취소 버튼이 있고 확인 후 cancel을 보낸다', async () => {
    const user = userEvent.setup();
    const w = setup([SENT], {
      'POST /share-requests/r-sent/cancel': () => {
        setStatus(w, 'r-sent', 'CANCELED');
        return jsonResponse(w.list[0]);
      },
    });
    await ready();
    const before = gets();
    await user.click(btn('비(userb) 요청 취소'));
    const dialog = screen.getByRole('dialog', { name: '요청을 취소할까요?' });
    await user.click(within(dialog).getByRole('button', { name: '요청 취소' }));
    expect(await screen.findByText('요청을 취소했습니다')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /share-requests/r-sent/cancel')).toHaveLength(1);
    await waitFor(() => expect(gets()).toBeGreaterThan(before));
    // 취소된 요청에는 취소 버튼이 없고 다시 요청이 있다
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: '비(userb) 요청 취소' })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('button', { name: /다시 요청/ })).toBeInTheDocument();
  });

  it('SC-03 확인 대화상자를 닫으면 cancel을 보내지 않는다', async () => {
    const user = userEvent.setup();
    setup([SENT]);
    await ready();
    await user.click(btn('비(userb) 요청 취소'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /share-requests/r-sent/cancel')).toHaveLength(0);
  });

  it('SC-03 E1 취소 409(이미 처리됨)는 상단 알림을 띄우고 재조회한다', async () => {
    const user = userEvent.setup();
    const w = setup([SENT], {
      'POST /share-requests/r-sent/cancel': () => {
        setStatus(w, 'r-sent', 'APPROVED');
        return errorResponse(409, 'SHARE_REQUEST_INVALID_STATE', '이미 처리된 요청입니다.');
      },
    });
    await ready();
    const before = gets();
    await user.click(btn('비(userb) 요청 취소'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '요청 취소' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('이미 처리된 요청입니다.');
    await waitFor(() => expect(gets()).toBeGreaterThan(before));
    await waitFor(() => expect(region('구독 중 (1)')).toBeInTheDocument());
  });

  it('SC-03 E1 취소 404도 알림과 재조회로 처리한다', async () => {
    const user = userEvent.setup();
    const w = setup([SENT], {
      'POST /share-requests/r-sent/cancel': () => {
        w.list = [];
        return errorResponse(404, 'SHARE_REQUEST_NOT_FOUND', '요청을 찾을 수 없습니다.');
      },
    });
    await ready();
    await user.click(btn('비(userb) 요청 취소'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '요청 취소' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('요청을 찾을 수 없습니다.');
    await waitFor(() => expect(region('보낸 요청 (0)')).toBeInTheDocument());
  });

  it('SC-03 APPROVED(구독 중)·REJECTED 행에는 요청 취소 버튼이 없다', async () => {
    setup([SUBSCRIBED, REJECTED]);
    await ready();
    expect(screen.queryByRole('button', { name: /요청 취소/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /다시 요청/ })).toBeInTheDocument();
  });

  it('SC-03 다시 요청은 요청 폼을 그 상대 아이디로 채워 연다(REJECTED)', async () => {
    const user = userEvent.setup();
    setup([REJECTED]);
    await ready();
    await user.click(screen.getByRole('button', { name: /다시 요청/ }));
    expect(screen.getByRole('heading', { level: 3, name: '공유 요청 보내기' })).toBeVisible();
    expect(screen.getByLabelText('상대 아이디')).toHaveValue('userc');
  });

  it('SC-03 CANCELED 행의 다시 요청도 같고, 다른 행을 누르면 아이디가 바뀐다', async () => {
    const user = userEvent.setup();
    setup([REJECTED, CANCELED]);
    await ready();
    const buttons = screen.getAllByRole('button', { name: /다시 요청/ });
    expect(buttons).toHaveLength(2);
    await user.click(buttons[0]);
    expect(screen.getByLabelText('상대 아이디')).toHaveValue('userc');
    await user.click(screen.getAllByRole('button', { name: /다시 요청/ })[1]);
    expect(screen.getByLabelText('상대 아이디')).toHaveValue('userd');
  });

  it('SC-03 다시 요청 폼을 보내면 POST 후 닫힌다', async () => {
    const user = userEvent.setup();
    const w = setup([REJECTED], {
      'POST /share-requests': () => {
        w.list = [req('r-new', 'SUBSCRIBER', 'REQUESTED', userC)];
        return jsonResponse(w.list[0], 201);
      },
    });
    await ready();
    await user.click(screen.getByRole('button', { name: /다시 요청/ }));
    await user.type(screen.getByLabelText('요청 메시지'), '다시 부탁해요');
    await user.click(btn('요청 보내기'));
    await screen.findByText('공유 요청을 보냈습니다');
    expect(body(callsTo(fetchMock, 'POST /share-requests')[0])).toEqual({
      loginId: 'userc',
      message: '다시 부탁해요',
    });
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
  });

  it('SC-15 상단 공유 요청 보내기로 열면 아이디가 비어 있다', async () => {
    const user = userEvent.setup();
    setup([]);
    await ready();
    await user.click(btn('공유 요청 보내기'));
    expect(screen.getByLabelText('상대 아이디')).toHaveValue('');
  });
});

describe('FE-17 공유 카테고리 변경', () => {
  const opener = () => screen.getByRole('button', { name: /카테고리 변경/ });
  const panelGroup = () => screen.getByRole('group', { name: '공유할 카테고리 선택' });

  it('SC-20 카테고리 변경을 누르면 현재 공유 카테고리가 선택된 패널이 열린다', async () => {
    const user = userEvent.setup();
    setup([SHARING]);
    await ready();
    expect(opener()).toHaveAttribute('aria-expanded', 'false');
    await user.click(opener());
    expect(opener()).toHaveAttribute('aria-expanded', 'true');
    expect(within(panelGroup()).getByRole('checkbox', { name: '업무' })).toBeChecked();
    expect(within(panelGroup()).getByRole('checkbox', { name: '기본' })).not.toBeChecked();
    expect(within(panelGroup()).getByRole('checkbox', { name: '가족' })).not.toBeChecked();
    expect(btn('저장')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '승인' })).not.toBeInTheDocument();
  });

  it('SC-20 가족을 추가하고 저장하면 PATCH {sharedCategoryIds}, 토스트, 재조회로 칩이 바뀐다', async () => {
    const user = userEvent.setup();
    const w = setup([SHARING], {
      'PATCH /share-requests/r-share': (init) => {
        const ids: string[] = body(init).sharedCategoryIds;
        w.list = [
          {
            ...SHARING,
            sharedCategories: ids.map((id) => ({ id, name: id === 'c1' ? '업무' : '가족' })),
          },
        ];
        return jsonResponse(w.list[0]);
      },
    });
    await ready();
    await user.click(opener());
    await user.click(within(panelGroup()).getByRole('checkbox', { name: '가족' }));
    const before = gets();
    await user.click(btn('저장'));
    expect(await screen.findByText('공유 카테고리를 변경했습니다')).toBeInTheDocument();
    expect(
      body(callsTo(fetchMock, 'PATCH /share-requests/r-share')[0]).sharedCategoryIds.sort(),
    ).toEqual(['c1', 'c2']);
    await waitFor(() => expect(gets()).toBeGreaterThan(before));
    const chips = await within(region('공유 중 (1)')).findByRole('list', { name: '공유 카테고리' });
    await waitFor(() => expect(within(chips).getByText('가족')).toBeInTheDocument());
    expect(screen.queryByRole('group', { name: '공유할 카테고리 선택' })).not.toBeInTheDocument();
  });

  it('SC-20 전부 해제하고 저장하면 인라인 오류이고 PATCH를 보내지 않는다', async () => {
    const user = userEvent.setup();
    setup([SHARING]);
    await ready();
    await user.click(opener());
    await user.click(within(panelGroup()).getByRole('checkbox', { name: '업무' }));
    await user.click(btn('저장'));
    expect(screen.getByText('카테고리를 1개 이상 선택해 주세요.')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'PATCH /share-requests/r-share')).toHaveLength(0);
  });

  it('SC-20 PATCH 409는 패널을 닫고 알림·재조회한다', async () => {
    const user = userEvent.setup();
    const w = setup([SHARING], {
      'PATCH /share-requests/r-share': () => {
        w.list = [];
        return errorResponse(409, 'SHARE_REQUEST_INVALID_STATE', '이미 종료된 공유입니다.');
      },
    });
    await ready();
    await user.click(opener());
    await user.click(within(panelGroup()).getByRole('checkbox', { name: '가족' }));
    const before = gets();
    await user.click(btn('저장'));
    expect(await screen.findByRole('alert')).toHaveTextContent('이미 종료된 공유입니다.');
    expect(screen.queryByRole('group', { name: '공유할 카테고리 선택' })).not.toBeInTheDocument();
    await waitFor(() => expect(gets()).toBeGreaterThan(before));
  });

  it('SC-20 PATCH 404도 패널을 닫고 알림·재조회한다', async () => {
    const user = userEvent.setup();
    const w = setup([SHARING], {
      'PATCH /share-requests/r-share': () => {
        w.list = [];
        return errorResponse(404, 'SHARE_REQUEST_NOT_FOUND', '요청을 찾을 수 없습니다.');
      },
    });
    await ready();
    await user.click(opener());
    await user.click(within(panelGroup()).getByRole('checkbox', { name: '가족' }));
    await user.click(btn('저장'));
    expect(await screen.findByRole('alert')).toHaveTextContent('요청을 찾을 수 없습니다.');
    await waitFor(() => expect(region('공유 중 (0)')).toBeInTheDocument());
  });

  it('SC-20 400 SHARE_CATEGORY_INVALID는 패널 인라인 오류이고 선택을 유지한다', async () => {
    const user = userEvent.setup();
    setup([SHARING], {
      'PATCH /share-requests/r-share': () =>
        errorResponse(400, 'SHARE_CATEGORY_INVALID', '공유할 수 없는 카테고리입니다.'),
    });
    await ready();
    await user.click(opener());
    await user.click(within(panelGroup()).getByRole('checkbox', { name: '가족' }));
    await user.click(btn('저장'));
    expect(await screen.findByText('공유할 수 없는 카테고리입니다.')).toBeInTheDocument();
    expect(within(panelGroup()).getByRole('checkbox', { name: '가족' })).toBeChecked();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('SC-20 다시 누르면 패널이 닫힌다', async () => {
    const user = userEvent.setup();
    setup([SHARING]);
    await ready();
    await user.click(opener());
    await user.click(opener());
    expect(screen.queryByRole('group', { name: '공유할 카테고리 선택' })).not.toBeInTheDocument();
    expect(opener()).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('WF-13 로딩·오류', () => {
  it('WF-13 로딩 중에는 스켈레톤 하나만 보이고 구역은 없다', async () => {
    const gate = deferred<void>();
    const { container } = renderWithGate(gate);
    await screen.findByRole('heading', { level: 1, name: '공유' });
    expect(container.querySelectorAll('[aria-busy="true"]')).toHaveLength(1);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    await act(async () => gate.resolve());
    await ready();
  });

  it('WF-13 조회 실패는 ErrorState 하나이고 다시 시도로 구역이 나타난다', async () => {
    const user = userEvent.setup();
    let fail = true;
    setup([SENT], {}, () =>
      fail ? errorResponse(500, 'INTERNAL', '오류') : jsonResponse({ shareRequests: [SENT] }),
    );
    expect(await screen.findByText('불러오지 못했습니다')).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    fail = false;
    await user.click(btn('다시 시도'));
    expect(await ready()).toBeInTheDocument();
  });
});

function renderWithGate(gate: { promise: Promise<void> }) {
  routeFetch(fetchMock, {
    'POST /auth/refresh': () => jsonResponse(authResponse()),
    'GET /share-requests': async () => {
      await gate.promise;
      return jsonResponse({ shareRequests: [SENT] });
    },
  });
  return renderWithProviders(<App />, { route: '/sharing' });
}
