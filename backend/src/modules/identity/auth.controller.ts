import type { CookieOptions, Request, Response } from 'express';
import { config } from '../../config.ts';
import { loginSchema, refreshSchema, signupSchema } from './auth.schema.ts';
import * as authService from './auth.service.ts';
import type { AuthResult } from './auth.service.ts';

const COOKIE_NAME = 'refreshToken';
const COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  // 프론트·백엔드가 다른 사이트(*.vercel.app)로 분리 배포돼 Lax면 쿠키가 저장·전송되지 않는다.
  // None으로 교차 사이트 전송을 허용하되 Partitioned(CHIPS)로 프론트 사이트에서만 쓰이게 묶는다.
  sameSite: 'none',
  partitioned: true,
  path: '/api/v1/auth',
};

// WEB은 HttpOnly 쿠키, MOBILE은 본문으로 Refresh Token을 준다(NFR-15).
function sendAuth(res: Response, status: number, result: AuthResult): void {
  const { accessToken, refreshToken, clientType, user } = result;
  if (clientType === 'WEB') {
    res.cookie(COOKIE_NAME, refreshToken, {
      ...COOKIE_OPTIONS,
      maxAge: config.refreshTokenTtlMs,
    });
    res.status(status).json({ accessToken, user });
  } else {
    res.status(status).json({ accessToken, refreshToken, user });
  }
}

// 쿠키 우선, 없으면 본문
function readRefreshToken(req: Request): string | undefined {
  const fromCookie: unknown = req.cookies?.[COOKIE_NAME];
  if (typeof fromCookie === 'string' && fromCookie !== '') return fromCookie;
  return refreshSchema.parse(req.body ?? {}).refreshToken;
}

export async function signup(req: Request, res: Response): Promise<void> {
  sendAuth(res, 201, await authService.signup(signupSchema.parse(req.body)));
}

export async function login(req: Request, res: Response): Promise<void> {
  sendAuth(res, 200, await authService.login(loginSchema.parse(req.body)));
}

export async function refresh(req: Request, res: Response): Promise<void> {
  sendAuth(res, 200, await authService.refresh(readRefreshToken(req)));
}

export function clearRefreshCookie(res: Response): void {
  res.cookie(COOKIE_NAME, '', { ...COOKIE_OPTIONS, maxAge: 0 });
}

export async function logout(req: Request, res: Response): Promise<void> {
  await authService.logout(readRefreshToken(req));
  clearRefreshCookie(res);
  res.status(204).end();
}
