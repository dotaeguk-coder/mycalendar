import type {
  ProgressStatus,
  Recurrence,
  RecurrenceFrequency,
  ShareRequestStatus,
  ShareRole,
  ScheduleSort,
  SortOrder,
} from '../api/types.ts';

export const PROGRESS_STATUS_LABEL: Record<ProgressStatus, string> = {
  NOT_STARTED: '시작 전',
  IN_PROGRESS: '진행 중',
  COMPLETED: '완료',
  OVERDUE: '지연',
};

export const SHARE_REQUEST_STATUS_LABEL: Record<ShareRequestStatus, string> = {
  REQUESTED: '요청됨',
  APPROVED: '승인됨',
  REJECTED: '거절됨',
  CANCELED: '취소됨',
  STOPPED: '공유 중지',
  UNSUBSCRIBED: '구독 해지',
};

export const SHARE_ROLE_LABEL: Record<ShareRole, string> = {
  SUBSCRIBER: '구독자',
  SHARER: '공유자',
};

export const RECURRENCE_FREQUENCY_LABEL: Record<RecurrenceFrequency, string> = {
  YEARLY: '매년',
  MONTHLY: '매월',
  WEEKLY: '매주',
  DAILY: '매일',
};

export const MESSAGES = {
  LOGIN_TITLE: '일정관리',
  SESSION_EXPIRED: '다시 로그인해 주세요',
  LOAD_FAILED: '불러오지 못했습니다',
  RETRY: '다시 시도',
  FORBIDDEN: '볼 수 없는 항목입니다',
  GO_CALENDAR: '캘린더로 이동',
  NETWORK_ERROR: '서버에 연결할 수 없습니다.',
  UNKNOWN_ERROR: '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.',
  CANCEL: '취소',
  LOGIN: '로그인',
  LOGGING_IN: '로그인 중…',
  LOGIN_ID: '아이디',
  PASSWORD: '비밀번호',
  NO_ACCOUNT: '계정이 없나요?',
  SIGNUP: '회원가입',
  LOGOUT: '로그아웃',
  ACCOUNT: '계정',
  MENU_CALENDAR: '캘린더',
  MENU_LIST: '목록',
  MENU_SHARING: '공유',
  MENU_CATEGORIES: '카테고리',
  // FE-07·08 캘린더
  PREV_MONTH: '이전 달',
  NEXT_MONTH: '다음 달',
  TODAY: '오늘',
  COLOR_LEGEND: '색 범례',
  ME: '나',
  MONTH_EMPTY: '이 달에는 일정이 없습니다',
  DAY_EMPTY: '일정이 없습니다',
  CREATE_ON_DATE: '이 날짜에 등록',
  MAIN_MENU: '주 메뉴',
  USER_MENU: '사용자 메뉴',
  SIGNUP_SUBMIT: '가입',
  SIGNING_UP: '가입 중…',
  PASSWORD_CONFIRM: '비밀번호 확인',
  DISPLAY_NAME: '표시 이름',
  HAS_ACCOUNT: '이미 계정이 있나요?',
  HINT_LOGIN_ID: '영문·숫자 4~20자',
  HINT_PASSWORD: '8자 이상',
  HINT_DISPLAY_NAME: '1~20자',
  LOGIN_ID_INVALID: '로그인 아이디는 영문·숫자 4~20자여야 합니다.',
  PASSWORD_TOO_SHORT: '비밀번호는 8자 이상이어야 합니다.',
  PASSWORD_MISMATCH: '비밀번호가 일치하지 않습니다.',
  DISPLAY_NAME_REQUIRED: '표시 이름을 입력해 주세요.',
  DISPLAY_NAME_TOO_LONG: '표시 이름은 20자 이내여야 합니다.',
  ADD: '추가',
  SAVE: '저장',
  SAVING: '저장 중…',
  DELETE: '삭제',
  EDIT: '수정',
  CLOSE: '닫기',
  CATEGORY: '카테고리',
  NEW_CATEGORY: '새 카테고리',
  NEW_NAME: '새 이름',
  RENAME: '이름 변경',
  MENU: '메뉴',
  MY_CATEGORIES: '내 카테고리',
  DEFAULT_LOCKED: '변경 불가',
  CATEGORY_NAME_REQUIRED: '카테고리 이름을 입력해 주세요.',
  CATEGORY_NAME_TOO_LONG: '카테고리 이름은 20자 이내여야 합니다.',
  CATEGORY_DELETE_TITLE: '카테고리를 삭제할까요?',
  CATEGORY_DELETE_DESC: "소속 일정은 '기본'으로 이동합니다.",
  CATEGORY_DELETE_SHARED:
    '공유 카테고리에서 제외됩니다. 마지막 공유 카테고리이면 해당 공유가 종료됩니다.',
  CATEGORY_ADDED: '카테고리를 추가했습니다',
  CATEGORY_RENAMED: '이름을 변경했습니다',
  CATEGORY_DELETED: '카테고리를 삭제했습니다',
  SCHEDULE_NEW: '일정 등록',
  SCHEDULE_EDIT: '일정 수정',
  TITLE: '제목',
  START_DATE: '시작 일자',
  START_TIME: '시작 시간',
  END_DATE: '종료 일자',
  END_TIME: '종료 시간',
  ALL_DAY: '종일',
  RECURRENCE: '반복',
  RECURRENCE_NONE: '없음',
  END_CONDITION: '종료 조건',
  RECURRENCE_FOREVER: '무기한',
  RECURRENCE_UNTIL_OPTION: '종료일',
  UNTIL: '반복 종료일',
  MEMO: '메모',
  RECURRING_EDIT_NOTICE: '반복 일정은 모든 회차에 적용됩니다.',
  TITLE_REQUIRED: '제목을 입력해 주세요.',
  TITLE_TOO_LONG: '제목은 100자 이내여야 합니다.',
  MEMO_TOO_LONG: '메모는 2,000자 이내여야 합니다.',
  END_BEFORE_START: '종료는 시작보다 빠를 수 없습니다.',
  TIME_PAIR_REQUIRED: '시작·종료 시간을 함께 입력해 주세요.',
  TIME_INVALID: '시간은 HH:mm 형식이어야 합니다.',
  DATE_INVALID: '날짜가 올바르지 않습니다.',
  UNTIL_BEFORE_START: '반복 종료일은 시작일보다 빠를 수 없습니다.',
  CATEGORY_NOT_FOUND: '카테고리를 찾을 수 없습니다.',
  DATE_REQUIRED: '날짜를 입력해 주세요.',
  UNTIL_REQUIRED: '반복 종료일을 입력해 주세요.',
  LEAVE_TITLE: '저장하지 않고 나갈까요?',
  LEAVE: '나가기',
  SCHEDULE_SAVED: '일정을 저장했습니다',
  SCHEDULE_DELETED: '일정을 삭제했습니다',
  SCHEDULE_DETAIL: '일정 상세',
  PERIOD: '기간',
  NO_MEMO: '메모 없음',
  COMPLETE: '완료 처리',
  UNCOMPLETE: '완료 해제',
  READ_ONLY: '읽기 전용',
  RECURRING_ACTION_NOTICE: '수정·삭제는 모든 회차에 적용됩니다.',
  SCHEDULE_DELETE_TITLE: '일정을 삭제할까요?',
  SCHEDULE_DELETE_RECURRING: '반복 일정의 모든 회차가 삭제됩니다.',
  SCHEDULE_UNAVAILABLE: '볼 수 없는 일정입니다',
  // FE-06 일정 목록
  LIST_TITLE: '일정 목록',
  FILTER: '필터',
  FILTER_STATUS: '진행 상태',
  FILTER_RESET: '필터 초기화',
  SORT_BY: '정렬 기준',
  SORT_ORDER: '정렬 방향',
  LIST_COMPLETE_CHECK: '완료 표시',
  EMPTY_SCHEDULES: '아직 일정이 없습니다',
  EMPTY_FILTERED: '조건에 맞는 일정이 없습니다',
  COMPLETE_TOGGLE_FAILED: '완료 상태를 바꾸지 못했습니다',
  // FE-09 공유
  SECTION_SENT: '보낸 요청',
  SECTION_RECEIVED: '받은 요청',
  SECTION_SHARING: '공유 중',
  SECTION_SUBSCRIBED: '구독 중',
  EMPTY_SENT: '보낸 요청이 없습니다',
  EMPTY_RECEIVED: '받은 요청이 없습니다',
  EMPTY_SHARING: '공유 중인 상대가 없습니다',
  EMPTY_SUBSCRIBED: '구독 중인 상대가 없습니다. 위에서 공유를 요청해 보세요',
  SHARE_REQUEST_OPEN: '공유 요청 보내기',
  SHARE_LOGIN_ID: '상대 아이디',
  SHARE_LOGIN_ID_HINT: '대소문자를 구분해 정확히 입력하세요',
  SHARE_MESSAGE: '요청 메시지',
  SHARE_SEND: '요청 보내기',
  SHARE_SENDING: '보내는 중…',
  SHARE_LOGIN_ID_REQUIRED: '아이디를 입력해 주세요.',
  SHARE_MESSAGE_REQUIRED: '메시지를 입력해 주세요.',
  SHARE_MESSAGE_TOO_LONG: '200자 이내로 줄여 주세요.',
  SHARE_REQUEST_SENT: '공유 요청을 보냈습니다',
  APPROVE: '승인',
  REJECT: '거절',
  REQUEST_APPROVE: '요청 승인',
  REQUEST_REJECT: '요청 거절',
  STOP_SHARING: '공유 중지',
  UNSUBSCRIBE: '구독 해지',
  SHARED_CATEGORIES: '공유 카테고리',
  APPROVE_CATEGORIES: '공유할 카테고리 선택',
  SHARE_CATEGORY_REQUIRED: '카테고리를 1개 이상 선택해 주세요.',
  APPROVE_NOTICE: '승인 이후 새로 만든 카테고리는 자동으로 공유되지 않습니다',
  REJECT_TITLE: '요청을 거절할까요?',
  STOP_TITLE: '공유를 중지할까요?',
  STOP_DESC: '상대가 더 이상 내 일정을 볼 수 없습니다. 다시 공유하려면 새 요청이 필요합니다.',
  UNSUBSCRIBE_TITLE: '구독을 해지할까요?',
  UNSUBSCRIBE_DESC: '더 이상 상대의 일정이 보이지 않습니다. 다시 보려면 새 요청이 필요합니다.',
  SHARE_APPROVED: '요청을 승인했습니다',
  SHARE_REJECTED: '요청을 거절했습니다',
  SHARE_STOPPED: '공유를 중지했습니다',
  SHARE_UNSUBSCRIBED: '구독을 해지했습니다',
  // FE-11
  FILTER_SHARER: '공유자',
  FILTER_PERIOD: '기간',
  PERIOD_FROM: '시작일',
  PERIOD_TO: '종료일',
  PERIOD_INVALID: '종료일은 시작일보다 빠를 수 없습니다.',
  // FE-12
  VIEW_SWITCH: '보기 전환',
  PREV_WEEK: '이전 주',
  NEXT_WEEK: '다음 주',
  PREV_DAY: '이전 날',
  NEXT_DAY: '다음 날',
  PERIOD_EMPTY: '이 기간에는 일정이 없습니다',
  // FE-13·16
  SCHEDULE_MOVED: '일정 기간을 변경했습니다',
  MOVE_FAILED: '기간을 변경하지 못했습니다',
  // FE-14
  CANCEL_REQUEST: '요청 취소',
  CANCEL_REQUEST_TITLE: '요청을 취소할까요?',
  SHARE_CANCELED: '요청을 취소했습니다',
  REREQUEST: '다시 요청',
  // FE-15
  DANGER_ZONE: '위험 영역',
  WITHDRAW: '회원 탈퇴',
  WITHDRAW_TITLE: '회원 탈퇴할까요?',
  WITHDRAW_DESC: '모든 일정과 카테고리가 삭제되고 모든 공유가 종료됩니다. 되돌릴 수 없습니다.',
  WITHDRAW_CONFIRM_LABEL: '확인을 위해 아이디를 입력해 주세요',
  WITHDRAW_SUBMIT: '탈퇴',
  // FE-17
  CHANGE_CATEGORIES: '카테고리 변경',
  SHARED_CATEGORIES_UPDATED: '공유 카테고리를 변경했습니다',
  PLACEHOLDER_NOTE: '이 화면은 이후 단계에서 구현합니다.',
  // 다국어
  LANGUAGE: '언어',
} satisfies Record<string, string>;

