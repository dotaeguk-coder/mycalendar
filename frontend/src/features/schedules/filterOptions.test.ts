import { describe, expect, it } from 'vitest';
import type { Category } from '../../api/types';
import { checkedQuery, periodQuery, sharerOptions } from './filterOptions';

const cat = (id: string, ownerId: string, name: string, isMine: boolean): Category => ({
  id,
  name: id,
  isDefault: false,
  isMine,
  owner: { id: ownerId, displayName: name },
  scheduleCount: null,
  isShared: null,
});

describe('FE-11 sharerOptions', () => {
  it('SC-10 "나"가 맨 앞이고 공유자는 중복 없이 id 오름차순', () => {
    const r = sharerOptions({ id: 'u1' }, [
      cat('k1', 'u1', '나', true),
      cat('k2', 'u3', '씨', false),
      cat('k3', 'u2', '비', false),
      cat('k4', 'u3', '씨', false),
    ]);
    expect(r).toEqual([
      { id: 'u1', label: '나', isMe: true },
      { id: 'u2', label: '비', isMe: false },
      { id: 'u3', label: '씨', isMe: false },
    ]);
  });

  it('SC-10 isMine 카테고리의 owner는 공유자로 넣지 않는다', () => {
    const r = sharerOptions({ id: 'u1' }, [cat('k1', 'u1', '홍', true)]);
    expect(r).toEqual([{ id: 'u1', label: '나', isMe: true }]);
  });

  it('SC-10 me가 null이면 "나" 항목이 없다', () => {
    expect(sharerOptions(null, [cat('k', 'u2', '비', false)])).toEqual([
      { id: 'u2', label: '비', isMe: false },
    ]);
    expect(sharerOptions(null, [])).toEqual([]);
  });
});

describe('FE-11 checkedQuery', () => {
  it('SC-12 해제한 것이 없으면 필터 없음(ids 빈 배열)', () => {
    expect(checkedQuery(['a', 'b'], [])).toEqual({ checked: ['a', 'b'], ids: [], none: false });
  });

  it('SC-12 일부 해제하면 남은 체크 ID가 ids', () => {
    expect(checkedQuery(['a', 'b', 'c'], ['b'])).toEqual({
      checked: ['a', 'c'],
      ids: ['a', 'c'],
      none: false,
    });
  });

  it('SC-12 전부 해제하면 none=true', () => {
    expect(checkedQuery(['a', 'b'], ['a', 'b'])).toEqual({ checked: [], ids: [], none: true });
  });

  it('SC-12 목록이 비면 none=false(필터 없음)', () => {
    expect(checkedQuery([], [])).toEqual({ checked: [], ids: [], none: false });
  });

  it('SC-12 목록에 없는 해제 ID는 무시한다', () => {
    expect(checkedQuery(['a'], ['zzz'])).toEqual({ checked: ['a'], ids: ['a'], none: false });
  });
});

describe('FE-11 periodQuery', () => {
  it('SC-10 둘 다 있고 from<=to일 때만 값', () => {
    expect(periodQuery('2026-12-01', '2026-12-31')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(periodQuery('2026-12-10', '2026-12-10')).toEqual({
      from: '2026-12-10',
      to: '2026-12-10',
    });
  });

  it('SC-10 하나만 있거나 from>to면 null', () => {
    expect(periodQuery('', '')).toBeNull();
    expect(periodQuery('2026-12-01', '')).toBeNull();
    expect(periodQuery('', '2026-12-01')).toBeNull();
    expect(periodQuery('2026-12-11', '2026-12-10')).toBeNull();
  });
});
