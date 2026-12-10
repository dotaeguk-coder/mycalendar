import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Occurrence } from '../../api/types';
import { toCalendarItems } from './calendarModel';
import { DayScheduleSheet } from './DayScheduleSheet';

const mine: Occurrence = {
  scheduleId: 's1',
  title: '주간 회의',
  startAt: '2026-12-10T01:00:00.000Z',
  endAt: '2026-12-10T02:00:00.000Z',
  isAllDay: false,
  isRecurring: true,
  progressStatus: 'IN_PROGRESS',
  isMine: true,
  owner: { id: 'a', displayName: '에이' },
  category: { id: 'c1', name: '업무' },
};
const family: Occurrence = {
  ...mine,
  scheduleId: 's2',
  title: '가족 모임',
  isAllDay: true,
  isRecurring: false,
  progressStatus: 'NOT_STARTED',
  startAt: '2026-12-09T15:00:00.000Z',
  endAt: '2026-12-10T15:00:00.000Z',
  isMine: false,
  owner: { id: 'b', displayName: '비' },
  category: { id: 'c9', name: '가족' },
};
const lunch: Occurrence = {
  ...family,
  scheduleId: 's3',
  title: '점심 약속',
  owner: { id: 'c', displayName: '씨' },
};

function setup(occurrences: Occurrence[] = [mine, family, lunch]) {
  const props = { onSelect: vi.fn(), onCreate: vi.fn(), onClose: vi.fn() };
  render(
    <DayScheduleSheet
      date="2026-12-10"
      items={toCalendarItems(occurrences, ['b', 'c'], 'Asia/Seoul')}
      {...props}
    />,
  );
  return props;
}
const itemButtons = () => within(screen.getByRole('list')).getAllByRole('button');

describe('DayScheduleSheet', () => {
  it('WF-04 제목 h2와 열릴 때 포커스', () => {
    setup();
    const h2 = screen.getByRole('heading', { level: 2, name: '12월 10일 (목)' });
    expect(h2).toHaveFocus();
    expect(screen.getByRole('region', { name: '12월 10일 (목)' })).toBeInTheDocument();
  });

  it('SC-21 R2 3건을 순서대로, 버튼 이름은 label', () => {
    setup();
    const buttons = itemButtons();
    expect(buttons).toHaveLength(3);
    expect(buttons[0]).toHaveAccessibleName('주간 회의, 10:00~11:00, 진행 중');
    expect(buttons[1]).toHaveAccessibleName('비 가족 모임, 종일, 시작 전, 읽기 전용');
    expect(buttons[2]).toHaveAccessibleName('씨 점심 약속, 종일, 시작 전, 읽기 전용');
  });

  it('BR-21 공유 항목은 색 마크, 이름, 읽기 전용 칩이 있고 아이콘 글자는 없다', () => {
    setup([family]);
    const btn = itemButtons()[0];
    const mark = within(btn).getByTestId('calendar-item-color');
    expect(mark.style.background).toBe('var(--sharer-1)');
    expect(mark).toBeEmptyDOMElement();
    expect(within(btn).getByText('비')).toBeInTheDocument();
    expect(within(btn).getByText('읽기 전용')).toBeInTheDocument();
  });

  it('BR-21 내 항목은 --ev-me와 카테고리 첫 글자, 읽기 전용 칩 없음', () => {
    setup([mine]);
    const btn = itemButtons()[0];
    const mark = within(btn).getByTestId('calendar-item-color');
    expect(mark.style.background).toBe('var(--ev-me)');
    expect(mark).toHaveTextContent('업');
    expect(within(btn).queryByText('읽기 전용')).not.toBeInTheDocument();
  });

  it('BR-29 진행 상태 배지와 반복 표시, 시간 텍스트', () => {
    setup([mine, family]);
    const [a, b] = itemButtons();
    expect(within(a).getByText('진행 중')).toBeInTheDocument();
    expect(within(a).getByText('10:00~11:00')).toBeInTheDocument();
    expect(within(a).getByText('↻')).toHaveAttribute('aria-hidden', 'true');
    expect(within(b).queryByText('↻')).not.toBeInTheDocument();
    expect(within(b).getByText('종일')).toBeInTheDocument();
  });

  it('SC-21 R3 항목 클릭은 onSelect(scheduleId)', async () => {
    const user = userEvent.setup();
    const p = setup();
    await user.click(itemButtons()[1]);
    expect(p.onSelect).toHaveBeenCalledWith('s2');
  });

  it('FR-10 이 날짜에 등록은 onCreate(date)', async () => {
    const user = userEvent.setup();
    const p = setup();
    await user.click(screen.getByRole('button', { name: '이 날짜에 등록' }));
    expect(p.onCreate).toHaveBeenCalledWith('2026-12-10');
  });

  it('WF-04 닫기는 onClose', async () => {
    const user = userEvent.setup();
    const p = setup();
    await user.click(screen.getByRole('button', { name: '닫기' }));
    expect(p.onClose).toHaveBeenCalledTimes(1);
  });

  it('WF-04 0건이면 안내 문구만 보인다', () => {
    setup([]);
    expect(screen.getByText('일정이 없습니다')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });
});
