import { describe, expect, it } from 'vitest';
import {
  CALENDAR_VIEW_LABEL,
  MESSAGES,
  WEEKDAY_LABEL,
  dayCellLabel,
  dayTitle,
  monthTitle,
  moreCountText,
  moreHintText,
  weekTitle,
} from './labels';

describe('캘린더 라벨', () => {
  it('FR-30 monthTitle 두 형태', () => {
    expect(monthTitle('2026-12')).toBe('2026년 12월');
    expect(monthTitle('2027-01')).toBe('2027년 1월');
  });

  it('FR-30 dayTitle은 요일을 붙인다', () => {
    expect(dayTitle('2026-12-10')).toBe('12월 10일 (목)');
    expect(dayTitle('2027-01-03')).toBe('1월 3일 (일)');
  });

  it('SC-21 dayCellLabel 3건과 0건', () => {
    expect(dayCellLabel('2026-12-10', 3)).toBe('12월 10일 (목), 일정 3건');
    expect(dayCellLabel('2026-12-24', 0)).toBe('12월 24일 (목), 일정 0건');
  });

  it('RS-03 moreCountText·moreHintText', () => {
    expect(moreCountText(2)).toBe('+2건');
    expect(moreHintText(2)).toBe('일정 2건 더 보기');
  });

  it('WEEKDAY_LABEL은 일요일부터 7개', () => {
    expect(WEEKDAY_LABEL).toEqual(['일', '월', '화', '수', '목', '금', '토']);
  });

  it('MESSAGES 8개 문구', () => {
    expect(MESSAGES).toMatchObject({
      PREV_MONTH: '이전 달',
      NEXT_MONTH: '다음 달',
      TODAY: '오늘',
      COLOR_LEGEND: '색 범례',
      ME: '나',
      MONTH_EMPTY: '이 달에는 일정이 없습니다',
      DAY_EMPTY: '일정이 없습니다',
      CREATE_ON_DATE: '이 날짜에 등록',
    });
  });
});

describe('FE-11~17 라벨', () => {
  it('FE-12 weekTitle은 월을 넘어도 양쪽 월을 표기한다', () => {
    expect(weekTitle('2026-12-06', '2026-12-12')).toBe('12월 6일 ~ 12월 12일');
    expect(weekTitle('2026-12-27', '2027-01-02')).toBe('12월 27일 ~ 1월 2일');
  });

  it('FE-12 CALENDAR_VIEW_LABEL·뷰 전환 문구', () => {
    expect(CALENDAR_VIEW_LABEL).toEqual({ month: '월', week: '주', day: '일' });
    expect(MESSAGES).toMatchObject({
      VIEW_SWITCH: '보기 전환',
      PREV_WEEK: '이전 주',
      NEXT_WEEK: '다음 주',
      PREV_DAY: '이전 날',
      NEXT_DAY: '다음 날',
      PERIOD_EMPTY: '이 기간에는 일정이 없습니다',
    });
  });

  it('FE-11·13~17 신규 문구', () => {
    expect(MESSAGES).toMatchObject({
      FILTER_SHARER: '공유자',
      FILTER_PERIOD: '기간',
      PERIOD_FROM: '시작일',
      PERIOD_TO: '종료일',
      PERIOD_INVALID: '종료일은 시작일보다 빠를 수 없습니다.',
      SCHEDULE_MOVED: '일정 기간을 변경했습니다',
      MOVE_FAILED: '기간을 변경하지 못했습니다',
      CANCEL_REQUEST: '요청 취소',
      CANCEL_REQUEST_TITLE: '요청을 취소할까요?',
      SHARE_CANCELED: '요청을 취소했습니다',
      REREQUEST: '다시 요청',
      DANGER_ZONE: '위험 영역',
      WITHDRAW: '회원 탈퇴',
      WITHDRAW_TITLE: '회원 탈퇴할까요?',
      WITHDRAW_CONFIRM_LABEL: '확인을 위해 아이디를 입력해 주세요',
      WITHDRAW_SUBMIT: '탈퇴',
      CHANGE_CATEGORIES: '카테고리 변경',
      SHARED_CATEGORIES_UPDATED: '공유 카테고리를 변경했습니다',
    });
  });
});
