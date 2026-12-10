import { useEffect, useId, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useOutletContext } from 'react-router';
import { ApiError } from '../api/client.ts';
import {
  approveShareRequest,
  cancelShareRequest,
  createShareRequest,
  rejectShareRequest,
  stopSharing,
  unsubscribe,
  updateSharedCategories,
} from '../api/shareRequests.ts';
import type { ShareRequest, ShareRequestCreateRequest } from '../api/types.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { ErrorState } from '../components/ErrorState.tsx';
import { Skeleton } from '../components/Skeleton.tsx';
import { useToast } from '../components/Toast.tsx';
import {
  ApprovePanel,
  ShareRequestForm,
  counterpartLabel,
  groupShareRequests,
  useShareRequests,
} from '../features/sharing/index.ts';
import type { SharingOutletContext } from '../features/sharing/index.ts';
import { MESSAGES, SHARE_REQUEST_STATUS_LABEL } from '../lib/labels.ts';
import { logger } from '../lib/logger.ts';
import { sharerColorVar } from '../lib/sharerColor.ts';
import buttons from '../styles/buttons.module.css';
import styles from './SharingPage.module.css';

type SectionKey = 'sent' | 'received' | 'sharing' | 'subscribed';
type ConfirmKind = 'reject' | 'stop' | 'unsubscribe' | 'cancel';

const CONFIRM: Record<ConfirmKind, { title: string; description?: string; label: string }> = {
  cancel: { title: MESSAGES.CANCEL_REQUEST_TITLE, label: MESSAGES.CANCEL_REQUEST },
  reject: { title: MESSAGES.REJECT_TITLE, label: MESSAGES.REJECT },
  stop: {
    title: MESSAGES.STOP_TITLE,
    description: MESSAGES.STOP_DESC,
    label: MESSAGES.STOP_SHARING,
  },
  unsubscribe: {
    title: MESSAGES.UNSUBSCRIBE_TITLE,
    description: MESSAGES.UNSUBSCRIBE_DESC,
    label: MESSAGES.UNSUBSCRIBE,
  },
};

interface SectionProps {
  title: string;
  count: number;
  open: boolean;
  onToggle(): void;
  children: ReactNode;
}

function Section({ title, count, open, onToggle, children }: SectionProps) {
  const headId = useId();
  const bodyId = useId();
  const name = `${title} (${count})`;
  return (
    <section className={styles.section} aria-labelledby={headId}>
      <h2 id={headId} className={styles.heading}>
        <button
          type="button"
          className={styles.headingButton}
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={onToggle}
        >
          {name}
        </button>
      </h2>
      <div id={bodyId} className={styles.body} data-open={open ? 'true' : undefined}>
        {children}
      </div>
    </section>
  );
}

