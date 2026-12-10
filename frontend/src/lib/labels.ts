import { LANG } from './lang.ts';
import type { Lang } from './lang.ts';
import * as en from './labels.en.ts';
import * as ja from './labels.ja.ts';
import * as ko from './labels.ko.ts';

// 언어별 사전은 한국어 사전과 같은 모양이어야 한다(타입으로 강제).
const DICTIONARIES: Record<Lang, typeof ko> = { ko, en, ja };

export const {
  PROGRESS_STATUS_LABEL,
  SHARE_REQUEST_STATUS_LABEL,
  SHARE_ROLE_LABEL,
  RECURRENCE_FREQUENCY_LABEL,
  MESSAGES,
  ERROR_MESSAGES,
  scheduleCountText,
  WEEKDAY_LABEL,
  monthTitle,
  dayTitle,
  CALENDAR_VIEW_LABEL,
  weekTitle,
  dayCellLabel,
  moreCountText,
  moreHintText,
  recurrenceText,
  SCHEDULE_SORT_LABEL,
  SORT_ORDER_LABEL,
  receivedBadgeLabel,
} = DICTIONARIES[LANG];

export function labelOf<T extends string>(map: Record<T, string>, value: string): string {
  return (map as Record<string, string>)[value] ?? value;
}
