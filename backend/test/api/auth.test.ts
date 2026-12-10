import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import type { TestContext } from 'node:test';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config.ts';
import { pool } from '../../src/db.ts';
import {
  TEST_ME_PATH,
  api,
  captureLogs,
  flushLogs,
  getRefreshCookie,
  signupUser,
  startServer,
  uniqueLoginId,
} from './helpers.ts';
import type { TestServer } from './helpers.ts';

const SIGNUP = '/api/v1/auth/signup';
const LOGIN = '/api/v1/auth/login';
const REFRESH = '/api/v1/auth/refresh';
const LOGOUT = '/api/v1/auth/logout';

const b64url = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
const nowSec = () => Math.floor(Date.now() / 1000);

async function countRows(sql: string, params: unknown[]): Promise<number> {
  const { rows } = await pool.query(sql, params);
  return Number(rows[0].count);
}

// 사용자의 Refresh Token을 모두 만료 상태로 만든다(expires_at > created_at 제약 때문에 둘 다 과거로).
async function expireTokens(userId: string): Promise<void> {
  await pool.query(
    `UPDATE refresh_tokens
        SET created_at = now() - interval '15 days', expires_at = now() - interval '1 day'
      WHERE user_id = $1`,
    [userId],
  );
}

describe('BE-02 · BE-03 인증 API', () => {
  let server: TestServer;
  before(async () => {
    server = await startServer();
  });
  after(async () => {
    await server.close();
  });

  // ---------- 가입 ----------

  it('FR-01 가입하면 201과 토큰·사용자를 주고 기본 카테고리 1개만 생긴다', async () => {
    const loginId = uniqueLoginId();
    // 인증 API는 X-Timezone을 검사하지 않는다.
    const res = await api(server, SIGNUP, {
      body: { loginId, password: 'password-1234', displayName: '홍길동' },
      timeZone: null,
    });
    assert.equal(res.status, 201);
    assert.equal(typeof res.body.accessToken, 'string');
    assert.equal(res.body.refreshToken, undefined);
    assert.equal(res.body.user.loginId, loginId);
    assert.equal(res.body.user.displayName, '홍길동');
    assert.deepEqual(Object.keys(res.body.user).sort(), ['displayName', 'id', 'loginId']);
    assert.ok(!JSON.stringify(res.body).includes('password'));

    const cookie = getRefreshCookie(res.headers);
    assert.ok(cookie, 'Set-Cookie에 refreshToken이 있어야 한다');
    assert.match(cookie.value, /^[A-Za-z0-9_-]{43}$/);
    assert.match(cookie.raw, /;\s*HttpOnly/i);
    assert.match(cookie.raw, /;\s*Secure/i);
    assert.match(cookie.raw, /;\s*SameSite=None/i);
    assert.match(cookie.raw, /;\s*Partitioned/i);
    assert.match(cookie.raw, /;\s*Path=\/api\/v1\/auth(;|$)/i);

    const { rows } = await pool.query(
      'SELECT name, is_default FROM categories WHERE owner_id = $1',
      [res.body.user.id],
    );
    assert.deepEqual(rows, [{ name: '기본', is_default: true }]);
  });

  it('FR-01 가입한 사용자는 clientType 기본값 WEB으로 Refresh Token을 해시로 저장한다', async () => {
    const user = await signupUser(server);
    const { rows } = await pool.query(
      `SELECT client_type, octet_length(token_hash) AS len,
              EXTRACT(EPOCH FROM expires_at - created_at)::float8 AS ttl
         FROM refresh_tokens WHERE user_id = $1`,
      [user.user.id],
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].client_type, 'WEB');
    assert.equal(rows[0].len, 32);
    // 14일(EQ-03), 앱 시계와 DB 시계 차이를 감안해 ±60초
    assert.ok(Math.abs(rows[0].ttl - 14 * 24 * 3600) < 60, `ttl=${rows[0].ttl}`);
  });

  it('FR-01 이미 있는 아이디로 가입하면 409 USER_LOGIN_ID_TAKEN이고 사용자 행이 늘지 않는다', async () => {
    const first = await signupUser(server);
    const res = await api(server, SIGNUP, {
      body: { loginId: first.loginId, password: 'another-pass-1', displayName: '다른사람' },
    });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'USER_LOGIN_ID_TAKEN');
    assert.equal(res.headers.getSetCookie().length, 0);
    assert.equal(
      await countRows('SELECT count(*) FROM users WHERE login_id = $1', [first.loginId]),
      1,
    );
    assert.equal(
      await countRows('SELECT count(*) FROM categories WHERE owner_id = $1', [first.user.id]),
      1,
    );
  });

  it('BR-48 가입 입력 검증 위반은 400 VALIDATION_ERROR', async () => {
    const valid: Record<string, unknown> = { password: 'password-1234', displayName: '테스터' };
    const cases: Record<string, Record<string, unknown>> = {
      '아이디 3자': { loginId: 'abc' },
      '아이디 밑줄': { loginId: 'user_a' },
      '아이디 한글': { loginId: '한글아이디네글자' },
      '아이디 21자': { loginId: 'a'.repeat(21) },
      '아이디 공백': { loginId: 'ab cd' },
      '아이디 누락': { loginId: undefined },
      '비밀번호 7자': { loginId: 'PLACEHOLDER', password: '1234567' },
      '비밀번호 73바이트': { loginId: 'PLACEHOLDER', password: 'a'.repeat(73) },
      '비밀번호 멀티바이트 75바이트': { loginId: 'PLACEHOLDER', password: '가'.repeat(25) },
      '비밀번호 누락': { loginId: 'PLACEHOLDER', password: undefined },
      '표시 이름 빈 값': { loginId: 'PLACEHOLDER', displayName: '' },
      '표시 이름 21자': { loginId: 'PLACEHOLDER', displayName: '가'.repeat(21) },
      '표시 이름 누락': { loginId: 'PLACEHOLDER', displayName: undefined },
      'clientType 허용 외 값': { loginId: 'PLACEHOLDER', clientType: 'DESKTOP' },
      '문자열이 아닌 비밀번호': { loginId: 'PLACEHOLDER', password: 12345678 },
    };
    for (const [name, patch] of Object.entries(cases)) {
      const body = { ...valid, ...patch };
      if (body.loginId === 'PLACEHOLDER') body.loginId = uniqueLoginId();
      const res = await api(server, SIGNUP, { body });
      assert.equal(res.status, 400, name);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR', name);
      assert.equal(typeof res.body.error.message, 'string', name);
      assert.ok(res.body.error.message.length > 0, name);
      assert.equal(res.headers.getSetCookie().length, 0, name);
      if (typeof body.loginId === 'string') {
        assert.equal(
          await countRows('SELECT count(*) FROM users WHERE login_id = $1', [body.loginId]),
          0,
          `${name}: 사용자가 만들어지면 안 된다`,
        );
      }
    }
  });

  it('BR-48 가입 입력 경계값(4·20자 아이디, 8자·72바이트 비밀번호, 1·20자 이름)은 통과한다', async () => {
    const id20 = uniqueLoginId();
    assert.equal(id20.length, 20);
    const id4 = uniqueLoginId().slice(0, 4);
    const cases = [
      { loginId: id20, password: 'a'.repeat(72), displayName: '가'.repeat(20) },
      { loginId: id4, password: '12345678', displayName: 'x' },
    ];
    for (const body of cases) {
      const res = await api(server, SIGNUP, { body });
      // 4자 아이디는 UUID 앞 4자가 우연히 겹칠 확률이 극히 낮지만 겹치면 409
      assert.ok([201, 409].includes(res.status), `${body.loginId} → ${res.status}`);
      if (body.loginId === id20) assert.equal(res.status, 201);
    }
  });

  // ---------- 로그인 ----------

  it('FR-01 올바른 아이디·비밀번호로 로그인하면 200과 토큰·사용자·쿠키를 준다', async () => {
    const user = await signupUser(server);
    const res = await api(server, LOGIN, {
      body: { loginId: user.loginId, password: user.password },
      timeZone: null,
    });
    assert.equal(res.status, 200);
    assert.equal(typeof res.body.accessToken, 'string');
    assert.equal(res.body.refreshToken, undefined);
    assert.deepEqual(res.body.user, user.user);
    const cookie = getRefreshCookie(res.headers);
    assert.ok(cookie);
    assert.notEqual(`refreshToken=${cookie.value}`, user.refreshCookie);
    // 로그인은 카테고리를 더 만들지 않는다.
    assert.equal(
      await countRows('SELECT count(*) FROM categories WHERE owner_id = $1', [user.user.id]),
      1,
    );
  });

  it('FR-01 로그인 입력이 비어 있으면 400 VALIDATION_ERROR', async () => {
    for (const body of [{}, { loginId: '', password: 'x' }, { loginId: 'x', password: '' }]) {
      const res = await api(server, LOGIN, { body });
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    }
  });

  it('FR-01 없는 아이디·틀린 비밀번호·탈퇴 사용자 로그인은 같은 401 AUTH_INVALID_CREDENTIALS와 같은 메시지', async () => {
    const active = await signupUser(server);
    const withdrawn = await signupUser(server);
    await pool.query('UPDATE users SET withdrawn_at = now() WHERE id = $1', [withdrawn.user.id]);

    const attempts = [
      { loginId: uniqueLoginId(), password: 'password-1234' }, // 없는 아이디
      { loginId: active.loginId, password: 'wrong-password' }, // 틀린 비밀번호
      { loginId: withdrawn.loginId, password: withdrawn.password }, // 탈퇴(비밀번호는 맞음)
    ];
    const results = [];
    for (const body of attempts) {
      const res = await api(server, LOGIN, { body });
      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, 'AUTH_INVALID_CREDENTIALS');
      assert.equal(res.headers.getSetCookie().length, 0);
      results.push(res.body);
    }
    assert.deepEqual(results[1], results[0]);
    assert.deepEqual(results[2], results[0]);
  });

  it('NFR-05 비밀번호는 $2b$12$ 해시로 저장되고 로그에 비밀번호·토큰이 없다', async (t: TestContext) => {
    const logs = captureLogs(t);
    const password = 'plain-pass-Zx9!unique';
    const user = await signupUser(server, { password });
    const login = await api(server, LOGIN, { body: { loginId: user.loginId, password } });
    await api(server, LOGIN, { body: { loginId: user.loginId, password: 'wrong-Zx9!unique' } });
    await api(server, REFRESH, { method: 'POST', cookie: user.refreshCookie! });
    await flushLogs();

    const { rows } = await pool.query('SELECT password_hash FROM users WHERE id = $1', [
      user.user.id,
    ]);
    assert.match(rows[0].password_hash, /^\$2b\$12\$/);
    assert.ok(!rows[0].password_hash.includes(password));

    const logText = JSON.stringify(logs);
    assert.ok(logs.length >= 4, '요청 로그가 남아야 한다');
    for (const secret of [
      password,
      'wrong-Zx9!unique',
      user.accessToken,
      login.body.accessToken,
      user.refreshCookie!.slice('refreshToken='.length),
      getRefreshCookie(login.headers)!.value,
    ]) {
      assert.ok(!logText.includes(secret), '로그에 비밀 값이 있다');
    }
  });

  it('NFR-15 MOBILE 로그인은 본문에 refreshToken을 주고 쿠키가 없으며 그 값으로 본문 재발급이 200이다', async () => {
    const user = await signupUser(server);
    const login = await api(server, LOGIN, {
      body: { loginId: user.loginId, password: user.password, clientType: 'MOBILE' },
    });
    assert.equal(login.status, 200);
    assert.match(login.body.refreshToken, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(login.headers.getSetCookie().length, 0);

    const refreshed = await api(server, REFRESH, {
      body: { refreshToken: login.body.refreshToken },
    });
    assert.equal(refreshed.status, 200);
    assert.equal(typeof refreshed.body.accessToken, 'string');
    assert.match(refreshed.body.refreshToken, /^[A-Za-z0-9_-]{43}$/);
    assert.notEqual(refreshed.body.refreshToken, login.body.refreshToken);
    assert.equal(refreshed.headers.getSetCookie().length, 0);
    assert.deepEqual(refreshed.body.user, user.user);

    // 이전 값은 폐기됐다.
    const again = await api(server, REFRESH, { body: { refreshToken: login.body.refreshToken } });
    assert.equal(again.status, 401);
  });

  it('NFR-15 MOBILE 가입도 본문에 refreshToken을 주고 쿠키가 없다', async () => {
    const user = await signupUser(server, { clientType: 'MOBILE' });
    assert.equal(user.refreshCookie, null);
    assert.match(user.refreshToken!, /^[A-Za-z0-9_-]{43}$/);
    const { rows } = await pool.query('SELECT client_type FROM refresh_tokens WHERE user_id = $1', [
      user.user.id,
    ]);
    assert.deepEqual(rows, [{ client_type: 'MOBILE' }]);
  });

  // ---------- Access Token ----------

  it('S-03 Access Token 클레임은 sub·exp뿐이고 유효 15분이다', async () => {
    const t0 = nowSec();
    const user = await signupUser(server);
    const t1 = nowSec();
    const [h, p] = user.accessToken.split('.');
    const header = JSON.parse(Buffer.from(h!, 'base64url').toString());
    const payload = JSON.parse(Buffer.from(p!, 'base64url').toString());
    assert.equal(header.alg, 'HS256');
    assert.deepEqual(Object.keys(payload).sort(), ['exp', 'sub']);
    assert.equal(payload.sub, user.user.id);
    assert.ok(payload.exp >= t0 + 900 && payload.exp <= t1 + 900, `exp=${payload.exp}`);
  });

  it('S-03 alg none 토큰은 401', async () => {
    const user = await signupUser(server);
    const unsigned = `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({ sub: user.user.id, exp: nowSec() + 900 })}.`;
    const res = await api(server, TEST_ME_PATH, { token: unsigned });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'AUTH_REQUIRED');
  });

  it('BR-01 토큰 없이 보호 API를 호출하면 401 AUTH_REQUIRED', async () => {
    const user = await signupUser(server);
    const noToken = await api(server, TEST_ME_PATH);
    assert.equal(noToken.status, 401);
    assert.equal(noToken.body.error.code, 'AUTH_REQUIRED');

    const unknownPath = await api(server, '/api/v1/categories');
    assert.equal(unknownPath.status, 401);
    assert.equal(unknownPath.body.error.code, 'AUTH_REQUIRED');

    for (const authorization of [
      'Bearer',
      'Bearer ',
      'Bearer garbage',
      `Basic ${user.accessToken}`,
    ]) {
      const res = await api(server, TEST_ME_PATH, { headers: { Authorization: authorization } });
      assert.equal(res.status, 401, authorization);
      assert.equal(res.body.error.code, 'AUTH_REQUIRED', authorization);
    }

    // 쿠키의 Refresh Token으로는 보호 API를 쓸 수 없다.
    const cookieOnly = await api(server, TEST_ME_PATH, { cookie: user.refreshCookie! });
    assert.equal(cookieOnly.status, 401);

    // 대조: 유효한 토큰은 통과한다.
    const ok = await api(server, TEST_ME_PATH, { token: user.accessToken });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.userId, user.user.id);
  });

  it('NFR-13 exp가 지난 Access Token은 401 AUTH_REQUIRED', async () => {
    const user = await signupUser(server);
    const expired = jwt.sign({ sub: user.user.id, exp: nowSec() - 10 }, config.jwtAccessSecret, {
      algorithm: 'HS256',
      noTimestamp: true,
    });
    const res = await api(server, TEST_ME_PATH, { token: expired });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'AUTH_REQUIRED');

    // 대조: 같은 키·같은 방식으로 exp만 미래면 통과한다.
    const valid = jwt.sign({ sub: user.user.id, exp: nowSec() + 60 }, config.jwtAccessSecret, {
      algorithm: 'HS256',
      noTimestamp: true,
    });
    assert.equal((await api(server, TEST_ME_PATH, { token: valid })).status, 200);
  });

  it('NFR-13 다른 비밀 키로 서명한 Access Token은 401 AUTH_REQUIRED', async () => {
    const user = await signupUser(server);
    const forged = jwt.sign(
      { sub: user.user.id, exp: nowSec() + 900 },
      randomBytes(32).toString('base64url'),
      { algorithm: 'HS256', noTimestamp: true },
    );
    const res = await api(server, TEST_ME_PATH, { token: forged });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'AUTH_REQUIRED');
  });

  // ---------- 재발급 ----------

  it('NFR-14 재발급하면 새 Refresh Token이 이전과 다르고 이전 토큰 재발급은 401 AUTH_REFRESH_INVALID', async () => {
    const user = await signupUser(server);
    const res = await api(server, REFRESH, { method: 'POST', cookie: user.refreshCookie! });
    assert.equal(res.status, 200);
    assert.equal(typeof res.body.accessToken, 'string');
    assert.equal(res.body.refreshToken, undefined);
    assert.deepEqual(res.body.user, user.user);
    const next = getRefreshCookie(res.headers);
    assert.ok(next);
    assert.match(next.raw, /;\s*HttpOnly/i);
    assert.match(next.raw, /;\s*Path=\/api\/v1\/auth(;|$)/i);
    assert.notEqual(`refreshToken=${next.value}`, user.refreshCookie);

    // 새 Access Token은 보호 API에서 통과한다.
    assert.equal((await api(server, TEST_ME_PATH, { token: res.body.accessToken })).status, 200);

    // 새 토큰은 사용 가능하고(rotation), 사용자당 폐기 이력이 남는다.
    const again = await api(server, REFRESH, {
      method: 'POST',
      cookie: `refreshToken=${next.value}`,
    });
    assert.equal(again.status, 200);
    assert.equal(
      await countRows(
        'SELECT count(*) FROM refresh_tokens WHERE user_id = $1 AND revoked_at IS NOT NULL',
        [user.user.id],
      ),
      2,
    );

    // 이전 토큰은 사용 불가(재사용은 BE-13에서 전체 폐기로 이어진다).
    const reuse = await api(server, REFRESH, { method: 'POST', cookie: user.refreshCookie! });
    assert.equal(reuse.status, 401);
    assert.equal(reuse.body.error.code, 'AUTH_REFRESH_INVALID');
  });

  it('NFR-14 쿠키와 본문이 둘 다 오면 쿠키가 우선한다', async () => {
    const user = await signupUser(server);
    const res = await api(server, REFRESH, {
      cookie: user.refreshCookie!,
      body: { refreshToken: 'invalid-token-in-body' },
    });
    assert.equal(res.status, 200);
  });

  it('NFR-14 재발급 응답 방식은 저장된 clientType을 따른다', async () => {
    const web = await signupUser(server);
    const webToken = web.refreshCookie!.slice('refreshToken='.length);
    const viaBody = await api(server, REFRESH, { body: { refreshToken: webToken } });
    assert.equal(viaBody.status, 200);
    assert.equal(viaBody.body.refreshToken, undefined);
    assert.ok(getRefreshCookie(viaBody.headers));

    const mobile = await signupUser(server, { clientType: 'MOBILE' });
    const viaCookie = await api(server, REFRESH, {
      method: 'POST',
      cookie: `refreshToken=${mobile.refreshToken}`,
    });
    assert.equal(viaCookie.status, 200);
    assert.equal(typeof viaCookie.body.refreshToken, 'string');
    assert.equal(getRefreshCookie(viaCookie.headers), null);
  });

  it('NFR-14 토큰이 없거나 모르는 값이거나 탈퇴 사용자의 Refresh Token은 401 AUTH_REFRESH_INVALID', async () => {
    const withdrawn = await signupUser(server);
    await pool.query('UPDATE users SET withdrawn_at = now() WHERE id = $1', [withdrawn.user.id]);
    const attempts = [
      {},
      { body: {} },
      { cookie: 'refreshToken=' },
      { cookie: `refreshToken=${randomBytes(32).toString('base64url')}` },
      { body: { refreshToken: 'x' } },
      { cookie: withdrawn.refreshCookie! },
    ];
    for (const options of attempts) {
      const res = await api(server, REFRESH, { method: 'POST', ...options });
      assert.equal(res.status, 401, JSON.stringify(options));
      assert.equal(res.body.error.code, 'AUTH_REFRESH_INVALID', JSON.stringify(options));
    }
  });

  it('NFR-14 만료된 Refresh Token은 401', async () => {
    const user = await signupUser(server);
    await expireTokens(user.user.id);
    const res = await api(server, REFRESH, { method: 'POST', cookie: user.refreshCookie! });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'AUTH_REFRESH_INVALID');
  });

  it('EQ-06 로그인하면 그 사용자의 만료 Refresh Token 행이 지워진다', async () => {
    const user = await signupUser(server);
    const other = await signupUser(server);
    await expireTokens(user.user.id);
    await expireTokens(other.user.id);

    const res = await api(server, LOGIN, {
      body: { loginId: user.loginId, password: user.password },
    });
    assert.equal(res.status, 200);
    assert.equal(
      await countRows(
        'SELECT count(*) FROM refresh_tokens WHERE user_id = $1 AND expires_at <= now()',
        [user.user.id],
      ),
      0,
    );
    assert.equal(
      await countRows('SELECT count(*) FROM refresh_tokens WHERE user_id = $1', [user.user.id]),
      1,
    );
    // 다른 사용자의 행은 건드리지 않는다.
    assert.equal(
      await countRows('SELECT count(*) FROM refresh_tokens WHERE user_id = $1', [other.user.id]),
      1,
    );
  });

  it('EQ-06 재발급하면 그 사용자의 만료 Refresh Token 행이 지워진다', async () => {
    const user = await signupUser(server);
    await pool.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, client_type, created_at, expires_at)
       VALUES ($1, $2, 'WEB', now() - interval '20 days', now() - interval '6 days')`,
      [user.user.id, randomBytes(32)],
    );
    const res = await api(server, REFRESH, { method: 'POST', cookie: user.refreshCookie! });
    assert.equal(res.status, 200);
    assert.equal(
      await countRows(
        'SELECT count(*) FROM refresh_tokens WHERE user_id = $1 AND expires_at <= now()',
        [user.user.id],
      ),
      0,
    );
  });

  // ---------- 로그아웃 ----------

  it('NFR-16 로그아웃하면 204이고 그 토큰으로 재발급은 401', async () => {
    const user = await signupUser(server);
    const out = await api(server, LOGOUT, { method: 'POST', cookie: user.refreshCookie! });
    assert.equal(out.status, 204);
    assert.equal(out.body, null);
    assert.ok(getRefreshCookie(out.headers));

    const res = await api(server, REFRESH, { method: 'POST', cookie: user.refreshCookie! });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'AUTH_REFRESH_INVALID');
    assert.equal(
      await countRows(
        'SELECT count(*) FROM refresh_tokens WHERE user_id = $1 AND revoked_at IS NULL',
        [user.user.id],
      ),
      0,
    );
  });

  it('NFR-16 MOBILE은 본문 토큰으로 로그아웃하고 그 토큰으로 재발급은 401', async () => {
    const user = await signupUser(server, { clientType: 'MOBILE' });
    const out = await api(server, LOGOUT, { body: { refreshToken: user.refreshToken } });
    assert.equal(out.status, 204);
    const res = await api(server, REFRESH, { body: { refreshToken: user.refreshToken } });
    assert.equal(res.status, 401);
  });

  it('S-04 로그아웃은 토큰이 없어도 204이고 Max-Age=0 쿠키를 보낸다', async () => {
    for (const options of [{}, { cookie: 'refreshToken=unknown-token' }, { body: {} }]) {
      const res = await api(server, LOGOUT, { method: 'POST', ...options });
      assert.equal(res.status, 204, JSON.stringify(options));
      assert.equal(res.body, null);
      const cookie = getRefreshCookie(res.headers);
      assert.ok(cookie, JSON.stringify(options));
      assert.equal(cookie.value, '');
      assert.match(cookie.raw, /Max-Age=0/i);
      assert.match(cookie.raw, /;\s*Path=\/api\/v1\/auth(;|$)/i);
    }
  });

  // ---------- BE-13 재사용 감지·로그인 제한 ----------

  const refreshWith = (cookie: string) => api(server, REFRESH, { method: 'POST', cookie });
  const loginWith = (loginId: string, password: string) =>
    api(server, LOGIN, { body: { loginId, password } });

  it('NFR-14 같은 사용자의 T1·T2 중 T1을 재발급한 뒤 이전 T1을 다시 쓰면 401이고 이어서 T2·새 T1도 401, 유효 토큰 0건, 다른 사용자 토큰은 그대로 (SC-02 A3)', async (t: TestContext) => {
    const logs = captureLogs(t);
    const user = await signupUser(server);
    const other = await signupUser(server);
    const t1 = user.refreshCookie!;
    const login = await loginWith(user.loginId, user.password);
    assert.equal(login.status, 200);
    const t2 = `refreshToken=${getRefreshCookie(login.headers)!.value}`;

    const rotated = await refreshWith(t1);
    assert.equal(rotated.status, 200);
    const newT1 = `refreshToken=${getRefreshCookie(rotated.headers)!.value}`;

    const reuse = await refreshWith(t1);
    assert.equal(reuse.status, 401);
    assert.equal(reuse.body.error.code, 'AUTH_REFRESH_INVALID');
    for (const cookie of [t2, newT1]) {
      const res = await refreshWith(cookie);
      assert.equal(res.status, 401, cookie);
      assert.equal(res.body.error.code, 'AUTH_REFRESH_INVALID');
    }
    assert.equal(
      await countRows(
        'SELECT count(*) FROM refresh_tokens WHERE user_id = $1 AND revoked_at IS NULL',
        [user.user.id],
      ),
      0,
    );
    // 다른 사용자는 영향이 없다
    assert.equal((await refreshWith(other.refreshCookie!)).status, 200);

    await flushLogs();
    const reuseLogs = logs.filter((args) => JSON.stringify(args).includes('refresh_token_reuse'));
    assert.equal(reuseLogs.length, 1);
    const entry = JSON.parse(reuseLogs[0]![0] as string);
    assert.equal(entry.type, 'security');
    assert.equal(entry.event, 'refresh_token_reuse');
    assert.equal(entry.userId, user.user.id);
    const logText = JSON.stringify(logs);
    for (const cookie of [t1, t2, newT1]) {
      assert.ok(!logText.includes(cookie.slice('refreshToken='.length)), '로그에 토큰이 있다');
    }
  });

  it('NFR-08 같은 아이디·IP로 5번 틀리면 6번째부터 429 AUTH_TOO_MANY_ATTEMPTS이고 올바른 비밀번호도 429·쿠키 없음, 다른 아이디는 영향 없음 (SC-02 E1)', async () => {
    const user = await signupUser(server);
    const other = await signupUser(server);
    for (let i = 1; i <= 5; i++) {
      const res = await loginWith(user.loginId, 'wrong-password-1');
      assert.equal(res.status, 401, `${i}번째`);
      assert.equal(res.body.error.code, 'AUTH_INVALID_CREDENTIALS');
    }
    const sixth = await loginWith(user.loginId, 'wrong-password-1');
    assert.equal(sixth.status, 429);
    assert.equal(sixth.body.error.code, 'AUTH_TOO_MANY_ATTEMPTS');

    const correct = await loginWith(user.loginId, user.password);
    assert.equal(correct.status, 429);
    assert.equal(correct.body.error.code, 'AUTH_TOO_MANY_ATTEMPTS');
    assert.equal(getRefreshCookie(correct.headers), null);
    assert.equal(correct.body.accessToken, undefined);

    assert.equal((await loginWith(other.loginId, other.password)).status, 200);
  });

  it('NFR-08 1분이 지나면 다시 로그인되고 성공하면 횟수가 초기화된다', async (t: TestContext) => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
    const user = await signupUser(server);
    for (let i = 0; i < 5; i++) await loginWith(user.loginId, 'wrong-password-1');
    assert.equal((await loginWith(user.loginId, user.password)).status, 429);

    t.mock.timers.tick(60_000);
    assert.equal((await loginWith(user.loginId, user.password)).status, 200);

    // 성공하면 카운터가 지워져 다시 5번까지 401이다
    const user2 = await signupUser(server);
    for (let i = 0; i < 4; i++) {
      assert.equal((await loginWith(user2.loginId, 'wrong-password-1')).status, 401);
    }
    assert.equal((await loginWith(user2.loginId, user2.password)).status, 200);
    for (let i = 0; i < 5; i++) {
      assert.equal((await loginWith(user2.loginId, 'wrong-password-1')).status, 401, `${i + 1}`);
    }
    assert.equal((await loginWith(user2.loginId, 'wrong-password-1')).status, 429);
  });
});
