import { useId, useState } from 'react';
import type { Category, ProgressStatus } from '../../api/types.ts';
import { ErrorState } from '../../components/ErrorState.tsx';
import { Skeleton } from '../../components/Skeleton.tsx';
import { MESSAGES, PROGRESS_STATUS_LABEL } from '../../lib/labels.ts';
import { sharerColorVar } from '../../lib/sharerColor.ts';
import buttons from '../../styles/buttons.module.css';
import form from '../../styles/form.module.css';
import { periodQuery, type SharerOption } from './filterOptions.ts';
import styles from './ScheduleFilterPanel.module.css';

export interface ScheduleFilterValue {
  status: ProgressStatus[];
  categoryId: string[];
  sharerId: string[];
  from: string;
  to: string;
}

export interface ScheduleFilterPanelProps {
  status?: ProgressStatus[]; // undefined면 진행 상태 그룹을 숨긴다(캘린더)
  categoryId: string[]; // 체크된 ID
  categories: Category[];
  categoriesStatus: 'loading' | 'error' | 'ready';
  onRetryCategories(): void;
  sharers: SharerOption[];
  sharerId: string[]; // 체크된 공유자 ID
  period?: { from: string; to: string }; // undefined면 기간 그룹을 숨긴다(캘린더). ''는 미지정
  count: number; // 모바일 접힘 버튼의 "필터 (n)"
  onChange(patch: Partial<ScheduleFilterValue>): void;
  onReset(): void;
}

const STATUSES = Object.keys(PROGRESS_STATUS_LABEL) as ProgressStatus[];

const toggled = <T,>(list: T[], value: T, on: boolean): T[] =>
  on ? [...list, value] : list.filter((v) => v !== value);

export function ScheduleFilterPanel({
  status,
  categoryId,
  categories,
  categoriesStatus,
  onRetryCategories,
  sharers,
  sharerId,
  period,
  count,
  onChange,
  onReset,
}: ScheduleFilterPanelProps) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const otherIds = sharers.filter((s) => !s.isMe).map((s) => s.id);
  const periodInvalid =
    period !== undefined &&
    period.from !== '' &&
    period.to !== '' &&
    periodQuery(period.from, period.to) === null;

  return (
    <div className={styles.panel}>
      <button
        type="button"
        className={`${buttons.outlined} ${styles.toggle}`}
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((v) => !v)}
      >
        {count > 0 ? `${MESSAGES.FILTER} (${count})` : MESSAGES.FILTER}
      </button>
      <div id={bodyId} className={styles.body} data-open={open ? 'true' : undefined}>
        {status && (
          <fieldset className={styles.group}>
            <legend className={styles.legend}>{MESSAGES.FILTER_STATUS}</legend>
            {STATUSES.map((s) => (
              <label key={s} className={styles.option}>
                <input
                  type="checkbox"
                  className={styles.check}
                  checked={status.includes(s)}
                  onChange={(e) => onChange({ status: toggled(status, s, e.target.checked) })}
                />
                {PROGRESS_STATUS_LABEL[s]}
              </label>
            ))}
          </fieldset>
        )}
        <fieldset className={styles.group}>
          <legend className={styles.legend}>{MESSAGES.CATEGORY}</legend>
          {categoriesStatus === 'loading' && <Skeleton lines={2} />}
          {categoriesStatus === 'error' && <ErrorState onRetry={onRetryCategories} />}
          {categoriesStatus === 'ready' &&
            categories.map((c) => (
              <label key={c.id} className={styles.option}>
                <input
                  type="checkbox"
                  className={styles.check}
                  checked={categoryId.includes(c.id)}
                  onChange={(e) =>
                    onChange({ categoryId: toggled(categoryId, c.id, e.target.checked) })
                  }
                />
                {c.isMine ? c.name : `${c.name} (${c.owner.displayName})`}
              </label>
            ))}
        </fieldset>
        <fieldset className={styles.group}>
          <legend className={styles.legend}>{MESSAGES.FILTER_SHARER}</legend>
          {sharers.map((o) => (
            <label key={o.id} className={styles.option}>
              <input
                type="checkbox"
                className={styles.check}
                style={{
                  accentColor: o.isMe ? 'var(--ev-me)' : sharerColorVar(o.id, otherIds),
                }}
                checked={sharerId.includes(o.id)}
                onChange={(e) => onChange({ sharerId: toggled(sharerId, o.id, e.target.checked) })}
              />
              {o.label}
            </label>
          ))}
        </fieldset>
        {period && (
          <fieldset className={`${styles.group} ${styles.period}`}>
            <legend className={styles.legend}>{MESSAGES.FILTER_PERIOD}</legend>
            <input
              type="date"
              className={form.input}
              aria-label={MESSAGES.PERIOD_FROM}
              aria-invalid={periodInvalid ? 'true' : undefined}
              value={period.from}
              onChange={(e) => onChange({ from: e.target.value })}
            />
            <input
              type="date"
              className={form.input}
              aria-label={MESSAGES.PERIOD_TO}
              aria-invalid={periodInvalid ? 'true' : undefined}
              value={period.to}
              onChange={(e) => onChange({ to: e.target.value })}
            />
            {periodInvalid && (
              <p className={form.error} role="alert">
                {MESSAGES.PERIOD_INVALID}
              </p>
            )}
          </fieldset>
        )}
        <button type="button" className={buttons.text} onClick={onReset}>
          {MESSAGES.FILTER_RESET}
        </button>
      </div>
    </div>
  );
}
