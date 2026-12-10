import { Link } from 'react-router';
import { MESSAGES } from '../lib/labels.ts';
import buttons from '../styles/buttons.module.css';
import styles from './ErrorState.module.css';

export interface ErrorStateProps {
  kind?: 'load' | 'forbidden';
  onRetry?(): void;
  homeHref?: string;
  message?: string; // 기본 문구 대체
}

export function ErrorState({
  kind = 'load',
  onRetry,
  homeHref = '/calendar',
  message,
}: ErrorStateProps) {
  return (
    <div className={styles.state} role="alert">
      {kind === 'forbidden' ? (
        <>
          <p className={styles.message}>{message ?? MESSAGES.FORBIDDEN}</p>
          <Link className={buttons.text} to={homeHref}>
            {MESSAGES.GO_CALENDAR}
          </Link>
        </>
      ) : (
        <>
          <p className={styles.message}>{message ?? MESSAGES.LOAD_FAILED}</p>
          {onRetry && (
            <button type="button" className={buttons.text} onClick={onRetry}>
              {MESSAGES.RETRY}
            </button>
          )}
        </>
      )}
    </div>
  );
}
