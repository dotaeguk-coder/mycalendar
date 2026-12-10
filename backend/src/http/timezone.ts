import type { NextFunction, Request, Response } from 'express';
import { AppError } from './app-error.ts';

// 오프셋('+09:00')은 IANA 이름이 아니므로 첫 글자가 영문인 것만 받는다.
function isIana(tz: string): boolean {
  if (!/^[A-Za-z]/.test(tz)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function requireTimezone(req: Request, _res: Response, next: NextFunction): void {
  const tz = req.get('x-timezone');
  if (!tz || !isIana(tz)) throw new AppError('TIMEZONE_INVALID');
  req.timeZone = tz;
  next();
}
