import type { Request, Response } from 'express';
import type { ShareAction } from '../../domain/share-status.ts';
import {
  createShareRequestSchema,
  shareRequestParamsSchema,
  sharedCategoriesSchema,
} from './share-request.schema.ts';
import * as shareRequestService from './share-request.service.ts';

export async function list(req: Request, res: Response): Promise<void> {
  res.json({ shareRequests: await shareRequestService.listShareRequests(req.userId) });
}

export async function create(req: Request, res: Response): Promise<void> {
  const input = createShareRequestSchema.parse(req.body);
  res.status(201).json(await shareRequestService.createShareRequest(req.userId, input));
}

export async function approve(req: Request, res: Response): Promise<void> {
  const { shareRequestId } = shareRequestParamsSchema.parse(req.params);
  const { sharedCategoryIds } = sharedCategoriesSchema.parse(req.body);
  res.json(
    await shareRequestService.approveShareRequest(req.userId, shareRequestId, sharedCategoryIds),
  );
}

export async function updateCategories(req: Request, res: Response): Promise<void> {
  const { shareRequestId } = shareRequestParamsSchema.parse(req.params);
  const { sharedCategoryIds } = sharedCategoriesSchema.parse(req.body);
  res.json(
    await shareRequestService.updateSharedCategories(req.userId, shareRequestId, sharedCategoryIds),
  );
}

export function changeStatus(action: Exclude<ShareAction, 'approve'>) {
  return async (req: Request, res: Response): Promise<void> => {
    const { shareRequestId } = shareRequestParamsSchema.parse(req.params);
    res.json(await shareRequestService.changeShareStatus(req.userId, shareRequestId, action));
  };
}
