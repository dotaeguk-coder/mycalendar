import type { NextFunction, Request, Response } from 'express';
import { AppError } from './app-error.ts';

// shortcut: 단일 서버 전제 메모리 카운터(S-14), 다중 인스턴스가 되면 DB/공유 저장소로 이동.
const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 5;
const MAX_KEYS = 10_000;
const attempts = new Map<string, { count: number; since: number }>();

// NFR-08: 같은 아이디·IP는 첫 시도부터 60초 안에 5번까지(성공하면 초기화). 비밀번호와 무관하게 센다.
export function loginRateLimit(req: Request, res: Response, next: NextFunction): void {
  const now = Date.now();
  const loginId: unknown = req.body?.loginId;
  const key = `${typeof loginId === 'string' ? loginId : ''}\n${req.ip}`;

  let entry = attempts.get(key);
  if (entry && now - entry.since >= WINDOW_MS) {
    attempts.delete(key);
    entry = undefined;
  }
  if (entry && entry.count >= MAX_ATTEMPTS) throw new AppError('AUTH_TOO_MANY_ATTEMPTS');

  if (entry) entry.count++;
  else {
    if (attempts.size > MAX_KEYS) {
      for (const [k, v] of attempts) if (now - v.since >= WINDOW_MS) attempts.delete(k);
    }
    attempts.set(key, { count: 1, since: now });
  }
  res.on('finish', () => {
    if (res.statusCode === 200) attempts.delete(key);
  });
  next();
}
