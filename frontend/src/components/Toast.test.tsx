import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TOAST_DURATION_MS, ToastProvider, useToast } from './Toast';

let api: ReturnType<typeof useToast>;

function Capture() {
  api = useToast();
  return null;
}

beforeEach(() => {
  vi.useFakeTimers();
  render(
    <ToastProvider>
      <Capture />
    </ToastProvider>,
  );
});

const show = (m: string) => act(() => api.showToast(m));
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('WF-13 Toast', () => {
  it('WF-13 표시 시간은 3000ms다', () => {
    expect(TOAST_DURATION_MS).toBe(3000);
  });

  it('WF-13 메시지를 role=status, aria-live=polite로 보여 준다', () => {
    show('저장했습니다');
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('저장했습니다');
    expect(status).toHaveAttribute('aria-live', 'polite');
  });

  it('WF-13 3000ms 후에 사라진다', () => {
    show('저장했습니다');
    advance(TOAST_DURATION_MS - 1);
    expect(screen.getByText('저장했습니다')).toBeInTheDocument();
    advance(1);
    expect(screen.queryByText('저장했습니다')).not.toBeInTheDocument();
  });

  it('WF-13 연속 호출하면 마지막 메시지로 교체하고 타이머를 다시 시작한다', () => {
    show('첫째');
    advance(2000);
    show('둘째');
    expect(screen.queryByText('첫째')).not.toBeInTheDocument();
    expect(screen.getByText('둘째')).toBeInTheDocument();
    advance(2999);
    expect(screen.getByText('둘째')).toBeInTheDocument();
    advance(1);
    expect(screen.queryByText('둘째')).not.toBeInTheDocument();
  });

  it('WF-13 사라진 뒤 다시 호출하면 다시 보인다', () => {
    show('A');
    advance(3000);
    show('B');
    expect(screen.getByText('B')).toBeInTheDocument();
  });
});
