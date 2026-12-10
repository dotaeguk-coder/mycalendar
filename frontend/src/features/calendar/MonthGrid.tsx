import { dayCellLabel, WEEKDAY_LABEL } from '../../lib/labels.ts';
import { gridDates, itemsOn, type CalendarItem } from './calendarModel.ts';
import marks from './marks.module.css';
import styles from './MonthGrid.module.css';

export interface MonthGridProps {
  month: string;
  items: CalendarItem[];
  today: string;
  selectedDate: string | null;
  onSelectDate(date: string): void;
}

const MAX_DOTS = 3;

// 모바일 축약 월 그리드(RS-03): 제목 없이 점·건수만 보이고 날짜를 누르면 목록을 연다.
export function MonthGrid({ month, items, today, selectedDate, onSelectDate }: MonthGridProps) {
  return (
    <div className={styles.grid}>
      {WEEKDAY_LABEL.map((w) => (
        <div key={w} className={styles.weekday} aria-hidden="true">
          {w}
        </div>
      ))}
      {gridDates(month).map((date) => {
        const dayItems = itemsOn(items, date);
        return (
          <button
            key={date}
            type="button"
            className={styles.cell}
            aria-label={dayCellLabel(date, dayItems.length)}
            aria-current={date === today ? 'date' : undefined}
            aria-pressed={date === selectedDate}
            onClick={() => onSelectDate(date)}
          >
            <span className={date === today ? styles.today : styles.number}>
              {Number(date.slice(8))}
            </span>
            <span className={styles.dots} aria-hidden="true">
              {dayItems.slice(0, MAX_DOTS).map((item) => (
                <span
                  key={item.id}
                  data-testid="calendar-dot"
                  data-shape={item.isMine ? 'me' : 'sharer'}
                  className={item.isMine ? marks.dot : marks.diamond}
                  style={{ background: item.color }}
                />
              ))}
              {dayItems.length > MAX_DOTS && (
                <span className={styles.more}>+{dayItems.length - MAX_DOTS}</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
