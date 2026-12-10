import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Skeleton } from './Skeleton';

describe('WF-13 Skeleton', () => {
  it('WF-13 aria-busy="true"이고 스피너(progressbar)가 없다', () => {
    const { container } = render(<Skeleton />);
    expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('WF-13 lines가 많을수록 블록이 늘어난다', () => {
    const one = render(<Skeleton lines={1} />).container.querySelectorAll('*').length;
    const five = render(<Skeleton lines={5} />).container.querySelectorAll('*').length;
    expect(five).toBeGreaterThan(one);
  });
});
