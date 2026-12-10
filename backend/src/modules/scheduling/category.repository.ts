import type { Queryable } from '../../db.ts';

export interface CategoryDto {
  id: string;
  name: string;
  isDefault: boolean;
  isMine: boolean;
  owner: { id: string; displayName: string };
  scheduleCount: number | null;
  isShared: boolean | null;
}

const OWNER = `json_build_object('id', u.id, 'displayName', u.display_name) AS owner`;

// L-05: 내 카테고리만. categoryId를 주면 그 하나만.
export async function listMyCategories(
  db: Queryable,
  userId: string,
  categoryId?: string,
): Promise<CategoryDto[]> {
  const { rows } = await db.query<CategoryDto>(
    `SELECT c.id, c.name, c.is_default AS "isDefault", true AS "isMine", ${OWNER},
            (SELECT count(*)::int FROM schedules s WHERE s.owner_id = $1 AND s.category_id = c.id) AS "scheduleCount",
            EXISTS (SELECT 1 FROM share_request_categories src
                    JOIN share_requests sr ON sr.id = src.share_request_id
                    WHERE src.category_id = c.id AND sr.status = 'APPROVED') AS "isShared"
     FROM categories c JOIN users u ON u.id = c.owner_id
     WHERE c.owner_id = $1 AND ($2::uuid IS NULL OR c.id = $2)`,
    [userId, categoryId ?? null],
  );
  return rows;
}

// ERD Q2 둘째 절: 승인됨 공유로 공유받은 카테고리
export async function listSharedCategories(db: Queryable, userId: string): Promise<CategoryDto[]> {
  const { rows } = await db.query<CategoryDto>(
    `SELECT c.id, c.name, c.is_default AS "isDefault", false AS "isMine",
            json_build_object('id', u.id, 'displayName', u.display_name) AS owner,
            NULL::int AS "scheduleCount", NULL::boolean AS "isShared"
     FROM share_requests sr
     JOIN share_request_categories src ON src.share_request_id = sr.id
     JOIN categories c ON c.id = src.category_id
     JOIN users u ON u.id = sr.sharer_id
     WHERE sr.subscriber_id = $1 AND sr.status = 'APPROVED'`,
    [userId],
  );
  return rows;
}

// Q3 첫 SELECT: 소유 확인 + 잠금. null = 내 카테고리가 아님
export async function findOwnCategoryForUpdate(
  db: Queryable,
  userId: string,
  categoryId: string,
): Promise<{ isDefault: boolean } | null> {
  const { rows } = await db.query<{ isDefault: boolean }>(
    `SELECT is_default AS "isDefault" FROM categories WHERE id = $2 AND owner_id = $1 FOR UPDATE`,
    [userId, categoryId],
  );
  return rows[0] ?? null;
}

// null = 이름 중복
export async function insertCategory(
  db: Queryable,
  userId: string,
  name: string,
): Promise<string | null> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO categories (owner_id, name) VALUES ($1, $2)
     ON CONFLICT (owner_id, name) DO NOTHING RETURNING id`,
    [userId, name],
  );
  return rows[0]?.id ?? null;
}

// false = 이름 중복
export async function updateCategoryName(
  db: Queryable,
  userId: string,
  categoryId: string,
  name: string,
): Promise<boolean> {
  try {
    await db.query(
      `UPDATE categories SET name = $3, updated_at = now() WHERE id = $2 AND owner_id = $1`,
      [userId, categoryId, name],
    );
    return true;
  } catch (e) {
    if ((e as { code?: string }).code === '23505') return false;
    throw e;
  }
}

export async function moveSchedulesToDefault(
  db: Queryable,
  userId: string,
  categoryId: string,
): Promise<void> {
  await db.query(
    `UPDATE schedules SET category_id = (SELECT id FROM categories WHERE owner_id = $1 AND is_default),
                          updated_at = now()
     WHERE owner_id = $1 AND category_id = $2`,
    [userId, categoryId],
  );
}

export async function deleteOwnCategory(
  db: Queryable,
  userId: string,
  categoryId: string,
): Promise<void> {
  await db.query(`DELETE FROM categories WHERE id = $2 AND owner_id = $1 AND NOT is_default`, [
    userId,
    categoryId,
  ]);
}

// BR-05, BR-06: null이면 기본 카테고리. 반환 null = 내 카테고리가 아님
export async function resolveScheduleCategoryId(
  db: Queryable,
  userId: string,
  categoryId: string | null,
): Promise<string | null> {
  const { rows } = await db.query<{ id: string }>(
    `SELECT id FROM categories WHERE owner_id = $1 AND ($2::uuid IS NULL AND is_default OR id = $2)`,
    [userId, categoryId],
  );
  return rows[0]?.id ?? null;
}

// 회원 탈퇴 전용(BR-45): 기본 카테고리 포함. 일정을 먼저 지운 뒤 호출한다.
export async function deleteAllCategoriesOf(db: Queryable, userId: string): Promise<void> {
  await db.query(`DELETE FROM categories WHERE owner_id = $1`, [userId]);
}
