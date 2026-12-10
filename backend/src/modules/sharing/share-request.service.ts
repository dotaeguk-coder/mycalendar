import type { PoolClient } from 'pg';
import { pool, withTransaction } from '../../db.ts';
import type { Queryable } from '../../db.ts';
import { SHARE_TRANSITIONS } from '../../domain/share-status.ts';
import type { ShareAction, ShareTransition } from '../../domain/share-status.ts';
import { AppError } from '../../http/app-error.ts';
import * as userService from '../identity/user.service.ts';
import {
  deleteSharedCategoriesOfRequest,
  deleteSharedCategoriesOfSharer,
  deleteSharedCategory,
  endAllForUser,
  existsForActor,
  findShareRequests,
  insertSharedCategories,
  insertShareRequest,
  lockOwnCategories,
  stopApprovedWithoutCategories,
  updateStatus,
} from './share-request.repository.ts';
import type { ShareRequestDto } from './share-request.repository.ts';

// L-09: 카테고리 삭제 트랜잭션 안에서 호출된다(BR-35).
export async function removeCategoryFromShares(
  tx: PoolClient,
  sharerId: string,
  categoryId: string,
): Promise<void> {
  await deleteSharedCategory(tx, sharerId, categoryId);
  await stopApprovedWithoutCategories(tx, sharerId);
}

// 상태 조건 UPDATE 후 0행이면 404(내 요청 아님) / 409(상태 불일치) 판정
async function applyTransition(
  db: Queryable,
  userId: string,
  id: string,
  t: ShareTransition,
): Promise<void> {
  if (await updateStatus(db, id, userId, t)) return;
  throw new AppError(
    (await existsForActor(db, id, userId, t.actor))
      ? 'SHARE_REQUEST_INVALID_STATE'
      : 'SHARE_REQUEST_NOT_FOUND',
  );
}

// BR-18a: 내 카테고리만. 최종 보장은 DB FK(src_category_fk)
export async function saveSharedCategories(
  tx: Queryable,
  sharerId: string,
  id: string,
  categoryIds: string[],
): Promise<void> {
  if ((await lockOwnCategories(tx, sharerId, categoryIds)) !== categoryIds.length) {
    throw new AppError('SHARE_CATEGORY_INVALID');
  }
  await insertSharedCategories(tx, id, sharerId, categoryIds);
}

// BR-42: 승인 상태는 그대로 두고 공유 카테고리만 통째로 바꾼다. 상태 전이표(SHARE_TRANSITIONS)에는 없다.
const KEEP_APPROVED: ShareTransition = { actor: 'SHARER', from: 'APPROVED', to: 'APPROVED' };

// L-09: 회원 탈퇴 트랜잭션 안에서 호출된다(BR-45). 내가 공유자면 거절·중지, 구독자면 취소·구독 해지.
export async function endSharesOfUser(tx: PoolClient, userId: string): Promise<void> {
  for (const a of ['reject', 'stop', 'cancel', 'unsubscribe'] as const) {
    await endAllForUser(tx, userId, SHARE_TRANSITIONS[a]);
  }
  await deleteSharedCategoriesOfSharer(tx, userId);
}

const readOne = async (userId: string, id: string): Promise<ShareRequestDto> =>
  (await findShareRequests(pool, userId, id))[0]!;

export function listShareRequests(userId: string): Promise<ShareRequestDto[]> {
  return findShareRequests(pool, userId);
}

export async function createShareRequest(
  subscriberId: string,
  input: { loginId: string; message: string },
): Promise<ShareRequestDto> {
  const sharer = await userService.findActiveUserByLoginId(input.loginId);
  if (!sharer) throw new AppError('USER_NOT_FOUND');
  if (sharer.id === subscriberId) throw new AppError('SHARE_REQUEST_SELF');
  const id = await insertShareRequest(pool, subscriberId, sharer.id, input.message);
  if (id === null) throw new AppError('SHARE_REQUEST_DUPLICATE');
  return readOne(subscriberId, id);
}

export async function approveShareRequest(
  sharerId: string,
  id: string,
  sharedCategoryIds: string[],
): Promise<ShareRequestDto> {
  await withTransaction(async (tx) => {
    await applyTransition(tx, sharerId, id, SHARE_TRANSITIONS.approve);
    await saveSharedCategories(tx, sharerId, id, sharedCategoryIds);
  });
  return readOne(sharerId, id);
}

export async function changeShareStatus(
  userId: string,
  id: string,
  action: Exclude<ShareAction, 'approve'>,
): Promise<ShareRequestDto> {
  await applyTransition(pool, userId, id, SHARE_TRANSITIONS[action]);
  return readOne(userId, id);
}

export async function updateSharedCategories(
  sharerId: string,
  id: string,
  categoryIds: string[],
): Promise<ShareRequestDto> {
  await withTransaction(async (tx) => {
    await applyTransition(tx, sharerId, id, KEEP_APPROVED);
    await deleteSharedCategoriesOfRequest(tx, id, sharerId);
    await saveSharedCategories(tx, sharerId, id, categoryIds);
  });
  return readOne(sharerId, id);
}
