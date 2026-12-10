import { pool, withTransaction } from '../../db.ts';
import { AppError } from '../../http/app-error.ts';
import * as shareRequestService from '../sharing/share-request.service.ts';
import {
  deleteOwnCategory,
  findOwnCategoryForUpdate,
  insertCategory,
  listMyCategories,
  listSharedCategories,
  moveSchedulesToDefault,
  updateCategoryName,
} from './category.repository.ts';
import type { CategoryDto } from './category.repository.ts';

const ko = (a: string, b: string): number => a.localeCompare(b, 'ko');

// BR-46: 내 카테고리(기본 먼저, 이름순) → 공유받은 카테고리(공유자 이름순, 이름순)
export async function listCategories(userId: string): Promise<CategoryDto[]> {
  const [mine, shared] = await Promise.all([
    listMyCategories(pool, userId),
    listSharedCategories(pool, userId),
  ]);
  mine.sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || ko(a.name, b.name));
  shared.sort((a, b) => ko(a.owner.displayName, b.owner.displayName) || ko(a.name, b.name));
  return [...mine, ...shared];
}

export async function createCategory(userId: string, name: string): Promise<CategoryDto> {
  const id = await insertCategory(pool, userId, name);
  if (id === null) throw new AppError('CATEGORY_NAME_TAKEN');
  return (await listMyCategories(pool, userId, id))[0]!;
}

export async function renameCategory(
  userId: string,
  categoryId: string,
  name: string,
): Promise<CategoryDto> {
  await withTransaction(async (tx) => {
    const category = await findOwnCategoryForUpdate(tx, userId, categoryId);
    if (!category) throw new AppError('CATEGORY_NOT_FOUND');
    if (category.isDefault) throw new AppError('CATEGORY_DEFAULT_LOCKED');
    if (!(await updateCategoryName(tx, userId, categoryId, name))) {
      throw new AppError('CATEGORY_NAME_TAKEN');
    }
  });
  return (await listMyCategories(pool, userId, categoryId))[0]!;
}

// BR-35, ERD Q3: 일정 이동 → 공유 정리 → 삭제를 한 트랜잭션으로
// shortcut: 같은 시각의 일정 생성과 경합하면 FK 23503으로 500이 난다, 실사용에서 보이면 잠금 추가.
export async function deleteCategory(userId: string, categoryId: string): Promise<void> {
  await withTransaction(async (tx) => {
    const category = await findOwnCategoryForUpdate(tx, userId, categoryId);
    if (!category) throw new AppError('CATEGORY_NOT_FOUND');
    if (category.isDefault) {
      throw new AppError('CATEGORY_DEFAULT_LOCKED', '기본 카테고리는 삭제할 수 없습니다.');
    }
    await moveSchedulesToDefault(tx, userId, categoryId);
    await shareRequestService.removeCategoryFromShares(tx, userId, categoryId);
    await deleteOwnCategory(tx, userId, categoryId);
  });
}