// 서버 오류 코드별 문구. 한국어는 서버 메시지를 그대로 쓴다.
export const ERROR_MESSAGES: Partial<Record<string, string>> = {};

export function scheduleCountText(n: number): string {
  return `일정 ${n}건`;
}

export const WEEKDAY_LABEL: readonly string[] = ['일', '월', '화', '수', '목', '금', '토'];

export function monthTitle(month: string): string {
  const [y, m] = month.split('-');
  return `${y}년 ${Number(m)}월`;
}

export function dayTitle(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const weekday = WEEKDAY_LABEL[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${m}월 ${d}일 (${weekday})`;
}

export const CALENDAR_VIEW_LABEL = { month: '월', week: '주', day: '일' };

// 주 제목: 일요일~토요일(lastDay는 포함 마지막 날)
export function weekTitle(from: string, lastDay: string): string {
  const md = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;
  return `${md(from)} ~ ${md(lastDay)}`;
}

export function dayCellLabel(date: string, n: number): string {
  return `${dayTitle(date)}, ${scheduleCountText(n)}`;
}

export function moreCountText(n: number): string {
  return `+${n}건`;
}

export function moreHintText(n: number): string {
  return `일정 ${n}건 더 보기`;
}

export function recurrenceText(r: Recurrence): string {
  return `${RECURRENCE_FREQUENCY_LABEL[r.frequency]} · ${r.until ? `${r.until}까지` : MESSAGES.RECURRENCE_FOREVER}`;
}

// FE-06 정렬 라벨
export const SCHEDULE_SORT_LABEL: Record<ScheduleSort, string> = {
  startAt: '시작 일시',
  endAt: '종료 일시',
  category: '카테고리',
  progressStatus: '진행 상태',
};

export const SORT_ORDER_LABEL: Record<SortOrder, string> = {
  asc: '오름차순',
  desc: '내림차순',
};

export function receivedBadgeLabel(n: number): string {
  return `받은 요청 ${n}건`;
}