export function SharingPage() {
  const { status, requests, reload } = useShareRequests();
  const { showToast } = useToast();
  const outlet = useOutletContext<SharingOutletContext | undefined>();
  const [openState, setOpenState] = useState<Partial<Record<SectionKey, boolean>>>({});
  // 요청 폼: null이면 닫힘, 문자열이면 열림(다시 요청이면 아이디가 채워진다)
  const [formLoginId, setFormLoginId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: ConfirmKind; target: ShareRequest } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const grouped = useMemo(() => groupShareRequests(requests), [requests]);
  const receivedCount = grouped.received.length;
  const reportReceivedCount = outlet?.reportReceivedCount;

  useEffect(() => {
    if (status === 'ready') reportReceivedCount?.(receivedCount);
  }, [status, requests, receivedCount, reportReceivedCount]);

  if (status === 'loading') {
    return (
      <section className={styles.page}>
        <h1 className={styles.title}>{MESSAGES.MENU_SHARING}</h1>
        <Skeleton />
      </section>
    );
  }
  if (status === 'error') {
    return (
      <section className={styles.page}>
        <h1 className={styles.title}>{MESSAGES.MENU_SHARING}</h1>
        <ErrorState onRetry={reload} />
      </section>
    );
  }

  const defaults: Record<SectionKey, boolean> = {
    sent: true,
    received: receivedCount > 0,
    sharing: false,
    subscribed: false,
  };
  const isOpen = (k: SectionKey) => openState[k] ?? defaults[k];
  const toggle = (k: SectionKey) => setOpenState((s) => ({ ...s, [k]: !(s[k] ?? defaults[k]) }));

  const fail = (action: string, err: unknown): string => {
    const apiErr = err instanceof ApiError ? err : null;
    logger.warn('share request action failed', {
      action,
      status: apiErr?.status,
      code: apiErr?.code,
    });
    return apiErr?.message ?? MESSAGES.UNKNOWN_ERROR;
  };

  const onCreate = async (input: ShareRequestCreateRequest) => {
    await createShareRequest(input);
    showToast(MESSAGES.SHARE_REQUEST_SENT);
    setFormLoginId(null);
    reload();
  };

  // 승인·카테고리 변경 공통: 404/409는 패널을 닫고 배너 + 재조회, 그 밖의 오류는 패널이 인라인으로 표시한다.
  const runPanelAction = async (
    r: ShareRequest,
    action: string,
    call: () => Promise<unknown>,
    toast: string,
    close: () => void,
  ) => {
    setBusyId(r.id);
    setActionError(null);
    try {
      await call();
      showToast(toast);
      close();
      reload();
    } catch (err) {
      const message = fail(action, err);
      const gone =
        err instanceof ApiError &&
        (err.code === 'SHARE_REQUEST_NOT_FOUND' || err.code === 'SHARE_REQUEST_INVALID_STATE');
      if (!gone) throw err;
      setActionError(message);
      close();
      reload();
    } finally {
      setBusyId(null);
    }
  };
  const onApprove = (r: ShareRequest, ids: string[]) =>
    runPanelAction(
      r,
      'approve',
      () => approveShareRequest(r.id, ids),
      MESSAGES.SHARE_APPROVED,
      () => setApprovingId(null),
    );
  const onUpdateCategories = (r: ShareRequest, ids: string[]) =>
    runPanelAction(
      r,
      'update-categories',
      () => updateSharedCategories(r.id, ids),
      MESSAGES.SHARED_CATEGORIES_UPDATED,
      () => setEditingId(null),
    );

  const onConfirm = async () => {
    if (!confirm) return;
    const { kind, target } = confirm;
    setConfirm(null);
    setBusyId(target.id);
    setActionError(null);
    try {
      if (kind === 'cancel') {
        await cancelShareRequest(target.id);
        showToast(MESSAGES.SHARE_CANCELED);
      } else if (kind === 'reject') {
        await rejectShareRequest(target.id);
        showToast(MESSAGES.SHARE_REJECTED);
      } else if (kind === 'stop') {
        await stopSharing(target.id);
        showToast(MESSAGES.SHARE_STOPPED);
      } else {
        await unsubscribe(target.id);
        showToast(MESSAGES.SHARE_UNSUBSCRIBED);
      }
    } catch (err) {
      setActionError(fail(kind, err));
    } finally {
      setBusyId(null);
      reload();
    }
  };

  const subscribedIds = grouped.subscribed.map((r) => r.counterpart.id);
  const chips = (r: ShareRequest) => (
    <ul className={styles.chips} aria-label={MESSAGES.SHARED_CATEGORIES}>
      {r.sharedCategories.map((c) => (
        <li key={c.id} className={styles.chip}>
          {c.name}
        </li>
      ))}
    </ul>
  );

  return (
    <section className={styles.page}>
      <h1 className={styles.title}>{MESSAGES.MENU_SHARING}</h1>
      {actionError && (
        <p className={styles.error} role="alert">
          {actionError}
        </p>
      )}
      <div className={styles.grid}>
        <Section
          title={MESSAGES.SECTION_SENT}
          count={grouped.sent.length}
          open={isOpen('sent')}
          onToggle={() => toggle('sent')}
        >
          {formLoginId !== null ? (
            <ShareRequestForm
              key={formLoginId}
              initialLoginId={formLoginId}
              onSubmit={onCreate}
              onCancel={() => setFormLoginId(null)}
            />
          ) : (
            <button type="button" className={buttons.outlined} onClick={() => setFormLoginId('')}>
              <span aria-hidden="true">+ </span>
              {MESSAGES.SHARE_REQUEST_OPEN}
            </button>
          )}
          {grouped.sent.length === 0 ? (
            <p className={styles.empty}>{MESSAGES.EMPTY_SENT}</p>
          ) : (
            <ul className={styles.list}>
              {grouped.sent.map((r) => {
                const label = counterpartLabel(r.counterpart);
                return (
                  <li key={r.id} className={styles.row}>
                    <span className={styles.label}>{label}</span>
                    <span className={styles.message}>{r.message}</span>
                    <span className={styles.status} data-status={r.status}>
                      {SHARE_REQUEST_STATUS_LABEL[r.status]}
                    </span>
                    {r.status === 'REQUESTED' && (
                      <button
                        type="button"
                        className={buttons.outlined}
                        aria-label={`${label} ${MESSAGES.CANCEL_REQUEST}`}
                        disabled={busyId === r.id}
                        onClick={() => setConfirm({ kind: 'cancel', target: r })}
                      >
                        {MESSAGES.CANCEL_REQUEST}
                      </button>
                    )}
                    {(r.status === 'REJECTED' || r.status === 'CANCELED') && (
                      <button
                        type="button"
                        className={buttons.outlined}
                        aria-label={`${label} ${MESSAGES.REREQUEST}`}
                        onClick={() => setFormLoginId(r.counterpart.loginId)}
                      >
                        {MESSAGES.REREQUEST}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
        <Section
          title={MESSAGES.SECTION_RECEIVED}
          count={receivedCount}
          open={isOpen('received')}
          onToggle={() => toggle('received')}
        >
          {receivedCount === 0 ? (
            <p className={styles.empty}>{MESSAGES.EMPTY_RECEIVED}</p>
          ) : (
            <ul className={styles.list}>
              {grouped.received.map((r) => {
                const label = counterpartLabel(r.counterpart);
                return (
                  <li key={r.id} className={styles.row}>
                    <span className={styles.label}>{label}</span>
                    <span className={styles.fullMessage}>{r.message}</span>
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={buttons.outlined}
                        aria-label={`${label} ${MESSAGES.REQUEST_APPROVE}`}
                        aria-expanded={approvingId === r.id}
                        disabled={busyId === r.id}
                        onClick={() => setApprovingId(approvingId === r.id ? null : r.id)}
                      >
                        {MESSAGES.APPROVE}
                      </button>
                      <button
                        type="button"
                        className={buttons.outlined}
                        aria-label={`${label} ${MESSAGES.REQUEST_REJECT}`}
                        disabled={busyId === r.id}
                        onClick={() => setConfirm({ kind: 'reject', target: r })}
                      >
                        {MESSAGES.REJECT}
                      </button>
                    </div>
                    {approvingId === r.id && (
                      <ApprovePanel
                        onApprove={(ids) => onApprove(r, ids)}
                        onCancel={() => setApprovingId(null)}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
        <Section
          title={MESSAGES.SECTION_SHARING}
          count={grouped.sharing.length}
          open={isOpen('sharing')}
          onToggle={() => toggle('sharing')}
        >
          {grouped.sharing.length === 0 ? (
            <p className={styles.empty}>{MESSAGES.EMPTY_SHARING}</p>
          ) : (
            <ul className={styles.list}>
              {grouped.sharing.map((r) => {
                const label = counterpartLabel(r.counterpart);
                return (
                  <li key={r.id} className={styles.row}>
                    <span className={styles.label}>{label}</span>
                    {chips(r)}
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={buttons.outlined}
                        aria-label={`${label} ${MESSAGES.CHANGE_CATEGORIES}`}
                        aria-expanded={editingId === r.id}
                        disabled={busyId === r.id}
                        onClick={() => setEditingId(editingId === r.id ? null : r.id)}
                      >
                        {MESSAGES.CHANGE_CATEGORIES}
                      </button>
                      <button
                        type="button"
                        className={buttons.danger}
                        aria-label={`${label} ${MESSAGES.STOP_SHARING}`}
                        disabled={busyId === r.id}
                        onClick={() => setConfirm({ kind: 'stop', target: r })}
                      >
                        {MESSAGES.STOP_SHARING}
                      </button>
                    </div>
                    {editingId === r.id && (
                      <ApprovePanel
                        initialSelected={r.sharedCategories.map((c) => c.id)}
                        submitLabel={MESSAGES.SAVE}
                        onApprove={(ids) => onUpdateCategories(r, ids)}
                        onCancel={() => setEditingId(null)}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
        <Section
          title={MESSAGES.SECTION_SUBSCRIBED}
          count={grouped.subscribed.length}
          open={isOpen('subscribed')}
          onToggle={() => toggle('subscribed')}
        >
          {grouped.subscribed.length === 0 ? (
            <p className={styles.empty}>{MESSAGES.EMPTY_SUBSCRIBED}</p>
          ) : (
            <ul className={styles.list}>
              {grouped.subscribed.map((r) => {
                const label = counterpartLabel(r.counterpart);
                return (
                  <li key={r.id} className={styles.row}>
                    <span className={styles.label}>
                      <span className={styles.sharerChip}>
                        <span
                          className={styles.dot}
                          data-testid="sharer-dot"
                          style={{ background: sharerColorVar(r.counterpart.id, subscribedIds) }}
                        />
                        {label}
                      </span>
                    </span>
                    {chips(r)}
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={buttons.danger}
                        aria-label={`${label} ${MESSAGES.UNSUBSCRIBE}`}
                        disabled={busyId === r.id}
                        onClick={() => setConfirm({ kind: 'unsubscribe', target: r })}
                      >
                        {MESSAGES.UNSUBSCRIBE}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>
      <ConfirmDialog
        open={confirm !== null}
        title={confirm ? CONFIRM[confirm.kind].title : ''}
        description={confirm ? CONFIRM[confirm.kind].description : undefined}
        confirmLabel={confirm ? CONFIRM[confirm.kind].label : ''}
        danger
        onConfirm={() => void onConfirm()}
        onCancel={() => setConfirm(null)}
      />
    </section>
  );
}
