// 캘린더 라이브러리의 유일한 import 지점(L-15). 데이터·이동·시트는 props/콜백으로만 주고받는다.
import FullCalendar from '@fullcalendar/react';
import classicThemePlugin from '@fullcalendar/react/themes/classic';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/classic/theme.css';
import { formatDate } from '../../lib/datetime.ts';
import { LANG } from '../../lib/lang.ts';
import { MESSAGES, moreCountText, moreHintText } from '../../lib/labels.ts';
import type { CalendarItem, CalendarMove, CalendarViewMode } from './calendarModel.ts';
import styles from './CalendarView.module.css';

export interface CalendarViewProps {
  view: CalendarViewMode;
  date: string; // YYYY-MM-DD 기준일(월뷰는 그 달)
  items: CalendarItem[];
  onEventClick(scheduleId: string): void;
  onDateClick(date: string): void;
  onMoreClick(date: string): void;
  onEventMove?(move: CalendarMove): void; // 없으면 드래그 불가
}

const PLUGINS = [dayGridPlugin, timeGridPlugin, interactionPlugin, classicThemePlugin];
const INITIAL_VIEW = { month: 'dayGridMonth', week: 'timeGridWeek', day: 'timeGridDay' } as const;

export function CalendarView({
  view,
  date,
  items,
  onEventClick,
  onDateClick,
  onMoreClick,
  onEventMove,
}: CalendarViewProps) {
  const events = items.map((item) => ({
    id: item.id,
    start: item.start,
    end: item.end,
    allDay: item.allDay,
    color: item.color,
    // v7은 v6의 textColor 대신 contrastColor를 읽는다(모르는 키는 extendedProps로 가서 타입 오류가 안 남).
    contrastColor: item.textColor,
    // 내 일정만 끌 수 있고(ST-46) 길이는 바꾸지 않는다.
    startEditable: !!onEventMove && item.isMine,
    durationEditable: false,
    extendedProps: { item },
  }));

  return (
    <div className={styles.calendar}>
      <FullCalendar
        key={`${view}:${view === 'month' ? date.slice(0, 7) : date}`}
        plugins={PLUGINS}
        initialView={INITIAL_VIEW[view]}
        initialDate={view === 'month' ? `${date.slice(0, 7)}-01` : date}
        allDayText={MESSAGES.ALL_DAY}
        eventAllow={(span, moving) => span.allDay === moving?.allDay}
        eventDrop={(info) =>
          onEventMove?.({
            scheduleId: (info.event.extendedProps.item as CalendarItem).scheduleId,
            isRecurring: (info.event.extendedProps.item as CalendarItem).isRecurring,
            delta: { days: info.delta.days, minutes: Math.round(info.delta.milliseconds / 60_000) },
            revert: info.revert,
          })
        }
        firstDay={0}
        locale={LANG}
        headerToolbar={false}
        height="auto"
        eventDisplay="block"
        dayMaxEvents={view === 'month' ? 3 : false}
        events={events}
        eventClass={(info) => {
          const item = info.event.extendedProps.item as CalendarItem;
          return [
            styles.event,
            item.progressStatus === 'COMPLETED' && styles.done,
            onEventMove && item.isMine && styles.draggable,
          ]
            .filter(Boolean)
            .join(' ');
        }}
        moreLinkClass={styles.more}
        moreLinkContent={(info) => moreCountText(info.num)}
        moreLinkHint={moreHintText}
        moreLinkClick={(info) => {
          onMoreClick(formatDate(info.date));
          return 'dayGridMonth'; // void면 라이브러리 팝오버가 열린다
        }}
        eventClick={(info) =>
          onEventClick((info.event.extendedProps.item as CalendarItem).scheduleId)
        }
        dateClick={(info) => onDateClick(info.dateStr)}
        eventContent={(info) => {
          const item = info.event.extendedProps.item as CalendarItem;
          return (
            <span className={styles.content}>
              {item.icon && (
                <span className={styles.icon} aria-hidden="true">
                  {item.icon}
                </span>
              )}
              {item.startTime && <span className={styles.time}>{item.startTime}</span>}
              <span className={styles.title}>
                {item.sharerName ? `${item.sharerName} ` : ''}
                {item.title}
              </span>
              {item.isRecurring && <span aria-hidden="true">↻</span>}
            </span>
          );
        }}
      />
    </div>
  );
}
