import { useEffect, useId, useRef } from 'react';
import { dayTitle, MESSAGES } from '../../lib/labels.ts';
import buttons from '../../styles/buttons.module.css';
import { ProgressBadge } from '../schedules/index.ts';
import type { CalendarItem } from './calendarModel.ts';
import marks from './marks.module.css';
import styles from './DayScheduleSheet.module.css';

export interface DayScheduleSheetProps {
  date: string;
  items: CalendarItem[];
  onSelect(scheduleId: string): void;
  onCreate(date: string): void;
  onClose(): void;
}

// 그날 일정 목록(데스크톱 +N건·모바일 날짜 탭 공용). 열리거나 날짜가 바뀌면 제목으로 포커스를 옮긴다.
export function DayScheduleSheet({
  date,
  items,
  onSelect,
  onCreate,
  onClose,
}: DayScheduleSheetProps) {
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => titleRef.current?.focus(), [date]);

  return (
    <section className={styles.sheet} aria-labelledby={titleId}>
      <header className={styles.header}>
        <h2 id={titleId} ref={titleRef} tabIndex={-1} className={styles.title}>
          {dayTitle(date)}
        </h2>
        <button type="button" className={buttons.outlined} onClick={onClose}>
          {MESSAGES.CLOSE}
        </button>
      </header>
      {items.length === 0 ? (
        <p className={styles.empty}>{MESSAGES.DAY_EMPTY}</p>
      ) : (
        <ul className={styles.list} aria-labelledby={titleId}>
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={styles.item}
                aria-label={item.label}
                onClick={() => onSelect(item.scheduleId)}
              >
                {item.isMine ? (
                  <span
                    data-testid="calendar-item-color"
                    className={styles.icon}
                    style={{ background: item.color }}
                  >
                    {item.icon}
                  </span>
                ) : (
                  <span
                    data-testid="calendar-item-color"
                    className={marks.diamond}
                    style={{ background: item.color }}
                  />
                )}
                <span className={styles.text}>
                  {item.sharerName && <span className={styles.sharer}>{item.sharerName}</span>}
                  <span className={styles.name}>{item.title}</span>
                  {item.isRecurring && <span aria-hidden="true">↻</span>}
                </span>
                <span className={styles.time}>{item.timeText}</span>
                <ProgressBadge status={item.progressStatus} />
                {!item.isMine && <span className={styles.chip}>{MESSAGES.READ_ONLY}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className={`${buttons.primary} ${styles.create}`}
        onClick={() => onCreate(date)}
      >
        <span aria-hidden="true">+</span> {MESSAGES.CREATE_ON_DATE}
      </button>
    </section>
  );
}
