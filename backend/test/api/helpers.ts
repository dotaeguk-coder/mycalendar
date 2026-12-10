import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { TestContext } from 'node:test';
import { Router } from 'express';
import { createApp } from '../../src/app.ts';
import { config } from '../../src/config.ts';
import { pool } from '../../src/db.ts';

// T-05: 테스트는 반드시 별도 테스트 DB만 쓴다.
if (!new URL(config.databaseUrl).pathname.endsWith('_test')) {
  throw new Error('테스트는 DB 이름이 _test로 끝나는 DATABASE_URL에서만 실행할 수 있습니다.');
}

export const TEST_ME_PATH = '/api/v1/__test/me';
export const TEST_BOOM_PATH = '/api/v1/__test/boom';

export const testRouter = Router();
testRouter.get('/__test/me', (req, res) => {
  res.status(200).json({ userId: req.userId, timeZone: req.timeZone });
});
testRouter.get('/__test/boom', () => {
  throw new Error('SELECT password_hash FROM users -- boom');
});

export interface TestServer {
  baseUrl: string;
  close(): Promise<void>;
}

export async function startServer(): Promise<TestServer> {
  const server = await new Promise<Server>((resolve) => {
    const s = createApp({ testRouter }).listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    async close() {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
      await pool.end();
    },
  };
}

export interface ApiOptions {
  method?: string;
  body?: unknown;
  token?: string;
  cookie?: string;
  timeZone?: string | null;
  headers?: Record<string, string>;
}

export interface ApiResponse {
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
  headers: Headers;
}

export async function api(
  server: TestServer,
  path: string,
  options: ApiOptions = {},
): Promise<ApiResponse> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token !== undefined) headers.Authorization = `Bearer ${options.token}`;
  if (options.cookie !== undefined) headers.Cookie = options.cookie;
  if (options.timeZone !== null) headers['X-Timezone'] = options.timeZone ?? 'Asia/Seoul';
  Object.assign(headers, options.headers);

  const res = await fetch(`${server.baseUrl}${path}`, {
    method: options.method ?? (options.body !== undefined ? 'POST' : 'GET'),
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text === '' ? null : JSON.parse(text), headers: res.headers };
}

export function uniqueLoginId(): string {
  return 'u' + randomUUID().replaceAll('-', '').slice(0, 19);
}

export interface SignedUpUser {
  loginId: string;
  password: string;
  accessToken: string;
  /** Cookie 요청 헤더에 그대로 넣을 수 있는 'refreshToken=값' (WEB만, MOBILE은 null) */
  refreshCookie: string | null;
  /** MOBILE만 */
  refreshToken?: string;
  user: { id: string; loginId: string; displayName: string };
}

export function getRefreshCookie(headers: Headers): { raw: string; value: string } | null {
  const raw = headers.getSetCookie().find((line) => line.startsWith('refreshToken='));
  if (raw === undefined) return null;
  return { raw, value: raw.split(';')[0]!.slice('refreshToken='.length) };
}

export async function signupUser(
  server: TestServer,
  overrides: Partial<{
    loginId: string;
    password: string;
    displayName: string;
    clientType: 'WEB' | 'MOBILE';
  }> = {},
): Promise<SignedUpUser> {
  const input = {
    loginId: uniqueLoginId(),
    password: 'password-1234',
    displayName: '테스터',
    ...overrides,
  };
  const res = await api(server, '/api/v1/auth/signup', { body: input });
  if (res.status !== 201) {
    throw new Error(`signupUser 실패: ${res.status} ${JSON.stringify(res.body)}`);
  }
  const cookie = getRefreshCookie(res.headers);
  return {
    loginId: input.loginId,
    password: input.password,
    accessToken: res.body.accessToken,
    refreshCookie: cookie ? `refreshToken=${cookie.value}` : null,
    refreshToken: res.body.refreshToken,
    user: res.body.user,
  };
}

/** console.log/error/warn 호출 인자를 모은다. 요청 후 flushLogs()로 finish 이벤트를 기다린다. */
export function captureLogs(t: TestContext): unknown[][] {
  const calls: unknown[][] = [];
  for (const name of ['log', 'error', 'warn'] as const) {
    t.mock.method(console, name, (...args: unknown[]) => {
      calls.push(args);
    });
  }
  return calls;
}

export function flushLogs(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/** 공유 요청 + 공유 카테고리를 pool로 직접 만든다(공유 API 없이 임의 상태를 준비할 때). share_request id를 돌려준다. */
export async function insertShare(
  subscriberId: string,
  sharerId: string,
  categoryIds: string[],
  status:
    'REQUESTED' | 'APPROVED' | 'REJECTED' | 'CANCELED' | 'STOPPED' | 'UNSUBSCRIBED' = 'APPROVED',
): Promise<string> {
  const { rows } = await pool.query(
    `INSERT INTO share_requests (subscriber_id, sharer_id, message, status, decided_at)
     VALUES ($1, $2, '테스트 공유 요청', $3, CASE WHEN $3 = 'REQUESTED' THEN NULL ELSE now() END)
     RETURNING id`,
    [subscriberId, sharerId, status],
  );
  const id: string = rows[0].id;
  for (const categoryId of categoryIds) {
    await pool.query(
      `INSERT INTO share_request_categories (share_request_id, category_id, sharer_id)
       VALUES ($1, $2, $3)`,
      [id, categoryId, sharerId],
    );
  }
  return id;
}

/** POST /schedules. 201이 아니면 throw. 응답 Schedule을 돌려준다. */
export async function createSchedule(
  server: TestServer,
  user: SignedUpUser,
  body: Record<string, unknown>,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<any> {
  const res = await api(server, '/api/v1/schedules', { body, token: user.accessToken });
  if (res.status !== 201) {
    throw new Error(`createSchedule 실패: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body;
}

/** POST /share-requests. 201이 아니면 throw. share request id를 돌려준다. */
export async function requestShare(
  server: TestServer,
  subscriber: SignedUpUser,
  sharer: SignedUpUser,
  message = '같이 봐요',
): Promise<string> {
  const res = await api(server, '/api/v1/share-requests', {
    body: { loginId: sharer.loginId, message },
    token: subscriber.accessToken,
  });
  if (res.status !== 201) {
    throw new Error(`requestShare 실패: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body.id;
}

/** POST /share-requests/:id/approve. 200이 아니면 throw. */
export async function approveShare(
  server: TestServer,
  sharer: SignedUpUser,
  shareRequestId: string,
  categoryIds: string[],
): Promise<void> {
  const res = await api(server, `/api/v1/share-requests/${shareRequestId}/approve`, {
    method: 'POST',
    body: { sharedCategoryIds: categoryIds },
    token: sharer.accessToken,
  });
  if (res.status !== 200) {
    throw new Error(`approveShare 실패: ${res.status} ${JSON.stringify(res.body)}`);
  }
}

/** 사용자의 카테고리 ID를 이름으로 찾는다(DB 직접 조회, 소유자 조건). */
export async function categoryIdByName(user: SignedUpUser, name: string): Promise<string> {
  const { rows } = await pool.query('SELECT id FROM categories WHERE owner_id = $1 AND name = $2', [
    user.user.id,
    name,
  ]);
  if (rows.length !== 1) throw new Error(`카테고리 없음: ${name}`);
  return rows[0].id;
}

/** 오늘(KST) 기준 상대 날짜 'YYYY-MM-DD' */
export function kstDate(offsetDays: number): string {
  return Temporal.Now.plainDateISO('Asia/Seoul').add({ days: offsetDays }).toString();
}

export function auth(user: SignedUpUser): { token: string } {
  return { token: user.accessToken };
}
