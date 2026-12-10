import type { Queryable } from '../../db.ts';
import type { UserRow } from './user.repository.ts';

export type ClientType = 'WEB' | 'MOBILE';

export async function insertRefreshToken(
  db: Queryable,
  input: { userId: string; tokenHash: Buffer; clientType: ClientType; expiresAt: Date },
): Promise<void> {
  await db.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, client_type, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [input.userId, input.tokenHash, input.clientType, input.expiresAt],
  );
}

// 유효한 토큰이면 폐기하고 소유자를 돌려준다. null = 없음·만료·이미 폐기·탈퇴 사용자.
export async function revokeActiveRefreshToken(
  db: Queryable,
  tokenHash: Buffer,
): Promise<(UserRow & { clientType: ClientType }) | null> {
  const { rows } = await db.query<UserRow & { clientType: ClientType }>(
    `UPDATE refresh_tokens rt SET revoked_at = now()
     FROM users u
     WHERE u.id = rt.user_id AND u.withdrawn_at IS NULL
       AND rt.token_hash = $1 AND rt.revoked_at IS NULL AND rt.expires_at > now()
     RETURNING u.id, u.login_id AS "loginId", u.display_name AS "displayName",
               rt.client_type AS "clientType"`,
    [tokenHash],
  );
  return rows[0] ?? null;
}

// EQ-06: 로그인·재발급 때 그 사용자의 만료 행을 정리한다.
export async function deleteExpiredRefreshTokens(db: Queryable, userId: string): Promise<void> {
  await db.query(`DELETE FROM refresh_tokens WHERE user_id = $1 AND expires_at <= now()`, [userId]);
}

// NFR-14: 이미 폐기된 토큰이 다시 쓰이면 그 사용자의 유효 토큰을 모두 폐기한다.
// 반환 = 이번에 실제로 유효 토큰을 폐기한 사용자 ID(사건당 1번만 기록하려고), 없으면 null
export async function revokeAllOnReuse(db: Queryable, tokenHash: Buffer): Promise<string | null> {
  const { rows } = await db.query<{ userId: string }>(
    `WITH reused AS (SELECT user_id FROM refresh_tokens WHERE token_hash = $1 AND revoked_at IS NOT NULL),
          revoked AS (UPDATE refresh_tokens SET revoked_at = now()
                      WHERE revoked_at IS NULL AND user_id IN (SELECT user_id FROM reused)
                      RETURNING user_id)
     SELECT user_id AS "userId" FROM revoked LIMIT 1`,
    [tokenHash],
  );
  return rows[0]?.userId ?? null;
}

// 회원 탈퇴(BR-45)
export async function deleteAllRefreshTokens(db: Queryable, userId: string): Promise<void> {
  await db.query(`DELETE FROM refresh_tokens WHERE user_id = $1`, [userId]);
}
