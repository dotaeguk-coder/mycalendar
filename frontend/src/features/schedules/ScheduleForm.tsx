import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError } from '../../api/client.ts';
import type {
  Category,
  RecurrenceFrequency,
  Schedule,
  ScheduleCreateRequest,
} from '../../api/types.ts';
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx';
import { MESSAGES, RECURRENCE_FREQUENCY_LABEL } from '../../lib/labels.ts';
import { logger } from '../../lib/logger.ts';
import buttons from '../../styles/buttons.module.css';
import form from '../../styles/form.module.css';
import sheet from '../../styles/sheet.module.css';
import styles from './ScheduleForm.module.css';

const TITLE_MAX = 100;
const MEMO_MAX = 2000;

type Slot = 'title' | 'startDate' | 'endDate' | 'until' | 'memo' | 'categoryId';
const SLOT_ORDER: Slot[] = ['title', 'startDate', 'endDate', 'until', 'memo', 'categoryId'];
type Errors = Partial<Record<Slot, string>>;

interface Values {
  title: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  isAllDay: boolean;
  categoryId: string;
  frequency: '' | RecurrenceFrequency;
  untilMode: 'forever' | 'until';
  until: string;
  memo: string;
}

// 서버 400 문구 -> 표시할 필드. 대응표에 없으면 상단 배너로 보낸다.
const SERVER_SLOT: Record<string, Slot> = {
  [MESSAGES.TITLE_REQUIRED]: 'title',
  [MESSAGES.TITLE_TOO_LONG]: 'title',
  [MESSAGES.END_BEFORE_START]: 'endDate',
  [MESSAGES.TIME_PAIR_REQUIRED]: 'endDate',
  [MESSAGES.TIME_INVALID]: 'endDate',
  [MESSAGES.DATE_INVALID]: 'endDate',
  [MESSAGES.UNTIL_BEFORE_START]: 'until',
  [MESSAGES.MEMO_TOO_LONG]: 'memo',
};

export interface ScheduleFormProps {
  schedule?: Schedule;
  initialDate: string;
  categories: Category[]; // isMine만
  onSubmit(body: ScheduleCreateRequest): Promise<void>;
  onClose(): void;
  onDelete?(): void;
}

function initialValues(schedule: Schedule | undefined, date: string, cats: Category[]): Values {
  if (!schedule) {
    return {
      title: '',
      startDate: date,
      startTime: '',
      endDate: date,
      endTime: '',
      isAllDay: false,
      categoryId: (cats.find((c) => c.isDefault) ?? cats[0])?.id ?? '',
      frequency: '',
      untilMode: 'forever',
      until: '',
      memo: '',
    };
  }
  const r = schedule.recurrence;
  return {
    title: schedule.title,
    startDate: schedule.startDate,
    startTime: schedule.startTime ?? '',
    endDate: schedule.endDate,
    endTime: schedule.endTime ?? '',
    isAllDay: schedule.isAllDay,
    categoryId: schedule.category.id,
    frequency: r?.frequency ?? '',
    untilMode: r?.until ? 'until' : 'forever',
    until: r?.until ?? '',
    memo: schedule.memo ?? '',
  };
}

// 길이·형식·필수만 확인한다. 기간 선후 관계(BR-07)는 서버가 판정한다.
function validate(v: Values): Errors {
  const e: Errors = {};
  const title = v.title.trim();
  if (title.length === 0) e.title = MESSAGES.TITLE_REQUIRED;
  else if (title.length > TITLE_MAX) e.title = MESSAGES.TITLE_TOO_LONG;
  if (!v.startDate) e.startDate = MESSAGES.DATE_REQUIRED;
  if (!v.endDate) e.endDate = MESSAGES.DATE_REQUIRED;
  if (v.frequency && v.untilMode === 'until' && !v.until) e.until = MESSAGES.UNTIL_REQUIRED;
  if (v.memo.length > MEMO_MAX) e.memo = MESSAGES.MEMO_TOO_LONG;
  return e;
}

function toRequest(v: Values): ScheduleCreateRequest {
  const allDay = v.isAllDay || (!v.startTime && !v.endTime);
  return {
    title: v.title.trim(),
    startDate: v.startDate,
    endDate: v.endDate,
    isAllDay: allDay,
    startTime: allDay ? null : v.startTime || null,
    endTime: allDay ? null : v.endTime || null,
    memo: v.memo === '' ? null : v.memo,
    categoryId: v.categoryId || null,
    recurrence: v.frequency
      ? { frequency: v.frequency, until: v.untilMode === 'until' ? v.until : null }
      : null,
  };
}

