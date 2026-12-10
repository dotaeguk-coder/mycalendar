import { describe, expect, it } from 'vitest';
import type { Category, Occurrence, Schedule, UserSummary } from '../../api/types';
import {
  addDays,
  gridDates,
  gridRange,
  itemsOn,
  parseDate,
  parseMonth,
  sharersOf,
  shiftMonth,
  shiftPeriod,
  shiftView,
  toCalendarItems,
  viewRange,
} from './calendarModel';

const TZ = 'Asia/Seoul';
const A: UserSummary = { id: 'a', displayName: '에이' };
const B: UserSummary = { id: 'b', displayName: '비' };
const C: UserSummary = { id: 'c', displayName: '씨' };

function occ(extra: Partial<Occurrence> = {}): Occurrence {
  return {
    scheduleId: 'x',
    title: 'X',
    startAt: '2026-12-11T01:00:00.000Z',
    endAt: '2026-12-11T02:00:00.000Z',
    isAllDay: false,
    isRecurring: false,
    progressStatus: 'NOT_STARTED',
    isMine: true,
    owner: A,
    category: { id: 'c1', name: '업무' },
    ...extra,
  };
}
const Z = occ({
  scheduleId: 'z',
  title: 'Z',
  startAt: '2026-12-01T15:00:00.000Z',
  endAt: '2026-12-06T15:00:00.000Z',
  isAllDay: true,
});
const family = occ({
  scheduleId: 'f',
  title: '가족 모임',
  startAt: '2026-12-20T15:00:00.000Z',
  endAt: '2026-12-21T15:00:00.000Z',
  isAllDay: true,
  isMine: false,
  owner: B,
  category: { id: 'c9', name: '가족' },
});
const lunch = occ({
  scheduleId: 'l',
  title: '점심 약속',
  isMine: false,
  owner: C,
  category: { id: 'c8', name: '식사' },
});
const cat = (id: string, owner: UserSummary, isMine: boolean): Category => ({
  id,
  name: id,
  isDefault: false,
  isMine,
  owner,
  scheduleCount: null,
  isShared: null,
});
const one = (o: Occurrence, ids: string[] = []) => toCalendarItems([o], ids, TZ)[0];

describe('달·범위', () => {
  it('FR-30 gridRange 12월, 1일이 일요일인 11월, 2027-01', () => {
    expect(gridRange('2026-12')).toEqual({ from: '2026-11-29', to: '2027-01-10' });
    expect(gridRange('2026-11')).toEqual({ from: '2026-11-01', to: '2026-12-13' });
    expect(gridRange('2027-01')).toEqual({ from: '2026-12-27', to: '2027-02-07' });
  });

  it('FR-30 gridDates는 42일', () => {
    const d = gridDates('2026-12');
    expect(d).toHaveLength(42);
    expect(d[0]).toBe('2026-11-29');
    expect(d[41]).toBe('2027-01-09');
  });

  it('FR-30 shiftMonth ±1', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
  });

  it('FR-30 parseMonth는 잘못된 값과 null이면 fallback', () => {
    expect(parseMonth('2026-13', '2026-12')).toBe('2026-12');
    expect(parseMonth('2026-1', '2026-12')).toBe('2026-12');
    expect(parseMonth(null, '2026-12')).toBe('2026-12');
    expect(parseMonth('2027-02', '2026-12')).toBe('2027-02');
  });
});

describe('sharersOf', () => {
  it('BR-28 카테고리 owner와 회차 owner의 합집합, id 정렬, 중복 제거', () => {
    const r = sharersOf(
      [cat('k1', C, false), cat('k2', A, true), cat('k3', C, false)],
      [family, occ({ owner: B, isMine: false }), occ()],
    );
    expect(r).toEqual([B, C]);
  });

  it('BR-28 카테고리가 비면 회차 owner로 대체', () => {
    expect(sharersOf([], [lunch, family])).toEqual([B, C]);
  });
});

