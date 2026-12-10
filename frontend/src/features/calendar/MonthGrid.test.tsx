import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Occurrence } from '../../api/types';
import { toCalendarItems } from './calendarModel';
import { MonthGrid } from './MonthGrid';

const occ = (extra: Partial<Occurrence> = {}): Occurrence => ({
  scheduleId: 'x',
  title: '비밀제목',
  startAt: '2026-12-11T01:00:00.000Z',
  endAt: '2026-12-11T02:00:00.000Z',
  isAllDay: false,
  isRecurring: false,
  progressStatus: 'NOT_STARTED',
  isMine: true,
  owner: { id: 'a', displayName: '에이' },
  category: { id: 'c1', name: '업무' },
  ...extra,
});
const mine = (id: string, startAt = '2026-12-11T01:00:00.000Z') =>
  occ({ scheduleId: id, startAt, endAt: startAt });
const shared = occ({
  scheduleId: 'f',
  isMine: false,
  owner: { id: 'b', displayName: '비' },
});

function setup(
  occurrences: Occurrence[],
  extra: { selectedDate?: string | null; onSelectDate?: (d: string) => void } = {},
) {
  const onSelectDate = extra.onSelectDate ?? vi.fn();
  render(
    <MonthGrid
      month="2026-12"
      items={toCalendarItems(occurrences, ['b'], 'Asia/Seoul')}
      today="2026-12-10"
      selectedDate={extra.selectedDate ?? null}
      onSelectDate={onSelectDate}
    />,
  );
  return onSelectDate;
}
const cell = (name: string) => screen.getByRole('button', { name });
const dots = (name: string) => within(cell(name)).queryAllByTestId('calendar-dot');

describe('MonthGrid', () => {
  it('FR-30 날짜 버튼 42개와 첫 이름, 요일 머리글', () => {
    setup([]);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(42);
    expect(buttons[0]).toHaveAccessibleName('11월 29일 (일), 일정 0건');
    expect(screen.getByText('토')).toBeInTheDocument();
  });

  it('SC-21 R1 제목 텍스트가 없고 점 수는 건수와 같다', () => {
    setup([mine('a'), mine('b')]);
    expect(screen.queryByText('비밀제목')).not.toBeInTheDocument();
    expect(cell('12월 11일 (금), 일정 2건')).toBeInTheDocument();
    expect(dots('12월 11일 (금), 일정 2건')).toHaveLength(2);
    expect(dots('12월 12일 (토), 일정 0건')).toHaveLength(0);
  });

  it('RS-03 4건이면 점 3개와 +1', () => {
    setup([mine('a'), mine('b'), mine('c'), mine('d')]);
    const name = '12월 11일 (금), 일정 4건';
    expect(dots(name)).toHaveLength(3);
    expect(within(cell(name)).getByText('+1')).toBeInTheDocument();
  });

  it('RS-05 내 일정은 me 원, 공유는 sharer 마름모와 색', () => {
    setup([occ(), shared]);
    const [d1, d2] = dots('12월 11일 (금), 일정 2건');
    expect(d1).toHaveAttribute('data-shape', 'me');
    expect(d1.style.background).toBe('var(--ev-me)');
    expect(d2).toHaveAttribute('data-shape', 'sharer');
    expect(d2.style.background).toBe('var(--sharer-1)');
    expect(d1.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('D14 여러 날 일정은 걸친 날마다 점', () => {
    setup([
      occ({
        isAllDay: true,
        startAt: '2026-12-01T15:00:00.000Z',
        endAt: '2026-12-04T15:00:00.000Z',
      }),
    ]);
    for (const n of ['12월 2일 (수)', '12월 3일 (목)', '12월 4일 (금)']) {
      expect(dots(`${n}, 일정 1건`)).toHaveLength(1);
    }
    expect(dots('12월 5일 (토), 일정 0건')).toHaveLength(0);
  });

  it('WF-04 오늘은 aria-current, 선택은 aria-pressed', () => {
    setup([], { selectedDate: '2026-12-24' });
    expect(cell('12월 10일 (목), 일정 0건')).toHaveAttribute('aria-current', 'date');
    expect(cell('12월 11일 (금), 일정 0건')).not.toHaveAttribute('aria-current');
    expect(cell('12월 24일 (목), 일정 0건')).toHaveAttribute('aria-pressed', 'true');
    expect(cell('12월 25일 (금), 일정 0건')).toHaveAttribute('aria-pressed', 'false');
  });

  it('SC-21 R2 날짜를 탭하면 onSelectDate', async () => {
    const user = userEvent.setup();
    const onSelectDate = setup([]);
    await user.click(cell('12월 24일 (목), 일정 0건'));
    expect(onSelectDate).toHaveBeenCalledWith('2026-12-24');
  });

  it('SC-21 A1 draggable 요소가 없다', () => {
    const { container } = render(
      <MonthGrid
        month="2026-12"
        items={[]}
        today="2026-12-10"
        selectedDate={null}
        onSelectDate={vi.fn()}
      />,
    );
    expect(container.querySelector('[draggable="true"]')).toBeNull();
  });
});
