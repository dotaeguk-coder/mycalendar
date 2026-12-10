import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { ApiError } from '../api/client.ts';
import { useAuth } from '../features/auth/index.ts';
import { MESSAGES } from '../lib/labels.ts';
import { logger } from '../lib/logger.ts';
import buttons from '../styles/buttons.module.css';
import styles from './LoginPage.module.css';

// FR-01, BR-48 사전 안내용. 최종 판정은 서버(NFR-08)
const LOGIN_ID_PATTERN = /^[A-Za-z0-9]{4,20}$/;
const PASSWORD_MIN = 8;
const DISPLAY_NAME_MAX = 20;

type Field = 'loginId' | 'password' | 'passwordConfirm' | 'displayName';
type FieldErrors = Partial<Record<Field, string>>;

const FIELD_ORDER: Field[] = ['loginId', 'password', 'passwordConfirm', 'displayName'];

export function SignupPage() {
  const { status, signup } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState<Record<Field, string>>({
    loginId: '',
    password: '',
    passwordConfirm: '',
    displayName: '',
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const refs = useRef<Partial<Record<Field, HTMLInputElement | null>>>({});

  if (status === 'authenticated' && !submitting) return <Navigate to="/calendar" replace />;

  const validate = (): FieldErrors => {
    const e: FieldErrors = {};
    if (!LOGIN_ID_PATTERN.test(values.loginId)) e.loginId = MESSAGES.LOGIN_ID_INVALID;
    if (values.password.length < PASSWORD_MIN) e.password = MESSAGES.PASSWORD_TOO_SHORT;
    if (values.passwordConfirm !== values.password) e.passwordConfirm = MESSAGES.PASSWORD_MISMATCH;
    if (values.displayName.length === 0) e.displayName = MESSAGES.DISPLAY_NAME_REQUIRED;
    else if (values.displayName.length > DISPLAY_NAME_MAX)
      e.displayName = MESSAGES.DISPLAY_NAME_TOO_LONG;
    return e;
  };

  const onSubmit = async (ev: FormEvent) => {
    ev.preventDefault();
    setFormError(null);
    const found = validate();
    setErrors(found);
    const invalid = FIELD_ORDER.filter((f) => found[f]);
    if (invalid.length > 0) {
      logger.debug('signup validation failed', { fields: invalid });
      refs.current[invalid[0]]?.focus();
      return;
    }
    setSubmitting(true);
    try {
      await signup({
        loginId: values.loginId,
        password: values.password,
        displayName: values.displayName,
      });
      navigate('/calendar', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        logger.warn('signup failed', { status: err.status, code: err.code });
        if (err.code === 'USER_LOGIN_ID_TAKEN') {
          setErrors({ loginId: err.message });
          refs.current.loginId?.focus();
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError(MESSAGES.UNKNOWN_ERROR);
      }
      setSubmitting(false);
    }
  };

  const renderField = (
    field: Field,
    label: string,
    hint: string | null,
    inputProps: React.InputHTMLAttributes<HTMLInputElement>,
  ) => {
    const id = `signup-${field}`;
    const error = errors[field];
    const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
    return (
      <div className={styles.fieldGroup}>
        <label htmlFor={id}>{label}</label>
        <input
          {...inputProps}
          ref={(el) => {
            refs.current[field] = el;
          }}
          id={id}
          className={styles.input}
          name={field}
          value={values[field]}
          onChange={(e) => setValues((v) => ({ ...v, [field]: e.target.value }))}
          aria-describedby={describedBy || undefined}
          aria-invalid={error ? true : undefined}
        />
        {hint && (
          <p id={`${id}-hint`} className={styles.hint}>
            {hint}
          </p>
        )}
        {error && (
          <p id={`${id}-error`} className={styles.error}>
            {error}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className={styles.page}>
      <form className={styles.card} onSubmit={onSubmit} noValidate>
        <h1 className={styles.logo}>{MESSAGES.SIGNUP}</h1>
        {renderField('loginId', MESSAGES.LOGIN_ID, MESSAGES.HINT_LOGIN_ID, {
          autoComplete: 'username',
          autoCapitalize: 'none',
        })}
        {renderField('password', MESSAGES.PASSWORD, MESSAGES.HINT_PASSWORD, {
          type: 'password',
          autoComplete: 'new-password',
        })}
        {renderField('passwordConfirm', MESSAGES.PASSWORD_CONFIRM, null, {
          type: 'password',
          autoComplete: 'new-password',
        })}
        {renderField('displayName', MESSAGES.DISPLAY_NAME, MESSAGES.HINT_DISPLAY_NAME, {
          autoComplete: 'nickname',
        })}
        {formError && (
          <p className={styles.error} role="alert">
            {formError}
          </p>
        )}
        <button type="submit" className={buttons.primary} disabled={submitting}>
          {submitting ? MESSAGES.SIGNING_UP : MESSAGES.SIGNUP_SUBMIT}
        </button>
        <p className={styles.footer}>
          {MESSAGES.HAS_ACCOUNT} <Link to="/login">{MESSAGES.LOGIN}</Link>
        </p>
      </form>
    </div>
  );
}