describe('toCalendarItems', () => {
  it('BR-21 내 일정은 카테고리 첫 글자와 --ev-me', () => {
    const i = one(occ());
    expect(i).toMatchObject({
      icon: '업',
      sharerName: null,
      color: 'var(--ev-me)',
      textColor: 'var(--c-on-color)',
      dates: ['2026-12-11'],
      startTime: '10:00',
      timeText: '10:00~11:00',
      label: 'X, 10:00~11:00, 시작 전',
      allDay: false,
      start: '2026-12-11T01:00:00.000Z',
      end: '2026-12-11T02:00:00.000Z',
    });
  });

  it('BR-21 이모지 같은 서로게이트 쌍은 한 글자로 센다', () => {
    expect(one(occ({ category: { id: 'c', name: '😀운동' } })).icon).toBe('😀');
  });

  it('BR-21 공유 일정은 아이콘 없이 공유자 이름', () => {
    const i = one(family, ['b', 'c']);
    expect(i).toMatchObject({
      icon: null,
      sharerName: '비',
      color: 'var(--sharer-1)',
      allDay: true,
      label: '비 가족 모임, 종일, 시작 전, 읽기 전용',
    });
  });

  it('BR-28 B와 C 색은 서로, 내 색과 다르다', () => {
    const [b, c] = toCalendarItems([family, lunch], ['b', 'c'], TZ);
    expect(b.color).toBe('var(--sharer-1)');
    expect(c.color).toBe('var(--sharer-2)');
    expect(new Set([b.color, c.color, 'var(--ev-me)']).size).toBe(3);
  });

  it('ST-22 --sharer-2면 글자색은 --c-text', () => {
    const [b, c] = toCalendarItems([family, lunch], ['b', 'c'], TZ);
    expect(c.textColor).toBe('var(--c-text)');
    expect(b.textColor).toBe('var(--c-on-color)');
  });

  it('BR-13 L-14 개수와 순서를 그대로 유지한다(반복 회차 포함)', () => {
    const r1 = occ({ scheduleId: 'r', isRecurring: true });
    const r2 = occ({
      scheduleId: 'r',
      isRecurring: true,
      startAt: '2026-12-18T01:00:00.000Z',
      endAt: '2026-12-18T02:00:00.000Z',
    });
    const items = toCalendarItems([r2, Z, r1], [], TZ);
    expect(items.map((i) => i.scheduleId)).toEqual(['r', 'z', 'r']);
    expect(items[0].isRecurring).toBe(true);
  });

  it('BR-13 반복 회차의 id는 유일하다', () => {
    const r1 = occ({ scheduleId: 'r' });
    const r2 = occ({ scheduleId: 'r', startAt: '2026-12-18T01:00:00.000Z' });
    const ids = toCalendarItems([r1, r2], [], TZ).map((i) => i.id);
    expect(ids).toEqual(['r@2026-12-11T01:00:00.000Z', 'r@2026-12-18T01:00:00.000Z']);
    expect(new Set(ids).size).toBe(2);
  });

  it('BR-36 종일 여러 날은 dates와 배타 end', () => {
    const i = one(Z);
    expect(i.dates).toEqual(['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(i).toMatchObject({
      start: '2026-12-02',
      end: '2026-12-07',
      startTime: null,
      timeText: '종일',
      allDay: true,
    });
  });

  it('FR-30 자정을 넘기는 일정은 두 날, 시작=끝이면 하루', () => {
    const night = occ({
      startAt: '2026-12-10T14:00:00.000Z',
      endAt: '2026-12-10T16:00:00.000Z',
    });
    expect(one(night).dates).toEqual(['2026-12-10', '2026-12-11']);
    const zero = occ({ startAt: '2026-12-10T14:00:00.000Z', endAt: '2026-12-10T14:00:00.000Z' });
    expect(one(zero).dates).toEqual(['2026-12-10']);
  });

  it('BR-29 label은 진행 상태 라벨을 쓴다', () => {
    expect(one(occ({ progressStatus: 'COMPLETED' })).label).toBe('X, 10:00~11:00, 완료');
  });
});

