import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { config } from '../../config.ts';
import { pool, withTransaction } from '../../db.ts';
import { AppError } from '../../http/app-error.ts';
import type { LoginInput, SignupInput } from './auth.schema.ts';
import {
  deleteExpiredRefreshTokens,
  insertRefreshToken,
  revokeActiveRefreshToken,
  revokeAllOnReuse,
} from './refresh-token.repository.ts';
import type { ClientType } from './refresh-token.repository.ts';
import { findActiveUserByLoginId, insertDefaultCategory, insertUser } from './user.repository.ts';
import type { UserRow } from './user.repository.ts';

const BCRYPT_COST = 12;
// 없는 사용자도 compare 시간을 같게 하기 위한 더미(타이밍으로 아이디 존재 노출 방지)
const DUMMY_HASH = '$2b$12$CwTycUXWue0Thq9StjUM0uJ8.2dJ0z0k9G9m1Q2v8Wj1n6H5Z5x5e';

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  clientType: ClientType;
  user: UserRow;
}

const hashToken = (token: string): Buffer => createHash('sha256').update(token).digest();

function signAccessToken(userId: string): string {
  return jwt.sign({ sub: userId }, config.jwtAccessSecret, {
    algorithm: 'HS256',
    expiresIn: config.accessTokenTtlSeconds,
    noTimestamp: true,
  });
}

export function verifyAccessToken(token: string): string | null {
  try {
    const payload = jwt.verify(token, config.jwtAccessSecret, { algorithms: ['HS256'] });
    return typeof payload === 'object' && typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

async function issueTokens(
  db: Parameters<typeof insertRefreshToken>[0],
  user: UserRow,
  clientType: ClientType,
): Promise<AuthResult> {
  const refreshToken = randomBytes(32).toString('base64url');
  await insertRefreshToken(db, {
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    clientType,
    expiresAt: new Date(Date.now() + config.refreshTokenTtlMs),
  });
  return { accessToken: signAccessToken(user.id), refreshToken, clientType, user };
}

export async function signup(input: SignupInput): Promise<AuthResult> {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);
  return withTransaction(async (tx) => {
    const user = await insertUser(tx, {
      loginId: input.loginId,
      passwordHash,
      displayName: input.displayName,
    });
    if (!user) throw new AppError('USER_LOGIN_ID_TAKEN');
    await insertDefaultCategory(tx, user.id);
    return issueTokens(tx, user, input.clientType);
  });
}

export async function login(input: LoginInput): Promise<AuthResult> {
  const found = await findActiveUserByLoginId(pool, input.loginId);
  const ok = await bcrypt.compare(input.password, found?.passwordHash ?? DUMMY_HASH);
  if (!found || !ok) throw new AppError('AUTH_INVALID_CREDENTIALS');
  const user: UserRow = { id: found.id, loginId: found.loginId, displayName: found.displayName };
  await deleteExpiredRefreshTokens(pool, user.id);
  return issueTokens(pool, user, input.clientType);
}

export async function refresh(refreshToken: string | undefined): Promise<AuthResult> {
  if (!refreshToken) throw new AppError('AUTH_REFRESH_INVALID');
  const hash = hashToken(refreshToken);
  const result = await withTransaction(async (tx) => {
    const row = await revokeActiveRefreshToken(tx, hash);
    if (!row) return null; // throw하면 ROLLBACK되므로 재사용 폐기는 트랜잭션 밖에서 한다
    const { clientType, ...user } = row;
    await deleteExpiredRefreshTokens(tx, user.id);
    return issueTokens(tx, user, clientType);
  });
  if (result) return result;
  // NFR-14: 폐기된 토큰의 재사용 = 탈취 의심. 그 사용자의 토큰을 모두 폐기한다.
  // shortcut: 동시 재발급 경합 시 정상 사용자도 전부 폐기된다, 실사용에서 보이면 폐기 후 수 초 유예 추가.
  const reusedBy = await revokeAllOnReuse(pool, hash);
  if (reusedBy) {
    console.warn(
      JSON.stringify({
        type: 'security',
        event: 'refresh_token_reuse',
        time: new Date().toISOString(),
        userId: reusedBy,
      }),
    );
  }
  throw new AppError('AUTH_REFRESH_INVALID');
}

export async function logout(refreshToken: string | undefined): Promise<void> {
  if (refreshToken) await revokeActiveRefreshToken(pool, hashToken(refreshToken));
}
