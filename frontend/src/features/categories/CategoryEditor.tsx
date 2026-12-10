import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError } from '../../api/client.ts';
import { MESSAGES } from '../../lib/labels.ts';
import { logger } from '../../lib/logger.ts';
import buttons from '../../styles/buttons.module.css';
import form from '../../styles/form.module.css';
import styles from './CategoryEditor.module.css';

const NAME_MAX = 20;

export interface CategoryEditorProps {
  label: string; // 추가: 보이는 <label>, 이름 변경(initialName 있음): aria-label
  initialName?: string;
  submitLabel: string;
  onSubmit(name: string): Promise<void>;
  onCancel?(): void;
  autoFocus?: boolean;
}

export function CategoryEditor({
  label,
  initialName,
  submitLabel,
  onSubmit,
  onCancel,
  autoFocus,
}: CategoryEditorProps) {
  const id = useId();
  const [value, setValue] = useState(initialName ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const visibleLabel = initialName === undefined;

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const name = value.trim();
    const invalid =
      name.length === 0
        ? MESSAGES.CATEGORY_NAME_REQUIRED
        : name.length > NAME_MAX
          ? MESSAGES.CATEGORY_NAME_TOO_LONG
          : null;
    setError(invalid);
    if (invalid) {
      logger.debug('category validation failed', { field: 'name' });
      return;
    }
    setBusy(true);
    try {
      await onSubmit(name);
      if (visibleLabel) setValue('');
    } catch (err) {
      if (err instanceof ApiError) {
        logger.warn('category save failed', { status: err.status, code: err.code });
        setError(err.message);
      } else {
        setError(MESSAGES.UNKNOWN_ERROR);
      }
    } finally {
      setBusy(false);
    }
  };

  const describedBy = [`${id}-counter`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <form className={styles.editor} onSubmit={submit} noValidate>
      <div className={form.field}>
        {visibleLabel && <label htmlFor={id}>{label}</label>}
        <div className={styles.row}>
          <input
            id={id}
            className={form.input}
            aria-label={visibleLabel ? undefined : label}
            value={value}
            autoFocus={autoFocus}
            autoComplete="off"
            aria-describedby={describedBy}
            aria-invalid={error ? true : undefined}
            onChange={(e) => setValue(e.target.value)}
          />
          <button type="submit" className={buttons.primary} disabled={busy}>
            {submitLabel}
          </button>
          {onCancel && (
            <button type="button" className={buttons.outlined} onClick={onCancel}>
              {MESSAGES.CANCEL}
            </button>
          )}
        </div>
        <p id={`${id}-counter`} className={form.counter}>
          {value.length}/{NAME_MAX}
        </p>
        {error && (
          <p id={`${id}-error`} className={form.error}>
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
