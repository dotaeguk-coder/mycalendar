import { useId, useState } from 'react';
import { ApiError } from '../../api/client.ts';
import { ErrorState } from '../../components/ErrorState.tsx';
import { Skeleton } from '../../components/Skeleton.tsx';
import { MESSAGES } from '../../lib/labels.ts';
import { logger } from '../../lib/logger.ts';
import buttons from '../../styles/buttons.module.css';
import form from '../../styles/form.module.css';
import { useCategories } from '../categories/index.ts';
import styles from './ApprovePanel.module.css';

export interface ApprovePanelProps {
  onApprove(sharedCategoryIds: string[]): Promise<void>;
  onCancel(): void;
  initialSelected?: string[];
  submitLabel?: string;
}

// WF-11: 열릴 때 내 카테고리를 조회해 공유할 카테고리를 고른다('기본' 포함).
export function ApprovePanel({
  onApprove,
  onCancel,
  initialSelected = [],
  submitLabel = MESSAGES.APPROVE,
}: ApprovePanelProps) {
  const { status, categories, reload } = useCategories();
  const [selected, setSelected] = useState<string[]>(initialSelected);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const errId = useId();

  const submit = async () => {
    if (selected.length === 0) {
      logger.debug('approve validation failed');
      setError(MESSAGES.SHARE_CATEGORY_REQUIRED);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onApprove(selected);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : MESSAGES.UNKNOWN_ERROR);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.panel}>
      {status === 'loading' && <Skeleton lines={2} />}
      {status === 'error' && <ErrorState onRetry={reload} />}
      {status === 'ready' && (
        <fieldset className={styles.group} aria-describedby={error ? errId : undefined}>
          <legend className={styles.legend}>{MESSAGES.APPROVE_CATEGORIES}</legend>
          {categories
            .filter((c) => c.isMine)
            .map((c) => (
              <label key={c.id} className={styles.option}>
                <input
                  type="checkbox"
                  className={styles.check}
                  checked={selected.includes(c.id)}
                  disabled={busy}
                  aria-invalid={error ? 'true' : undefined}
                  onChange={(e) =>
                    setSelected((ids) =>
                      e.target.checked ? [...ids, c.id] : ids.filter((id) => id !== c.id),
                    )
                  }
                />
                {c.name}
              </label>
            ))}
          <p className={form.hint}>{MESSAGES.APPROVE_NOTICE}</p>
          {error && (
            <p id={errId} className={form.error}>
              {error}
            </p>
          )}
        </fieldset>
      )}
      <div className={styles.actions}>
        <button type="button" className={buttons.outlined} disabled={busy} onClick={onCancel}>
          {MESSAGES.CANCEL}
        </button>
        <button
          type="button"
          className={buttons.primary}
          disabled={busy || status !== 'ready'}
          onClick={() => void submit()}
        >
          {submitLabel}
        </button>
      </div>
    </div>
  );
}