describe('itemsOn', () => {
  it('FR-30 dates에 포함된 항목만 순서대로', () => {
    const items = toCalendarItems([Z, occ(), family], ['b'], TZ);
    expect(itemsOn(items, '2026-12-03').map((i) => i.scheduleId)).toEqual(['z']);
    expect(itemsOn(items, '2026-12-11').map((i) => i.scheduleId)).toEqual(['x']);
    expect(itemsOn(items, '2026-12-25')).toEqual([]);
  });
});

describe('FE-12 parseDate·addDays', () => {
  it('SC-12 parseDate는 유효한 YYYY-MM-DD만 돌려준다', () => {
    expect(parseDate('2026-12-10')).toBe('2026-12-10');
    expect(parseDate('2028-02-29')).toBe('2028-02-29');
    expect(parseDate(null)).toBeNull();
    expect(parseDate('')).toBeNull();
    expect(parseDate('2026-12-1')).toBeNull();
    expect(parseDate('2026-13-01')).toBeNull();
    expect(parseDate('2026-02-30')).toBeNull();
    expect(parseDate('2027-02-29')).toBeNull();
    expect(parseDate('abc')).toBeNull();
    expect(parseDate('2026-12-10T00:00')).toBeNull();
  });

  it('SC-12 addDays는 월·연 경계를 넘는다', () => {
    expect(addDays('2026-12-10', 7)).toBe('2026-12-17');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2026-12-10', 0)).toBe('2026-12-10');
  });
});

describe('FE-12 viewRange', () => {
  it('SC-12 월뷰는 기존 gridRange(그 달)와 같다', () => {
    expect(viewRange('month', '2026-12-10')).toEqual(gridRange('2026-12'));
    expect(viewRange('month', '2026-12-10')).toEqual({ from: '2026-11-29', to: '2027-01-10' });
  });

  it('SC-12 주뷰는 일요일부터 +7일(to 제외)', () => {
    expect(viewRange('week', '2026-12-10')).toEqual({ from: '2026-12-06', to: '2026-12-13' });
    // 일요일 자신은 같은 주의 시작
    expect(viewRange('week', '2026-12-06')).toEqual({ from: '2026-12-06', to: '2026-12-13' });
    // 토요일
    expect(viewRange('week', '2026-12-12')).toEqual({ from: '2026-12-06', to: '2026-12-13' });
  });

  it('SC-12 주뷰는 연 경계를 넘는다', () => {
    expect(viewRange('week', '2027-01-01')).toEqual({ from: '2026-12-27', to: '2027-01-03' });
  });

  it('SC-12 일뷰는 그 날부터 +1일(to 제외)', () => {
    expect(viewRange('day', '2026-12-10')).toEqual({ from: '2026-12-10', to: '2026-12-11' });
    expect(viewRange('day', '2026-12-31')).toEqual({ from: '2026-12-31', to: '2027-01-01' });
  });
});

