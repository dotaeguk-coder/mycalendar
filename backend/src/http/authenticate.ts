import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../modules/identity/auth.service.ts';
import { AppError } from './app-error.ts';

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const token = /^Bearer (.+)$/.exec(req.get('authorization') ?? '')?.[1];
  const userId = token ? verifyAccessToken(token) : null;
  if (!userId) throw new AppError('AUTH_REQUIRED');
  req.userId = userId;
  next();
}
