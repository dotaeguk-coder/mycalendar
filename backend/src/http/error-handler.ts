import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError, ERROR_MESSAGES } from './app-error.ts';
import type { ErrorCode } from './app-error.ts';

export const STATUS_BY_CODE: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  TIMEZONE_INVALID: 400,
  SHARE_REQUEST_SELF: 400,
  SHARE_CATEGORY_INVALID: 400,
  AUTH_REQUIRED: 401,
  AUTH_INVALID_CREDENTIALS: 401,
  AUTH_REFRESH_INVALID: 401,
  SCHEDULE_READ_ONLY: 403,
  NOT_FOUND: 404,
  USER_NOT_FOUND: 404,
  CATEGORY_NOT_FOUND: 404,
  SCHEDULE_NOT_FOUND: 404,
  SHARE_REQUEST_NOT_FOUND: 404,
  USER_LOGIN_ID_TAKEN: 409,
  CATEGORY_NAME_TAKEN: 409,
  CATEGORY_DEFAULT_LOCKED: 409,
  SHARE_REQUEST_DUPLICATE: 409,
  SHARE_REQUEST_INVALID_STATE: 409,
  AUTH_TOO_MANY_ATTEMPTS: 429,
  INTERNAL_ERROR: 500,
};

function send(res: Response, code: ErrorCode, message: string = ERROR_MESSAGES[code]): void {
  res.status(STATUS_BY_CODE[code]).json({ error: { code, message } });
}

export function notFoundHandler(_req: Request, res: Response): void {
  send(res, 'NOT_FOUND');
}

export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) return next(err);
  if (err instanceof AppError) return send(res, err.code, err.message);
  if (err instanceof ZodError) {
    return send(res, 'VALIDATION_ERROR', err.issues[0]?.message ?? ERROR_MESSAGES.VALIDATION_ERROR);
  }
  // body-parser 오류(깨진 JSON, 너무 큰 본문 등)
  const e = err as { type?: unknown; status?: unknown } | null;
  if (e && typeof e.type === 'string' && typeof e.status === 'number' && e.status < 500) {
    return send(res, 'VALIDATION_ERROR');
  }
  const error = err instanceof Error ? err : new Error(String(err));
  // S-10: 스택은 서버 로그에만 남기고 응답에는 고정 메시지만 보낸다.
  console.error(
    JSON.stringify({
      type: 'error',
      time: new Date().toISOString(),
      requestId: res.locals.requestId ?? null,
      userId: req.userId ?? null,
      message: error.message,
      stack: error.stack,
    }),
  );
  send(res, 'INTERNAL_ERROR');
}
