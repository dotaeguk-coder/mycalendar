import { renderHook, act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useIsMobile } from './useIsMobile';

function stubMedia(matches: boolean) {
  let listener: ((e: { matches: boolean }) => void) | null = null;
  const add = vi.fn((_type: string, l: (e: { matches: boolean }) => void) => {
    listener = l;
  });
  const remove = vi.fn();
  const matchMedia = vi.fn(() => ({ matches, addEventListener: add, removeEventListener: remove }));
  vi.stubGlobal('matchMedia', matchMedia);
  return { add, remove, matchMedia, fire: (m: boolean) => listener?.({ matches: m }) };
}

describe('useIsMobile', () => {
  it('NFR-01 matchMedia가 없으면 false', () => {
    // jsdom에는 matchMedia가 없다
    expect(renderHook(() => useIsMobile()).result.current).toBe(false);
  });

  it('NFR-01 matches가 true면 true이고 767px 쿼리를 쓴다', () => {
    const m = stubMedia(true);
    expect(renderHook(() => useIsMobile()).result.current).toBe(true);
    expect(m.matchMedia).toHaveBeenCalledWith('(max-width: 767px)');
  });

  it('NFR-01 change 이벤트로 갱신된다', () => {
    const m = stubMedia(false);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);
    act(() => m.fire(true));
    expect(result.current).toBe(true);
    act(() => m.fire(false));
    expect(result.current).toBe(false);
  });

  it('NFR-01 언마운트하면 리스너를 제거한다', () => {
    const m = stubMedia(false);
    const { unmount } = renderHook(() => useIsMobile());
    expect(m.add).toHaveBeenCalledWith('change', expect.any(Function));
    unmount();
    expect(m.remove).toHaveBeenCalledWith('change', m.add.mock.calls[0][1]);
  });
});
