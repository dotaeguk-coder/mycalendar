import type { Request, Response } from 'express';
import { categoryParamsSchema, categoryWriteSchema } from './category.schema.ts';
import * as categoryService from './category.service.ts';

export async function list(req: Request, res: Response): Promise<void> {
  res.json({ categories: await categoryService.listCategories(req.userId) });
}

export async function create(req: Request, res: Response): Promise<void> {
  const { name } = categoryWriteSchema.parse(req.body);
  res.status(201).json(await categoryService.createCategory(req.userId, name));
}

export async function rename(req: Request, res: Response): Promise<void> {
  const { categoryId } = categoryParamsSchema.parse(req.params);
  const { name } = categoryWriteSchema.parse(req.body);
  res.json(await categoryService.renameCategory(req.userId, categoryId, name));
}

export async function remove(req: Request, res: Response): Promise<void> {
  const { categoryId } = categoryParamsSchema.parse(req.params);
  await categoryService.deleteCategory(req.userId, categoryId);
  res.status(204).end();
}
