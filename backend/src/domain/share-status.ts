export const SHARE_STATUSES = [
  'REQUESTED',
  'APPROVED',
  'REJECTED',
  'CANCELED',
  'STOPPED',
  'UNSUBSCRIBED',
] as const;
export type ShareStatus = (typeof SHARE_STATUSES)[number];

export const SHARE_ROLES = ['SUBSCRIBER', 'SHARER'] as const;
export type ShareRole = (typeof SHARE_ROLES)[number];

export interface ShareTransition {
  actor: ShareRole;
  from: ShareStatus;
  to: ShareStatus;
}

// 도메인 정의서 6.1 전이 표
export const SHARE_TRANSITIONS = {
  approve: { actor: 'SHARER', from: 'REQUESTED', to: 'APPROVED' },
  reject: { actor: 'SHARER', from: 'REQUESTED', to: 'REJECTED' },
  cancel: { actor: 'SUBSCRIBER', from: 'REQUESTED', to: 'CANCELED' },
  stop: { actor: 'SHARER', from: 'APPROVED', to: 'STOPPED' },
  unsubscribe: { actor: 'SUBSCRIBER', from: 'APPROVED', to: 'UNSUBSCRIBED' },
} as const satisfies Record<string, ShareTransition>;
export type ShareAction = keyof typeof SHARE_TRANSITIONS;
