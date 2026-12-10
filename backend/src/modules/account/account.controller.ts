import type { Request, Response } from 'express';
import { clearRefreshCookie } from '../identity/auth.controller.ts';
import * as accountService from './account.service.ts';

export async function remove(req: Request, res: Response): Promise<void> {
  await accountService.deleteAccount(req.userId);
  clearRefreshCookie(res);
  res.status(204).end();
}
