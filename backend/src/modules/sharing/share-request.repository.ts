import type { Queryable } from '../../db.ts';
import type { ShareRole, ShareStatus, ShareTransition } from '../../domain/share-status.ts';

// BR-35: 종료 상태 행도 지워야 categories 삭제가 FK에 막히지 않는다.
export async function deleteSharedCategory(
  db: Queryable,
  sharerId: string,
  categoryId: string,
): Promise<void> {
  await db.query(`DELETE FROM share_request_categories WHERE sharer_id = $1 AND category_id = $2`, [
    sharerId,
    categoryId,
  ]);
}

// BR-35: 공유 카테고리가 0개가 된 승인됨 공유는 공유중지됨
export async function stopApprovedWithoutCategories(
  db: Queryable,
  sharerId: string,
): Promise<void> {
  await db.query(
    `UPDATE share_requests sr SET status = 'STOPPED', updated_at = now()
     WHERE sr.sharer_id = $1 AND sr.status = 'APPROVED'
       AND NOT EXISTS (SELECT 1 FROM share_request_categories src WHERE src.share_request_id = sr.id)`,
    [sharerId],
  );
}

export interface ShareRequestDto {
  id: string;
  role: ShareRole;
  status: ShareStatus;
  message: string;
  counterpart: { id: string; loginId: string; displayName: string | null };
  sharedCategories: { id: string; name: string }[];
  requestedAt: Date;
  decidedAt: Date | null;
  updatedAt: Date;
}

export async function findShareRequests(
  db: Queryable,
  userId: string,
  shareRequestId?: string,
): Promise<ShareRequestDto[]> {
  const { rows } = await db.query<ShareRequestDto>(
    `SELECT sr.id,
            CASE WHEN sr.subscriber_id = $1 THEN 'SUBSCRIBER' ELSE 'SHARER' END AS role,
            sr.status, sr.message,
            json_build_object('id', u.id, 'loginId', u.login_id, 'displayName', u.display_name) AS counterpart,
            COALESCE((SELECT json_agg(json_build_object('id', c.id, 'name', c.name) ORDER BY c.name)
                      FROM share_request_categories src JOIN categories c ON c.id = src.category_id
                      WHERE src.share_request_id = sr.id), '[]') AS "sharedCategories",
            sr.requested_at AS "requestedAt", sr.decided_at AS "decidedAt", sr.updated_at AS "updatedAt"
     FROM share_requests sr
     JOIN users u ON u.id = CASE WHEN sr.subscriber_id = $1 THEN sr.sharer_id ELSE sr.subscriber_id END
     WHERE (sr.subscriber_id = $1 OR sr.sharer_id = $1) AND ($2::uuid IS NULL OR sr.id = $2)
     ORDER BY sr.requested_at DESC, sr.id DESC`,
    [userId, shareRequestId ?? null],
  );
  return rows;
}

// null = BR-17 중복(진행 중 요청 존재)
export async function insertShareRequest(
  db: Queryable,
  subscriberId: string,
  sharerId: string,
  message: string,
): Promise<string | null> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO share_requests (subscriber_id, sharer_id, message) VALUES ($1, $2, $3)
     ON CONFLICT DO NOTHING RETURNING id`,
    [subscriberId, sharerId, message],
  );
  return rows[0]?.id ?? null;
}

const ACTOR_COLUMN = { SHARER: 'sharer_id', SUBSCRIBER: 'subscriber_id' } as const;

// 상태 조건 UPDATE: 동시 처리 시 하나만 성공한다(ERD 5장)
export async function updateStatus(
  db: Queryable,
  shareRequestId: string,
  userId: string,
  t: ShareTransition,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE share_requests SET status = $3, decided_at = COALESCE(decided_at, now()), updated_at = now()
     WHERE id = $1 AND ${ACTOR_COLUMN[t.actor]} = $2 AND status = $4`,
    [shareRequestId, userId, t.to, t.from],
  );
  return rowCount === 1;
}

export async function existsForActor(
  db: Queryable,
  shareRequestId: string,
  userId: string,
  actor: ShareRole,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `SELECT 1 FROM share_requests WHERE id = $1 AND ${ACTOR_COLUMN[actor]} = $2`,
    [shareRequestId, userId],
  );
  return rowCount === 1;
}

// 카테고리 삭제(FOR UPDATE)와 직렬화하기 위한 잠금. 반환값 = 내 카테고리 수
export async function lockOwnCategories(
  db: Queryable,
  sharerId: string,
  categoryIds: string[],
): Promise<number> {
  const { rowCount } = await db.query(
    `SELECT id FROM categories WHERE owner_id = $1 AND id = ANY($2::uuid[]) FOR KEY SHARE`,
    [sharerId, categoryIds],
  );
  return rowCount ?? 0;
}

export async function insertSharedCategories(
  db: Queryable,
  shareRequestId: string,
  sharerId: string,
  categoryIds: string[],
): Promise<void> {
  await db.query(
    `INSERT INTO share_request_categories (share_request_id, category_id, sharer_id)
     SELECT $1, unnest($3::uuid[]), $2`,
    [shareRequestId, sharerId, categoryIds],
  );
}

export async function deleteSharedCategoriesOfRequest(
  db: Queryable,
  shareRequestId: string,
  sharerId: string,
): Promise<void> {
  await db.query(
    `DELETE FROM share_request_categories WHERE share_request_id = $1 AND sharer_id = $2`,
    [shareRequestId, sharerId],
  );
}

// 회원 탈퇴(BR-45): 내가 그 역할인 요청 중 전이 from 상태인 것을 모두 to로. 이미 종료된 행은 건드리지 않는다.
export async function endAllForUser(
  db: Queryable,
  userId: string,
  t: ShareTransition,
): Promise<void> {
  await db.query(
    `UPDATE share_requests SET status = $3, decided_at = COALESCE(decided_at, now()), updated_at = now()
     WHERE ${ACTOR_COLUMN[t.actor]} = $1 AND status = $2`,
    [userId, t.from, t.to],
  );
}

// 회원 탈퇴(BR-45): 종료 상태 행까지 지워 카테고리 삭제가 FK에 막히지 않게 한다.
export async function deleteSharedCategoriesOfSharer(
  db: Queryable,
  sharerId: string,
): Promise<void> {
  await db.query(`DELETE FROM share_request_categories WHERE sharer_id = $1`, [sharerId]);
}
