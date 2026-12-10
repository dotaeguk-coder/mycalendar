import { describe, expect, it } from 'vitest';
import type { ShareRequest, ShareRequestStatus, ShareRole } from '../../api/types';
import { counterpartLabel, groupShareRequests, isReceived } from './groupShareRequests';

let seq = 0;
const req = (role: ShareRole, status: ShareRequestStatus): ShareRequest => {
  seq += 1;
  return {
    id: `r${seq}`,
    role,
    status,
    message: '안녕',
    counterpart: { id: `u${seq}`, loginId: `user${seq}`, displayName: null },
    sharedCategories: [],
    requestedAt: '2026-12-01T00:00:00.000Z',
    decidedAt: null,
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
};

const ids = (list: ShareRequest[]) => list.map((r) => r.id);

describe('groupShareRequests', () => {
  it('PA-09 SUBSCRIBER의 REQUESTED·REJECTED·CANCELED는 보낸 요청이다(서버 순서 유지)', () => {
    const a = req('SUBSCRIBER', 'REJECTED');
    const b = req('SUBSCRIBER', 'REQUESTED');
    const c = req('SUBSCRIBER', 'CANCELED');
    const g = groupShareRequests([a, b, c]);
    expect(ids(g.sent)).toEqual([a.id, b.id, c.id]);
    expect(g.received).toEqual([]);
    expect(g.sharing).toEqual([]);
    expect(g.subscribed).toEqual([]);
  });

  it('PA-09 SHARER의 REQUESTED는 받은 요청이고 isReceived가 참이다', () => {
    const r = req('SHARER', 'REQUESTED');
    expect(groupShareRequests([r]).received).toEqual([r]);
    expect(isReceived(r)).toBe(true);
    expect(isReceived(req('SUBSCRIBER', 'REQUESTED'))).toBe(false);
    expect(isReceived(req('SHARER', 'APPROVED'))).toBe(false);
  });

  it('PA-09 APPROVED는 SHARER면 공유 중, SUBSCRIBER면 구독 중이다', () => {
    const sharing = req('SHARER', 'APPROVED');
    const subscribed = req('SUBSCRIBER', 'APPROVED');
    const g = groupShareRequests([sharing, subscribed]);
    expect(g.sharing).toEqual([sharing]);
    expect(g.subscribed).toEqual([subscribed]);
    expect(g.sent).toEqual([]);
    expect(g.received).toEqual([]);
  });

  it('SC-18 R3 STOPPED·UNSUBSCRIBED와 SHARER의 REJECTED·CANCELED는 어디에도 없다', () => {
    const hidden = [
      req('SUBSCRIBER', 'STOPPED'),
      req('SHARER', 'STOPPED'),
      req('SUBSCRIBER', 'UNSUBSCRIBED'),
      req('SHARER', 'UNSUBSCRIBED'),
      req('SHARER', 'REJECTED'),
      req('SHARER', 'CANCELED'),
    ];
    const g = groupShareRequests(hidden);
    expect([...g.sent, ...g.received, ...g.sharing, ...g.subscribed]).toEqual([]);
  });

  it('WF-09 counterpartLabel은 표시 이름이 있으면 이름(아이디), 없으면 아이디다', () => {
    expect(counterpartLabel({ id: 'u1', loginId: 'userb', displayName: '비' })).toBe('비(userb)');
    expect(counterpartLabel({ id: 'u1', loginId: 'userb', displayName: null })).toBe('userb');
  });
});