describe('FE-12 shiftView', () => {
  it('SC-12 월은 ±1달의 1일', () => {
    expect(shiftView('month', '2026-12-10', 1)).toBe('2027-01-01');
    expect(shiftView('month', '2026-12-10', -1)).toBe('2026-11-01');
    expect(shiftView('month', '2027-01-31', -1)).toBe('2026-12-01');
  });

  it('SC-12 주는 ±7일, 일은 ±1일', () => {
    expect(shiftView('week', '2026-12-10', 1)).toBe('2026-12-17');
    expect(shiftView('week', '2026-12-03', -1)).toBe('2026-11-26');
    expect(shiftView('day', '2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftView('day', '2026-12-10', -1)).toBe('2026-12-09');
  });
});

describe('FE-13 shiftPeriod', () => {
  const sched = (extra: Partial<Schedule> = {}): Schedule => ({
    id: 's1',
    title: '일정',
    memo: null,
    startAt: '2026-12-01T00:00:00.000Z',
    endAt: '2026-12-05T00:00:00.000Z',
    isAllDay: true,
    timeZone: TZ,
    startDate: '2026-12-01',
    endDate: '2026-12-05',
    startTime: null,
    endTime: null,
    recurrence: null,
    isCompleted: false,
    progressStatus: 'NOT_STARTED',
    isMine: true,
    owner: A,
    category: { id: 'c1', name: '업무' },
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...extra,
  });

  it('SC-13 종일 12-01~05를 +10일 하면 12-11~15이고 시간은 null', () => {
    const r = shiftPeriod(sched(), { days: 10, minutes: 0 });
    expect(r).toMatchObject({
      startDate: '2026-12-11',
      endDate: '2026-12-15',
      startTime: null,
      endTime: null,
      isAllDay: true,
    });
    expect(r).not.toHaveProperty('recurrence');
  });

  it('SC-13 종일은 minutes를 무시하고 days만 반영한다', () => {
    const r = shiftPeriod(sched(), { days: 1, minutes: 90 });
    expect(r).toMatchObject({ startDate: '2026-12-02', endDate: '2026-12-06', startTime: null });
  });

  it('SC-13 시간 일정은 분 단위로 이동한다', () => {
    const t = sched({
      isAllDay: false,
      startDate: '2026-12-11',
      endDate: '2026-12-11',
      startTime: '10:00',
      endTime: '11:00',
    });
    expect(shiftPeriod(t, { days: 0, minutes: 90 })).toMatchObject({
      startDate: '2026-12-11',
      endDate: '2026-12-11',
      startTime: '11:30',
      endTime: '12:30',
      isAllDay: false,
    });
    expect(shiftPeriod(t, { days: 2, minutes: -60 })).toMatchObject({
      startDate: '2026-12-13',
      endDate: '2026-12-13',
      startTime: '09:00',
      endTime: '10:00',
    });
  });

  it('SC-13 자정을 넘기면 날짜가 하루 넘어간다(앞·뒤 방향 모두)', () => {
    const t = sched({
      isAllDay: false,
      startDate: '2026-12-11',
      endDate: '2026-12-11',
      startTime: '23:00',
      endTime: '23:30',
    });
    expect(shiftPeriod(t, { days: 0, minutes: 60 })).toMatchObject({
      startDate: '2026-12-12',
      endDate: '2026-12-12',
      startTime: '00:00',
      endTime: '00:30',
    });
    const early = sched({
      isAllDay: false,
      startDate: '2026-12-11',
      endDate: '2026-12-11',
      startTime: '00:30',
      endTime: '01:00',
    });
    expect(shiftPeriod(early, { days: 0, minutes: -60 })).toMatchObject({
      startDate: '2026-12-10',
      endDate: '2026-12-11',
      startTime: '23:30',
      endTime: '00:00',
    });
  });

  it('SC-13 여러 날 시간 일정은 시작·끝을 같은 만큼 이동한다', () => {
    const t = sched({
      isAllDay: false,
      startDate: '2026-12-30',
      endDate: '2027-01-01',
      startTime: '22:00',
      endTime: '09:00',
    });
    expect(shiftPeriod(t, { days: 1, minutes: 0 })).toMatchObject({
      startDate: '2026-12-31',
      endDate: '2027-01-02',
      startTime: '22:00',
      endTime: '09:00',
    });
  });

  it('SC-14 반복 일정은 until도 시작일 이동 일수만큼 이동한다(01-31/06-30, -1일)', () => {
    const r = shiftPeriod(
      sched({
        startDate: '2027-01-31',
        endDate: '2027-01-31',
        recurrence: { frequency: 'MONTHLY', until: '2027-06-30' },
      }),
      { days: -1, minutes: 0 },
    );
    expect(r).toMatchObject({
      startDate: '2027-01-30',
      endDate: '2027-01-30',
      recurrence: { frequency: 'MONTHLY', until: '2027-06-29' },
    });
  });

  it('SC-14 시간 일정이 자정을 넘어 시작일이 바뀌면 until도 그만큼 이동한다', () => {
    const r = shiftPeriod(
      sched({
        isAllDay: false,
        startDate: '2026-12-11',
        endDate: '2026-12-11',
        startTime: '23:00',
        endTime: '23:30',
        recurrence: { frequency: 'WEEKLY', until: '2027-01-01' },
      }),
      { days: 0, minutes: 60 },
    );
    expect(r).toMatchObject({
      startDate: '2026-12-12',
      recurrence: { frequency: 'WEEKLY', until: '2027-01-02' },
    });
  });
});
