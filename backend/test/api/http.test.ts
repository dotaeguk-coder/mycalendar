import assert from 'node:assert/strict';
import { request } from 'node:http';
import type { IncomingHttpHeaders } from 'node:http';
import { after, before, describe, it } from 'node:test';
import type { TestContext } from 'node:test';
import { config } from '../../src/config.ts';
import {
  TEST_BOOM_PATH,
  TEST_ME_PATH,
  api,
  captureLogs,
  flushLogs,
  signupUser,
  startServer,
} from './helpers.ts';
import type { TestServer } from './helpers.ts';

function rawRequest(
  server: TestServer,
  path: string,
  method: string,
  headers: Record<string, string>,
): Promise<{ status: number; headers: IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const req = request(`${server.baseUrl}${path}`, { method, headers }, (res) => {
      res.resume();
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('BE-01 공통 HTTP', () => {
  let server: TestServer;
  before(async () => {
    server = await startServer();
  });
  after(async () => {
    await server.close();
  });

  it('N-07 /api/v1 밖의 없는 경로는 404 NOT_FOUND', async () => {
    const res = await api(server, '/없는경로', { timeZone: null });
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
    assert.equal(typeof res.body.error.message, 'string');
    assert.deepEqual(Object.keys(res.body), ['error']);
  });

  it('N-07 인증된 없는 /api/v1 경로는 404 NOT_FOUND', async () => {
    const user = await signupUser(server);
    const res = await api(server, '/api/v1/없는경로', { token: user.accessToken });
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  it('N-07 인증 없이 부른 없는 /api/v1 경로는 404가 아니라 401 AUTH_REQUIRED', async () => {
    const res = await api(server, '/api/v1/아무거나');
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'AUTH_REQUIRED');
  });

  it('S-10 처리되지 않은 예외는 500 INTERNAL_ERROR이고 스택·SQL이 없다', async (t: TestContext) => {
    const logs = captureLogs(t);
    const user = await signupUser(server);
    const res = await api(server, TEST_BOOM_PATH, { token: user.accessToken });
    await flushLogs();
    assert.equal(res.status, 500);
    assert.deepEqual(res.body, {
      error: { code: 'INTERNAL_ERROR', message: '일시적인 오류가 발생했습니다.' },
    });
    const text = JSON.stringify(res.body);
    assert.ok(!text.includes('SELECT'));
    assert.ok(!text.includes('password_hash'));
    assert.ok(!text.includes('at '));
    // 서버 로그에는 type:'error' 한 줄이 남는다.
    const errorLogs = logs
      .map((args) => args[0])
      .filter((a): a is string => typeof a === 'string' && a.includes('"type":"error"'));
    assert.equal(errorLogs.length, 1);
    assert.equal(JSON.parse(errorLogs[0]!).type, 'error');
  });

  it('S-11 요청 로그는 JSON 한 줄이고 헤더·본문·토큰이 없다', async (t: TestContext) => {
    const user = await signupUser(server);
    const logs = captureLogs(t);
    const cookie = 'refreshToken=cookie-secret-value';
    const res = await api(server, `${TEST_ME_PATH}?secretQuery=query-secret-value`, {
      token: user.accessToken,
      cookie,
    });
    await flushLogs();
    assert.equal(res.status, 200);

    const lines = logs
      .map((args) => args[0])
      .filter((a): a is string => typeof a === 'string' && a.includes('"type":"request"'));
    assert.equal(lines.length, 1);
    const line = lines[0]!;
    assert.ok(!line.includes('\n'));
    const entry = JSON.parse(line);
    assert.deepEqual(Object.keys(entry).sort(), [
      'durationMs',
      'method',
      'path',
      'requestId',
      'status',
      'time',
      'type',
      'userId',
    ]);
    assert.equal(entry.type, 'request');
    assert.equal(entry.method, 'GET');
    assert.equal(entry.path, TEST_ME_PATH);
    assert.equal(entry.status, 200);
    assert.equal(entry.userId, user.user.id);
    assert.ok(Number.isInteger(entry.durationMs) && entry.durationMs >= 0);
    assert.ok(!Number.isNaN(Date.parse(entry.time)));
    assert.match(entry.requestId, /^[0-9a-f-]{36}$/);
    for (const secret of [
      user.accessToken,
      'Bearer',
      'cookie-secret-value',
      'query-secret-value',
    ]) {
      assert.ok(!line.includes(secret), `로그에 ${secret} 포함`);
    }
  });

  it('S-11 로그인하지 않은 요청 로그의 userId는 null이고 본문 값은 남지 않는다', async (t: TestContext) => {
    const logs = captureLogs(t);
    const res = await api(server, '/api/v1/auth/login', {
      body: { loginId: 'nobody-here', password: 'body-secret-value' },
    });
    await flushLogs();
    assert.equal(res.status, 401);
    const lines = logs
      .map((args) => args[0])
      .filter((a): a is string => typeof a === 'string' && a.includes('"type":"request"'));
    assert.equal(lines.length, 1);
    assert.equal(JSON.parse(lines[0]!).userId, null);
    assert.equal(JSON.parse(lines[0]!).status, 401);
    assert.ok(!lines[0]!.includes('body-secret-value'));
  });

  it('S-06 CORS_ORIGIN이 아닌 Origin에는 Access-Control-Allow-Origin이 없다', async () => {
    const allowed = config.corsOrigin;
    const denied = 'http://evil.example';

    const ok = await rawRequest(server, '/없는경로', 'GET', { Origin: allowed });
    assert.equal(ok.headers['access-control-allow-origin'], allowed);
    assert.equal(ok.headers['access-control-allow-credentials'], 'true');

    const no = await rawRequest(server, '/없는경로', 'GET', { Origin: denied });
    assert.equal(no.headers['access-control-allow-origin'], undefined);

    const noOrigin = await rawRequest(server, '/없는경로', 'GET', {});
    assert.equal(noOrigin.headers['access-control-allow-origin'], undefined);

    const preflightHeaders = {
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,x-timezone,content-type',
    };
    const preOk = await rawRequest(server, '/api/v1/auth/login', 'OPTIONS', {
      Origin: allowed,
      ...preflightHeaders,
    });
    assert.ok(preOk.status >= 200 && preOk.status < 300);
    assert.equal(preOk.headers['access-control-allow-origin'], allowed);
    assert.equal(preOk.headers['access-control-allow-credentials'], 'true');

    const preNo = await rawRequest(server, '/api/v1/auth/login', 'OPTIONS', {
      Origin: denied,
      ...preflightHeaders,
    });
    assert.equal(preNo.headers['access-control-allow-origin'], undefined);
  });

  it('S-08 잘못된 JSON 본문은 400 VALIDATION_ERROR', async () => {
    const res = await fetch(`${server.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad json',
    });
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.ok(!JSON.stringify(body).includes('SyntaxError'));
  });

  it('S-08 본문이 없거나 객체가 아니면 400 VALIDATION_ERROR', async () => {
    const empty = await api(server, '/api/v1/auth/signup', { method: 'POST' });
    assert.equal(empty.status, 400);
    assert.equal(empty.body.error.code, 'VALIDATION_ERROR');

    const array = await api(server, '/api/v1/auth/signup', { body: [] });
    assert.equal(array.status, 400);
    assert.equal(array.body.error.code, 'VALIDATION_ERROR');
    assert.equal(typeof array.body.error.message, 'string');
  });

  it('S-13 X-Timezone이 없거나 IANA 이름이 아니면(Mars/Phobos, +09:00) 400 TIMEZONE_INVALID', async () => {
    const user = await signupUser(server);
    for (const timeZone of [null, '', 'Mars/Phobos', '+09:00', '9', 'Asia/Seoul; DROP']) {
      const res = await api(server, TEST_ME_PATH, { token: user.accessToken, timeZone });
      assert.equal(res.status, 400, `timeZone=${timeZone}`);
      assert.equal(res.body.error.code, 'TIMEZONE_INVALID', `timeZone=${timeZone}`);
    }
  });

  it('S-13 인증이 X-Timezone 검사보다 먼저다(토큰 없고 타임존도 틀리면 401)', async () => {
    const res = await api(server, TEST_ME_PATH, { timeZone: 'Mars/Phobos' });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'AUTH_REQUIRED');
  });

  it('S-13 유효한 X-Timezone은 req.timeZone으로 전달된다', async () => {
    const user = await signupUser(server);
    for (const timeZone of ['Asia/Seoul', 'America/New_York', 'UTC']) {
      const res = await api(server, TEST_ME_PATH, { token: user.accessToken, timeZone });
      assert.equal(res.status, 200, `timeZone=${timeZone}`);
      assert.deepEqual(res.body, { userId: user.user.id, timeZone });
    }
  });

  it('S-13 인증 API는 X-Timezone 없이도 동작한다', async () => {
    const res = await api(server, '/api/v1/auth/login', {
      body: { loginId: 'nobody-here', password: 'x' },
      timeZone: null,
    });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'AUTH_INVALID_CREDENTIALS');
  });
});
