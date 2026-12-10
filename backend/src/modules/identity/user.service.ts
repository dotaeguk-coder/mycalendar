import type { PoolClient } from 'pg';
import { pool } from '../../db.ts';
import { deleteAllRefreshTokens } from './refresh-token.repository.ts';
import { findActiveUserByLoginId as findByLoginId, markWithdrawn } from './user.repository.ts';

// L-08: 다른 모듈(sharing)이 사용자를 찾는 유일한 진입점. passwordHash는 내보내지 않는다.
export async function findActiveUserByLoginId(
  loginId: string,
): Promise<{ id: string; loginId: string; displayName: string } | null> {
  const user = await findByLoginId(pool, loginId);
  return user && { id: user.id, loginId: user.loginId, displayName: user.displayName };
}

// BR-45: 탈퇴 트랜잭션 안에서 호출된다. false = 이미 탈퇴한 사용자
export async function withdraw(tx: PoolClient, userId: string): Promise<boolean> {
  await deleteAllRefreshTokens(tx, userId);
  return markWithdrawn(tx, userId);
}
