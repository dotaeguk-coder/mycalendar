import { describe, expect, it } from 'vitest';
import {
  MESSAGES,
  PROGRESS_STATUS_LABEL,
  RECURRENCE_FREQUENCY_LABEL,
  SHARE_REQUEST_STATUS_LABEL,
  SHARE_ROLE_LABEL,
  labelOf,
} from './labels';

describe('N-04 한국어 라벨', () => {
  it('N-04 진행 상태 4종에 라벨이 있다', () => {
    expect(PROGRESS_STATUS_LABEL).toEqual({
      NOT_STARTED: '시작 전',
      IN_PROGRESS: '진행 중',
      COMPLETED: '완료',
      OVERDUE: '지연',
    });
  });

  it('N-04 공유 요청 상태 6종에 라벨이 있다', () => {
    expect(SHARE_REQUEST_STATUS_LABEL).toEqual({
      REQUESTED: '요청됨',
      APPROVED: '승인됨',
      REJECTED: '거절됨',
      CANCELED: '취소됨',
      STOPPED: '공유 중지',
      UNSUBSCRIBED: '구독 해지',
    });
  });

  it('N-04 공유 역할 2종과 반복 주기 4종에 라벨이 있다', () => {
    expect(SHARE_ROLE_LABEL).toEqual({ SUBSCRIBER: '구독자', SHARER: '공유자' });
    expect(RECURRENCE_FREQUENCY_LABEL).toEqual({
      YEARLY: '매년',
      MONTHLY: '매월',
      WEEKLY: '매주',
      DAILY: '매일',
    });
  });

  it('SC-02 R5 MESSAGES 고정 문구', () => {
    expect(MESSAGES.SESSION_EXPIRED).toBe('다시 로그인해 주세요');
    expect(MESSAGES.LOAD_FAILED).toBe('불러오지 못했습니다');
    expect(MESSAGES.RETRY).toBe('다시 시도');
    expect(MESSAGES.FORBIDDEN).toBe('볼 수 없는 항목입니다');
  });

  it('N-04 labelOf는 알려진 값은 라벨을, 모르는 값은 그대로 돌려준다', () => {
    expect(labelOf(PROGRESS_STATUS_LABEL, 'OVERDUE')).toBe('지연');
    expect(labelOf(PROGRESS_STATUS_LABEL, 'UNKNOWN_VALUE')).toBe('UNKNOWN_VALUE');
    expect(labelOf(SHARE_ROLE_LABEL, '')).toBe('');
  });
});
