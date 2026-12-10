import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

// 가정: 실행 cwd가 backend이고 .env.test 값이 process.env에 들어 있다.
const backendDir = resolve(import.meta.dirname, '..');
const GOOD_SECRET = 'S'.repeat(32);

function childEnv(overrides: Record<string, string | undefined>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    JWT_ACCESS_SECRET: GOOD_SECRET,
    CORS_ORIGIN: 'http://localhost:5173',
    PORT: '0',
    NODE_ENV: 'test',
  };
  delete env.NODE_TEST_CONTEXT; // 자식이 테스트 러너의 자식으로 오인되지 않게
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete env[key];
    else env[key] = value;
  }
  return env;
}

/** 시작에 실패하는 설정으로 서버를 띄워 종료 코드와 stderr를 돌려준다. */
function runExpectingFailure(overrides: Record<string, string | undefined>) {
  const res = spawnSync(process.execPath, ['src/server.ts'], {
    cwd: backendDir,
    env: childEnv(overrides),
    encoding: 'utf8',
    timeout: 15_000,
  });
  return { status: res.status, stderr: res.stderr, stdout: res.stdout };
}

function assertRejected(
  overrides: Record<string, string | undefined>,
  keys: string[],
  forbidden: string[] = [],
) {
  const { status, stderr, stdout } = runExpectingFailure(overrides);
  assert.notEqual(status, 0);
  assert.equal(status, 1);
  for (const key of keys) assert.ok(stderr.includes(key), `stderr에 ${key}가 없다: ${stderr}`);
  for (const value of forbidden) {
    assert.ok(!stderr.includes(value) && !stdout.includes(value), `출력에 값 ${value}가 있다`);
  }
  assert.ok(!stdout.includes('"type":"start"'), '서버가 시작되면 안 된다');
}

describe('BE-01 환경변수 검증', () => {
  it('S-01 JWT_ACCESS_SECRET이 없으면 키 이름을 알리고 비 0 코드로 끝난다', () => {
    assertRejected({ JWT_ACCESS_SECRET: undefined }, ['JWT_ACCESS_SECRET']);
  });

  it('S-01 JWT_ACCESS_SECRET이 32바이트 미만이면 키 이름만 알리고 값은 출력하지 않고 비 0 코드로 끝난다', () => {
    const secret = 'weak-secret-value-31-bytes-long!'.slice(0, 31);
    assert.equal(Buffer.byteLength(secret), 31);
    assertRejected({ JWT_ACCESS_SECRET: secret }, ['JWT_ACCESS_SECRET'], [secret]);
    assertRejected({ JWT_ACCESS_SECRET: '' }, ['JWT_ACCESS_SECRET']);
  });

  it('S-01 JWT_ACCESS_SECRET 길이는 글자 수가 아니라 바이트 수로 센다', async () => {
    // 한글 10자(30바이트)는 글자 수가 짧고 바이트도 31 미만 → 거부
    assertRejected({ JWT_ACCESS_SECRET: '가'.repeat(10) }, ['JWT_ACCESS_SECRET']);

    // 한글 10자 + 영문 2자 = 12글자지만 32바이트 → 통과해 서버가 시작된다
    const secret = '가'.repeat(10) + 'ab';
    assert.equal(Buffer.byteLength(secret), 32);
    const started = await new Promise<boolean>((resolveStart) => {
      const child = spawn(process.execPath, ['src/server.ts'], {
        cwd: backendDir,
        env: childEnv({ JWT_ACCESS_SECRET: secret }),
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let out = '';
      const finish = (ok: boolean) => {
        clearTimeout(timer);
        child.kill();
        resolveStart(ok);
      };
      const timer = setTimeout(() => finish(false), 10_000);
      child.stdout.on('data', (chunk: Buffer) => {
        out += chunk.toString();
        if (out.includes('"type":"start"')) finish(true);
      });
      child.on('exit', () => finish(false));
    });
    assert.ok(started, '32바이트 비밀 키로 서버가 시작되어야 한다');
  });

  it('토큰 유효기간 키는 선택이며, 값이 있는데 양의 정수가 아니면 키 이름을 알리고 끝난다', () => {
    for (const key of ['ACCESS_TOKEN_TTL_SECONDS', 'REFRESH_TOKEN_TTL_DAYS']) {
      for (const value of ['abc', '0', '-1', '1.5']) assertRejected({ [key]: value }, [key]);
    }
  });

  it('S-01 CORS_ORIGIN이 없거나 출처 형식이 아니면(*, 경로·슬래시 포함) 키 이름을 알리고 끝난다', () => {
    assertRejected({ CORS_ORIGIN: undefined }, ['CORS_ORIGIN']);
    for (const value of ['*', 'http://localhost:5173/', 'localhost:5173', 'http://a.example/x']) {
      assertRejected({ CORS_ORIGIN: value }, ['CORS_ORIGIN']);
    }
  });

  it('S-01 PORT가 없거나 0~65535 정수가 아니면 키 이름을 알리고 끝난다', () => {
    assertRejected({ PORT: undefined }, ['PORT']);
    for (const value of ['abc', '-1', '65536', '3000.5', '']) {
      assertRejected({ PORT: value }, ['PORT']);
    }
  });

  it('S-01 NODE_ENV가 development·test·production이 아니면 키 이름을 알리고 끝난다', () => {
    assertRejected({ NODE_ENV: undefined }, ['NODE_ENV']);
    assertRejected({ NODE_ENV: 'staging' }, ['NODE_ENV']);
  });

  it('S-01 DATABASE_URL이 없으면 키 이름을 알리고 끝난다', () => {
    assertRejected({ DATABASE_URL: undefined }, ['DATABASE_URL']);
  });

  it('S-01 여러 키가 잘못되면 한 번에 모두 알린다', () => {
    assertRejected({ JWT_ACCESS_SECRET: undefined, CORS_ORIGIN: '*', PORT: 'abc' }, [
      'JWT_ACCESS_SECRET',
      'CORS_ORIGIN',
      'PORT',
    ]);
  });
});
