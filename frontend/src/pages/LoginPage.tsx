import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { ApiError } from '../api/client.ts';
import { LanguageSelect } from '../components/LanguageSelect.tsx';
import { useAuth } from '../features/auth/index.ts';
import { MESSAGES } from '../lib/labels.ts';
import { logger } from '../lib/logger.ts';
import buttons from '../styles/buttons.module.css';
import styles from './LoginPage.module.css';

interface LoginLocationState {
  from?: string;
  notice?: boolean;
}

export function LoginPage() {
  const { status, login } = useAuth();
  const navigate = useNavigate();
  const state = (useLocation().state ?? {}) as LoginLocationState;
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === 'authenticated' && !submitting) return <Navigate to="/calendar" replace />;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login({ loginId, password });
      navigate(state.from ?? '/calendar', { replace: true });
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      logger.warn('login failed', { status: apiErr?.status, code: apiErr?.code });
      setError(err instanceof ApiError ? err.message : MESSAGES.UNKNOWN_ERROR);
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.page}>
      <form className={styles.card} onSubmit={onSubmit} noValidate>
        <h1 className={styles.logo}>{MESSAGES.LOGIN_TITLE}</h1>
        {state.notice && (
          <p className={styles.notice} role="status">
            {MESSAGES.SESSION_EXPIRED}
          </p>
        )}
        <label className={styles.field}>
          <span>{MESSAGES.LOGIN_ID}</span>
          <input
            className={styles.input}
            name="loginId"
            autoComplete="username"
            autoCapitalize="none"
            value={loginId}
            onChange={(e) => setLoginId(e.target.value)}
            required
          />
        </label>
        <label className={styles.field}>
          <span>{MESSAGES.PASSWORD}</span>
          <input
            className={styles.input}
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <button type="submit" className={buttons.primary} disabled={submitting}>
          {submitting ? MESSAGES.LOGGING_IN : MESSAGES.LOGIN}
        </button>
        <p className={styles.footer}>
          {MESSAGES.NO_ACCOUNT} <Link to="/signup">{MESSAGES.SIGNUP}</Link>
        </p>
        <LanguageSelect />
      </form>
    </div>
  );
}
