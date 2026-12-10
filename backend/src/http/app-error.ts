export const ERROR_MESSAGES = {
  VALIDATION_ERROR: '입력값을 확인해 주세요.',
  TIMEZONE_INVALID: '타임존이 올바르지 않습니다.',
  SHARE_REQUEST_SELF: '자기 자신에게는 요청할 수 없습니다.',
  SHARE_CATEGORY_INVALID: '공유할 수 없는 카테고리가 포함되어 있습니다.',
  AUTH_REQUIRED: '로그인이 필요합니다.',
  AUTH_INVALID_CREDENTIALS: '아이디 또는 비밀번호가 올바르지 않습니다.',
  AUTH_REFRESH_INVALID: '다시 로그인해 주세요.',
  SCHEDULE_READ_ONLY: '공유받은 일정은 변경할 수 없습니다.',
  NOT_FOUND: '요청한 경로를 찾을 수 없습니다.',
  USER_NOT_FOUND: '존재하지 않는 아이디입니다.',
  CATEGORY_NOT_FOUND: '카테고리를 찾을 수 없습니다.',
  SCHEDULE_NOT_FOUND: '일정을 찾을 수 없습니다.',
  SHARE_REQUEST_NOT_FOUND: '공유 요청을 찾을 수 없습니다.',
  USER_LOGIN_ID_TAKEN: '이미 사용 중인 아이디입니다.',
  CATEGORY_NAME_TAKEN: '이미 있는 이름입니다.',
  CATEGORY_DEFAULT_LOCKED: '기본 카테고리는 변경할 수 없습니다.',
  SHARE_REQUEST_DUPLICATE: '이미 진행 중인 요청이 있습니다.',
  SHARE_REQUEST_INVALID_STATE: '이미 처리된 요청입니다.',
  AUTH_TOO_MANY_ATTEMPTS: '로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.',
  INTERNAL_ERROR: '일시적인 오류가 발생했습니다.',
} as const;

export type ErrorCode = keyof typeof ERROR_MESSAGES;

export class AppError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string = ERROR_MESSAGES[code]) {
    super(message);
    this.name = 'AppError';
    this.code = code;
  }
}
