import { useId, useState } from 'react';
import { useNavigate } from 'react-router';
import { ApiError } from '../api/client.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { LanguageSelect } from '../components/LanguageSelect.tsx';
import { useAuth } from '../features/auth/index.ts';
import { MESSAGES } from '../lib/labels.ts';
import buttons from '../styles/buttons.module.css';
import form from '../styles/form.module.css';
import styles from './AccountPage.module.css';

export function AccountPage() {
  const { user, logout, withdraw } = useAuth();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const dangerId = useId();

  const onLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const close = () => {
    setConfirming(false);
    setTyped('');
  };

  const onWithdraw = async () => {
    setError(null);
    try {
      await withdraw();
      navigate('/login', { replace: true });
    } catch (err) {
      close();
      setError(err instanceof ApiError ? err.message : MESSAGES.UNKNOWN_ERROR);
    }
  };

  return (
    <section className={styles.panel}>
      <h1 className={styles.title}>{MESSAGES.ACCOUNT}</h1>
      <dl className={styles.info}>
        <dt>{MESSAGES.DISPLAY_NAME}</dt>
        <dd>{user?.displayName}</dd>
        <dt>{MESSAGES.LOGIN_ID}</dt>
        <dd>{user?.loginId}</dd>
      </dl>
      <LanguageSelect />
      <button type="button" className={`${buttons.outlined} ${styles.logout}`} onClick={onLogout}>
        {MESSAGES.LOGOUT}
      </button>
      <section className={styles.danger} aria-labelledby={dangerId}>
        <h2 id={dangerId} className={styles.dangerTitle}>
          {MESSAGES.DANGER_ZONE}
        </h2>
        {error && (
          <p className={form.error} role="alert">
            {error}
          </p>
        )}
        <button
          type="button"
          className={`${buttons.danger} ${styles.logout}`}
          onClick={() => setConfirming(true)}
        >
          {MESSAGES.WITHDRAW}
        </button>
      </section>
      <ConfirmDialog
        open={confirming}
        title={MESSAGES.WITHDRAW_TITLE}
        description={MESSAGES.WITHDRAW_DESC}
        confirmLabel={MESSAGES.WITHDRAW_SUBMIT}
        danger
        confirmDisabled={typed !== user?.loginId}
        onConfirm={() => void onWithdraw()}
        onCancel={close}
      >
        <label className={`${form.field} ${styles.confirmField}`}>
          <span>{MESSAGES.WITHDRAW_CONFIRM_LABEL}</span>
          <input
            className={form.input}
            autoComplete="off"
            autoCapitalize="none"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </label>
      </ConfirmDialog>
    </section>
  );
}
