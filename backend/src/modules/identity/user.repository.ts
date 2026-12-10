import type { Queryable } from '../../db.ts';

export interface UserRow {
  id: string;
  loginId: string;
  displayName: string;
}

// null = login_id 중복
export async function insertUser(
  db: Queryable,
  input: { loginId: string; passwordHash: string; displayName: string },
): Promise<UserRow | null> {
  const { rows } = await db.query<UserRow>(
    `INSERT INTO users (login_id, password_hash, display_name) VALUES ($1, $2, $3)
     ON CONFLICT (login_id) DO NOTHING
     RETURNING id, login_id AS "loginId", display_name AS "displayName"`,
    [input.loginId, input.passwordHash, input.displayName],
  );
  return rows[0] ?? null;
}

// PA-15: 가입 시 '기본' 카테고리 1개
export async function insertDefaultCategory(db: Queryable, userId: string): Promise<void> {
  await db.query(`INSERT INTO categories (owner_id, name, is_default) VALUES ($1, '기본', true)`, [
    userId,
  ]);
}

export async function findActiveUserByLoginId(
  db: Queryable,
  loginId: string,
): Promise<(UserRow & { passwordHash: string }) | null> {
  const { rows } = await db.query<UserRow & { passwordHash: string }>(
    `SELECT id, login_id AS "loginId", display_name AS "displayName", password_hash AS "passwordHash"
     FROM users WHERE login_id = $1 AND withdrawn_at IS NULL`,
    [loginId],
  );
  return rows[0] ?? null;
}

// BR-45: login_id는 남기고 나머지 개인정보는 비운다. false = 이미 탈퇴함
export async function markWithdrawn(db: Queryable, userId: string): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE users SET withdrawn_at = now(), password_hash = NULL, display_name = NULL, updated_at = now()
     WHERE id = $1 AND withdrawn_at IS NULL`,
    [userId],
  );
  return rowCount === 1;
}
