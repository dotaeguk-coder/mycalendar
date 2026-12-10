import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { checkHealth } from '../../src/http/health.ts';
import { api, startServer } from './helpers.ts';
import type { TestServer } from './helpers.ts';

describe('GET /api/v1/health', () => {
  let server: TestServer;
  before(async () => {
    server = await startServer();
  });
  after(async () => {
    await server.close();
  });

  it('토큰·X-Timezone 없이 200과 DB 상태를 돌려준다', async () => {
    const res = await api(server, '/api/v1/health', { timeZone: null });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.checks.database.status, 'up');
  });

  it('Swagger UI가 /api/docs에서 인증 없이 열린다', async () => {
    const res = await fetch(`${server.baseUrl}/api/docs/`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /swagger-ui/);
  });

  it('리소스 하나가 실패하면 503 degraded이고 에러 상세는 담지 않는다', async () => {
    const { httpStatus, body } = await checkHealth({
      database: async () => {
        throw new Error('password=secret');
      },
      other: async () => 1,
    });
    assert.equal(httpStatus, 503);
    assert.equal(body.status, 'degraded');
    assert.equal(body.checks.database.status, 'down');
    assert.equal(body.checks.other.status, 'up');
    assert.ok(!JSON.stringify(body).includes('secret'));
  });
});
