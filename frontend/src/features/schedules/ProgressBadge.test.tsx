import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ProgressStatus } from '../../api/types';
import { ProgressBadge } from './ProgressBadge';

describe('BR-29 ProgressBadge', () => {
  it.each<[ProgressStatus, string]>([
    ['NOT_STARTED', '시작 전'],
    ['IN_PROGRESS', '진행 중'],
    ['COMPLETED', '완료'],
    ['OVERDUE', '지연'],
  ])('BR-29 %s는 "%s"로 표시한다', (status, label) => {
    render(<ProgressBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});
