import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ErrorState, type ErrorStateProps } from './ErrorState';

const setup = (props: ErrorStateProps = {}) =>
  render(
    <MemoryRouter>
      <ErrorState {...props} />
    </MemoryRouter>,
  );

describe('WF-13 ErrorState', () => {
  it('WF-13 기본(load)은 "불러오지 못했습니다"를 보여 준다', () => {
    setup();
    expect(screen.getByText('불러오지 못했습니다')).toBeInTheDocument();
  });

  it('WF-13 onRetry가 없으면 다시 시도 버튼이 없다', () => {
    setup();
    expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument();
  });

  it('WF-13 다시 시도를 누르면 onRetry를 호출한다', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    setup({ onRetry });
    await user.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('WF-13 forbidden은 "볼 수 없는 항목입니다"와 기본 /calendar 링크를 보여 준다', () => {
    setup({ kind: 'forbidden' });
    expect(screen.getByText('볼 수 없는 항목입니다')).toBeInTheDocument();
    expect(screen.queryByText('불러오지 못했습니다')).not.toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/calendar');
  });

  it('WF-13 forbidden의 homeHref를 지정할 수 있다', () => {
    setup({ kind: 'forbidden', homeHref: '/list' });
    expect(screen.getByRole('link')).toHaveAttribute('href', '/list');
  });
});
