import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ProgressStatus } from '../../src/domain/progress-status.ts';
import {
  SORT_KEYS,
  SORT_ORDERS,
  matchesFilter,
  sortSchedules,
} from '../../src/domain/schedule-filter.ts';
import type { Sortable } from '../../src/domain/schedule-filter.ts';

function item(
  id: string,
  start: string,
  end: string,
  progressStatus: ProgressStatus,
  categoryName: string,
): Sortable {
  return {
    id,
    startAt: new Date(start),
    endAt: new Date(end),
    progressStatus,
    category: { id: `cat-${categoryName}`, name: categoryName },
    owner: { id: 'owner-1' },
  };
}

const ids = (items: readonly Sortable[]): string[] => items.map((i) => i.id);

describe('matchesFilter (BR-24)', () => {
  const s = (progressStatus: ProgressStatus, categoryId: string, ownerId = 'o1') => ({
    progressStatus,
    category: { id: categoryId },
    owner: { id: ownerId },
  });

  it('BR-24 항목 안 OR·항목 간 AND', () => {
    const f = {
      statuses: ['NOT_STARTED', 'OVERDUE'] as const,
      categoryIds: ['c1', 'c2'],
      sharerIds: [],
    };
    assert.equal(matchesFilter(s('NOT_STARTED', 'c1'), f), true);
    assert.equal(matchesFilter(s('OVERDUE', 'c2'), f), true);
    assert.equal(matchesFilter(s('COMPLETED', 'c1'), f), false); // 상태 불일치
    assert.equal(matchesFilter(s('NOT_STARTED', 'c3'), f), false); // 카테고리 불일치
    assert.equal(matchesFilter(s('IN_PROGRESS', 'c3'), f), false);
  });

  it('BR-24 빈 항목은 거르지 않는다', () => {
    const all = { statuses: [], categoryIds: [], sharerIds: [] };
    for (const st of ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE'] as const) {
      assert.equal(matchesFilter(s(st, 'x'), all), true);
    }
    const onlyStatus = { statuses: ['COMPLETED'] as const, categoryIds: [], sharerIds: [] };
    assert.equal(matchesFilter(s('COMPLETED', 'any'), onlyStatus), true);
    assert.equal(matchesFilter(s('OVERDUE', 'any'), onlyStatus), false);
    const onlyCategory = { statuses: [], categoryIds: ['c1'], sharerIds: [] };
    assert.equal(matchesFilter(s('OVERDUE', 'c1'), onlyCategory), true);
    assert.equal(matchesFilter(s('OVERDUE', 'c2'), onlyCategory), false);
  });

  it('BR-25 sharerIds는 소유자 ID로 거르고 여러 개는 OR, 다른 항목과는 AND', () => {
    const none = { statuses: [], categoryIds: [] };
    const onlyB = { ...none, sharerIds: ['b'] };
    assert.equal(matchesFilter(s('OVERDUE', 'c1', 'b'), onlyB), true);
    assert.equal(matchesFilter(s('OVERDUE', 'c1', 'a'), onlyB), false);
    const aOrC = { ...none, sharerIds: ['a', 'c'] };
    assert.equal(matchesFilter(s('OVERDUE', 'c1', 'a'), aOrC), true);
    assert.equal(matchesFilter(s('OVERDUE', 'c1', 'c'), aOrC), true);
    assert.equal(matchesFilter(s('OVERDUE', 'c1', 'b'), aOrC), false);
    assert.equal(matchesFilter(s('OVERDUE', 'c1', 'x'), { ...none, sharerIds: [] }), true);
    // AND: 소유자는 맞아도 상태가 다르면 제외
    const andStatus = { statuses: ['COMPLETED'] as const, categoryIds: [], sharerIds: ['a'] };
    assert.equal(matchesFilter(s('COMPLETED', 'c1', 'a'), andStatus), true);
    assert.equal(matchesFilter(s('OVERDUE', 'c1', 'a'), andStatus), false);
  });
});