export function ScheduleForm({
  schedule,
  initialDate,
  categories,
  onSubmit,
  onClose,
  onDelete,
}: ScheduleFormProps) {
  const id = useId();
  const [initial] = useState(() =>
    JSON.stringify(initialValues(schedule, initialDate, categories)),
  );
  const [values, setValues] = useState<Values>(() => JSON.parse(initial) as Values);
  const [errors, setErrors] = useState<Errors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const refs = useRef<Partial<Record<Slot, HTMLElement | null>>>({});
  const dirty = JSON.stringify(values) !== initial;
  const mode = schedule ? 'edit' : 'create';

  useEffect(() => {
    if (!dirty) return;
    // 저장·삭제·나가기로 주소가 바뀐 뒤 화면 전환이 끝나기 전의 틈에는 확인하지 않는다.
    const formUrl = window.location.href;
    const warn = (e: BeforeUnloadEvent) => {
      if (window.location.href === formUrl) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const set = <K extends keyof Values>(key: K, value: Values[K]) =>
    setValues((s) => ({ ...s, [key]: value }));
  const reg = (slot: Slot) => (el: HTMLElement | null) => {
    refs.current[slot] = el;
  };
  const invalidProps = (slot: Slot, extraDescribedBy?: string) => {
    const describedBy = [extraDescribedBy, errors[slot] && `${id}-${slot}-error`]
      .filter(Boolean)
      .join(' ');
    return {
      ref: reg(slot),
      'aria-invalid': errors[slot] ? (true as const) : undefined,
      'aria-describedby': describedBy || undefined,
    };
  };
  const errorText = (slot: Slot) =>
    errors[slot] && (
      <p id={`${id}-${slot}-error`} className={form.error}>
        {errors[slot]}
      </p>
    );

  const requestClose = () => (dirty ? setLeaveOpen(true) : onClose());

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    setBanner(null);
    const found = validate(values);
    setErrors(found);
    const invalid = SLOT_ORDER.filter((s) => found[s]);
    if (invalid.length > 0) {
      logger.debug('schedule validation failed', { fields: invalid });
      refs.current[invalid[0]]?.focus();
      return;
    }
    setSaving(true);
    try {
      await onSubmit(toRequest(values));
    } catch (err) {
      if (!(err instanceof ApiError)) {
        setBanner(MESSAGES.UNKNOWN_ERROR);
        return;
      }
      const slot: Slot | undefined =
        err.code === 'VALIDATION_ERROR'
          ? SERVER_SLOT[err.message]
          : err.code === 'CATEGORY_NOT_FOUND'
            ? 'categoryId'
            : undefined;
      logger.warn('schedule save failed', {
        mode,
        status: err.status,
        code: err.code,
        field: slot,
      });
      if (slot) {
        setErrors({ [slot]: err.message });
        refs.current[slot]?.focus();
      } else {
        setBanner(err.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const titleId = `${id}-title`;
  return (
    <>
      <form className={sheet.sheet} onSubmit={submit} noValidate>
        <header className={sheet.header}>
          <h1 className={sheet.title}>
            {schedule ? MESSAGES.SCHEDULE_EDIT : MESSAGES.SCHEDULE_NEW}
          </h1>
          <button
            type="button"
            className={buttons.icon}
            aria-label={MESSAGES.CLOSE}
            onClick={requestClose}
          >
            <span aria-hidden="true">✕</span>
          </button>
        </header>
        <div className={sheet.body}>
          {banner && (
            <p className={sheet.error} role="alert">
              {banner}
            </p>
          )}
          {schedule?.recurrence && <p className={sheet.notice}>{MESSAGES.RECURRING_EDIT_NOTICE}</p>}

          <div className={form.field}>
            <label htmlFor={titleId} className={styles.required}>
              {MESSAGES.TITLE}
            </label>
            <input
              {...invalidProps('title', `${id}-title-counter`)}
              id={titleId}
              className={form.input}
              value={values.title}
              aria-required="true"
              autoComplete="off"
              onChange={(e) => set('title', e.target.value)}
            />
            <p id={`${id}-title-counter`} className={form.counter}>
              {values.title.length}/{TITLE_MAX}
            </p>
            {errorText('title')}
          </div>

          <div className={styles.pair}>
            <div className={form.field}>
              <label htmlFor={`${id}-startDate`}>{MESSAGES.START_DATE}</label>
              <input
                {...invalidProps('startDate')}
                id={`${id}-startDate`}
                type="date"
                className={form.input}
                value={values.startDate}
                onChange={(e) => set('startDate', e.target.value)}
              />
              {errorText('startDate')}
            </div>
            <div className={form.field}>
              <label htmlFor={`${id}-startTime`}>{MESSAGES.START_TIME}</label>
              <input
                id={`${id}-startTime`}
                type="time"
                className={form.input}
                value={values.startTime}
                disabled={values.isAllDay}
                onChange={(e) => set('startTime', e.target.value)}
              />
            </div>
            <div className={form.field}>
              <label htmlFor={`${id}-endDate`}>{MESSAGES.END_DATE}</label>
              <input
                {...invalidProps('endDate')}
                id={`${id}-endDate`}
                type="date"
                className={form.input}
                value={values.endDate}
                onChange={(e) => set('endDate', e.target.value)}
              />
              {errorText('endDate')}
            </div>
            <div className={form.field}>
              <label htmlFor={`${id}-endTime`}>{MESSAGES.END_TIME}</label>
              <input
                id={`${id}-endTime`}
                type="time"
                className={form.input}
                value={values.endTime}
                disabled={values.isAllDay}
                onChange={(e) => set('endTime', e.target.value)}
              />
            </div>
          </div>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={values.isAllDay}
              onChange={(e) => set('isAllDay', e.target.checked)}
            />
            {MESSAGES.ALL_DAY}
          </label>

          <div className={form.field}>
            <label htmlFor={`${id}-categoryId`}>{MESSAGES.CATEGORY}</label>
            <select
              {...invalidProps('categoryId')}
              id={`${id}-categoryId`}
              className={form.input}
              value={values.categoryId}
              onChange={(e) => set('categoryId', e.target.value)}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {errorText('categoryId')}
          </div>

          <div className={form.field}>
            <label htmlFor={`${id}-frequency`}>{MESSAGES.RECURRENCE}</label>
            <select
              id={`${id}-frequency`}
              className={form.input}
              value={values.frequency}
              onChange={(e) => set('frequency', e.target.value as Values['frequency'])}
            >
              <option value="">{MESSAGES.RECURRENCE_NONE}</option>
              {(Object.keys(RECURRENCE_FREQUENCY_LABEL) as RecurrenceFrequency[]).map((f) => (
                <option key={f} value={f}>
                  {RECURRENCE_FREQUENCY_LABEL[f]}
                </option>
              ))}
            </select>
          </div>

          {values.frequency && (
            <fieldset className={`${form.field} ${styles.fieldset}`}>
              <legend>{MESSAGES.END_CONDITION}</legend>
              <div className={styles.radios}>
                <label className={styles.check}>
                  <input
                    type="radio"
                    name={`${id}-untilMode`}
                    checked={values.untilMode === 'forever'}
                    onChange={() => set('untilMode', 'forever')}
                  />
                  {MESSAGES.RECURRENCE_FOREVER}
                </label>
                <label className={styles.check}>
                  <input
                    type="radio"
                    name={`${id}-untilMode`}
                    checked={values.untilMode === 'until'}
                    onChange={() => set('untilMode', 'until')}
                  />
                  {MESSAGES.RECURRENCE_UNTIL_OPTION}
                </label>
              </div>
              {values.untilMode === 'until' && (
                <>
                  <label htmlFor={`${id}-until`} className={styles.visuallyHidden}>
                    {MESSAGES.UNTIL}
                  </label>
                  <input
                    {...invalidProps('until')}
                    id={`${id}-until`}
                    type="date"
                    className={form.input}
                    value={values.until}
                    onChange={(e) => set('until', e.target.value)}
                  />
                </>
              )}
              {errorText('until')}
            </fieldset>
          )}

          <div className={form.field}>
            <label htmlFor={`${id}-memo`}>{MESSAGES.MEMO}</label>
            <textarea
              {...invalidProps('memo')}
              id={`${id}-memo`}
              className={form.input}
              value={values.memo}
              onChange={(e) => set('memo', e.target.value)}
            />
            {errorText('memo')}
          </div>
        </div>
        <footer className={sheet.footer}>
          {schedule && onDelete && (
            <button type="button" className={buttons.danger} onClick={onDelete}>
              {MESSAGES.DELETE}
            </button>
          )}
          <span className={sheet.spacer} />
          <button type="button" className={buttons.outlined} onClick={requestClose}>
            {MESSAGES.CANCEL}
          </button>
          <button type="submit" className={buttons.primary} disabled={saving}>
            {saving ? MESSAGES.SAVING : MESSAGES.SAVE}
          </button>
        </footer>
      </form>
      <ConfirmDialog
        open={leaveOpen}
        title={MESSAGES.LEAVE_TITLE}
        confirmLabel={MESSAGES.LEAVE}
        onConfirm={onClose}
        onCancel={() => setLeaveOpen(false)}
      />
    </>
  );
}
