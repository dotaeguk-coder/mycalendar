import { useId, useRef, useState } from 'react';
import { ApiError } from '../../api/client.ts';
import type { ShareRequestCreateRequest } from '../../api/types.ts';
import { MESSAGES } from '../../lib/labels.ts';
import { logger } from '../../lib/logger.ts';
import buttons from '../../styles/buttons.module.css';
import form from '../../styles/form.module.css';
import styles from './ShareRequestForm.module.css';

export const MESSAGE_MAX = 200;
const LOGIN_ID_CODES = ['SHARE_REQUEST_SELF', 'USER_NOT_FOUND', 'SHARE_REQUEST_DUPLICATE'];

type Errors = { loginId?: string; message?: string };
const length = (v: string) => [...v].length; // 코드 포인트 기준(BR-15b)

export interface ShareRequestFormProps {
  onSubmit(input: ShareRequestCreateRequest): Promise<void>;
  onCancel(): void;
  initialLoginId?: string; // 다시 요청: 아이디를 채워서 연다
}

export function ShareRequestForm({
  onSubmit,
  onCancel,
  initialLoginId = '',
}: ShareRequestFormProps) {
  const [loginId, setLoginId] = useState(initialLoginId);
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const pasting = useRef(false);
  const loginRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const uid = useId();
  const titleId = `${uid}-title`;
  const loginHintId = `${uid}-login-hint`;
  const loginErrId = `${uid}-login-err`;
  const counterId = `${uid}-counter`;
  const messageErrId = `${uid}-message-err`;
  const count = length(message);

  const onMessageChange = (value: string) => {
    const next = length(value);
    const wasPaste = pasting.current;
    pasting.current = false;
    // 타이핑으로 200자를 넘기는 변경은 막고, 붙여넣기는 받아서 오류로 알린다.
    if (next > MESSAGE_MAX && !wasPaste && next > count) return;
    setMessage(value);
    if (next > MESSAGE_MAX) setErrors((e) => ({ ...e, message: MESSAGES.SHARE_MESSAGE_TOO_LONG }));
    else setErrors((e) => ({ ...e, message: undefined }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const id = loginId.trim();
    const found: Errors = {};
    if (!id) found.loginId = MESSAGES.SHARE_LOGIN_ID_REQUIRED;
    if (!/\S/u.test(message)) found.message = MESSAGES.SHARE_MESSAGE_REQUIRED;
    else if (count > MESSAGE_MAX) found.message = MESSAGES.SHARE_MESSAGE_TOO_LONG;
    setBanner(null);
    setErrors(found);
    if (found.loginId || found.message) {
      logger.debug('share request validation failed', { fields: Object.keys(found) });
      (found.loginId ? loginRef : messageRef).current?.focus();
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({ loginId: id, message });
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      logger.warn('share request create failed', { status: apiErr?.status, code: apiErr?.code });
      if (apiErr && LOGIN_ID_CODES.includes(apiErr.code)) setErrors({ loginId: apiErr.message });
      else if (
        apiErr?.code === 'VALIDATION_ERROR' &&
        [MESSAGES.SHARE_MESSAGE_REQUIRED, MESSAGES.SHARE_MESSAGE_TOO_LONG].some(
          (m) => m === apiErr.message,
        )
      ) {
        setErrors({ message: apiErr.message });
      } else setBanner(apiErr?.message ?? MESSAGES.UNKNOWN_ERROR);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className={styles.form} aria-labelledby={titleId} noValidate onSubmit={submit}>
      <h3 id={titleId} className={styles.title}>
        {MESSAGES.SHARE_REQUEST_OPEN}
      </h3>
      {banner && (
        <p className={form.error} role="alert">
          {banner}
        </p>
      )}
      <div className={form.field}>
        <label htmlFor={`${uid}-login`}>{MESSAGES.SHARE_LOGIN_ID}</label>
        <input
          id={`${uid}-login`}
          ref={loginRef}
          className={form.input}
          value={loginId}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={errors.loginId ? 'true' : undefined}
          aria-describedby={errors.loginId ? `${loginErrId} ${loginHintId}` : loginHintId}
          onChange={(e) => {
            setLoginId(e.target.value);
            setErrors((e) => ({ ...e, loginId: undefined }));
          }}
        />
        <span id={loginHintId} className={form.hint}>
          {MESSAGES.SHARE_LOGIN_ID_HINT}
        </span>
        {errors.loginId && (
          <span id={loginErrId} className={form.error}>
            {errors.loginId}
          </span>
        )}
      </div>
      <div className={form.field}>
        <label htmlFor={`${uid}-message`}>{MESSAGES.SHARE_MESSAGE}</label>
        <textarea
          id={`${uid}-message`}
          ref={messageRef}
          className={form.input}
          value={message}
          aria-invalid={errors.message ? 'true' : undefined}
          aria-describedby={errors.message ? `${messageErrId} ${counterId}` : counterId}
          onPaste={() => {
            pasting.current = true;
          }}
          onChange={(e) => onMessageChange(e.target.value)}
        />
        <span
          id={counterId}
          className={`${form.counter} ${styles.counter}`}
          data-limit={count >= MESSAGE_MAX ? 'true' : undefined}
        >
          {count}/{MESSAGE_MAX}
        </span>
        {errors.message && (
          <span id={messageErrId} className={form.error}>
            {errors.message}
          </span>
        )}
      </div>
      <div className={styles.actions}>
        <button type="button" className={buttons.outlined} onClick={onCancel}>
          {MESSAGES.CANCEL}
        </button>
        <button type="submit" className={buttons.primary} disabled={submitting}>
          {submitting ? MESSAGES.SHARE_SENDING : MESSAGES.SHARE_SEND}
        </button>
      </div>
    </form>
  );
}
