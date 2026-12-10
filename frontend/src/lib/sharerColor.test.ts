import { describe, expect, it } from 'vitest';
import { sharerColorVar } from './sharerColor';

describe('BR-28 공유자 색 슬롯', () => {
  it('BR-28 정렬 순으로 --sharer-1부터 배정한다', () => {
    const ids = ['b', 'a', 'c'];
    expect(sharerColorVar('a', ids)).toBe('var(--sharer-1)');
    expect(sharerColorVar('b', ids)).toBe('var(--sharer-2)');
    expect(sharerColorVar('c', ids)).toBe('var(--sharer-3)');
  });

  it('BR-28 목록 순서·중복과 무관하게 같은 색이다', () => {
    expect(sharerColorVar('b', ['a', 'b', 'c'])).toBe(sharerColorVar('b', ['c', 'b', 'b', 'a']));
  });

  it('BR-28 목록에 없는 공유자도 정렬 위치의 슬롯을 받는다', () => {
    expect(sharerColorVar('b', ['a', 'c'])).toBe('var(--sharer-2)');
  });

  it('BR-28 일곱 번째는 --sharer-1로 순환한다', () => {
    const ids = ['1', '2', '3', '4', '5', '6', '7'];
    expect(sharerColorVar('7', ids)).toBe('var(--sharer-1)');
    expect(sharerColorVar('6', ids)).toBe('var(--sharer-6)');
  });
});