describe('sortSchedules (BR-27)', () => {
  // 키마다 값이 서로 달라 동률이 없다
  const a = item('a', '2027-01-01T00:00:00Z', '2027-01-05T00:00:00Z', 'COMPLETED', '나');
  const b = item('b', '2027-01-02T00:00:00Z', '2027-01-03T00:00:00Z', 'NOT_STARTED', '가');
  const c = item('c', '2027-01-03T00:00:00Z', '2027-01-04T00:00:00Z', 'OVERDUE', '다');
  const d = item('d', '2027-01-04T00:00:00Z', '2027-01-06T00:00:00Z', 'IN_PROGRESS', '라');
  const input = [c, a, d, b];

  it('BR-27 네 정렬 키 × asc/desc', () => {
    assert.deepEqual([...SORT_KEYS], ['startAt', 'endAt', 'category', 'progressStatus']);
    assert.deepEqual([...SORT_ORDERS], ['asc', 'desc']);
    const expectedAsc = {
      startAt: ['a', 'b', 'c', 'd'],
      endAt: ['b', 'c', 'a', 'd'],
      category: ['b', 'a', 'c', 'd'],
      progressStatus: ['b', 'd', 'a', 'c'],
    };
    for (const key of SORT_KEYS) {
      assert.deepEqual(ids(sortSchedules(input, key, 'asc')), expectedAsc[key], `${key} asc`);
      assert.deepEqual(
        ids(sortSchedules(input, key, 'desc')),
        [...expectedAsc[key]].reverse(),
        `${key} desc`,
      );
    }
  });

  it('BR-27 입력 배열은 바꾸지 않고 새 배열을 돌려준다', () => {
    const copy = [...input];
    const out = sortSchedules(input, 'startAt', 'asc');
    assert.notEqual(out, input);
    assert.deepEqual(input, copy);
    assert.deepEqual(sortSchedules([], 'endAt', 'desc'), []);
  });

  it('BR-27 동률은 시작 일시 오름차순, 그다음 id', () => {
    const end = '2027-02-01T00:00:00Z';
    const tie = [
      item('z', '2027-01-02T00:00:00Z', end, 'OVERDUE', '가'),
      item('y', '2027-01-01T00:00:00Z', end, 'OVERDUE', '가'),
      item('x', '2027-01-01T00:00:00Z', end, 'OVERDUE', '가'),
      item('w', '2027-01-03T00:00:00Z', end, 'OVERDUE', '가'),
    ];
    // 정렬 키가 모두 같으면 order와 무관하게 같은 순서
    for (const key of ['endAt', 'category', 'progressStatus'] as const) {
      for (const order of SORT_ORDERS) {
        assert.deepEqual(
          ids(sortSchedules(tie, key, order)),
          ['x', 'y', 'z', 'w'],
          `${key} ${order}`,
        );
      }
    }
    // startAt 정렬에서 시작이 같으면 id 오름차순 (desc에서도)
    assert.deepEqual(ids(sortSchedules(tie, 'startAt', 'asc')), ['x', 'y', 'z', 'w']);
    assert.deepEqual(ids(sortSchedules(tie, 'startAt', 'desc')), ['w', 'z', 'x', 'y']);
  });

  it('BR-27 진행 상태 순서 NOT_STARTED·IN_PROGRESS·COMPLETED·OVERDUE', () => {
    const order: ProgressStatus[] = ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE'];
    const items = [...order]
      .reverse()
      .map((st, i) => item(`s${i}`, '2027-01-01T00:00:00Z', '2027-01-02T00:00:00Z', st, '가'));
    assert.deepEqual(
      sortSchedules(items, 'progressStatus', 'asc').map((i) => i.progressStatus),
      order,
    );
    assert.deepEqual(
      sortSchedules(items, 'progressStatus', 'desc').map((i) => i.progressStatus),
      [...order].reverse(),
    );
  });
});
