import { Router } from 'express';
import { pool } from '../db.ts';

export type HealthCheck = () => Promise<unknown>;

const CHECK_TIMEOUT_MS = 2000;

// 외부 리소스를 추가하려면 여기에 항목을 더한다(현재 외부 리소스는 DB뿐).
const defaultChecks: Record<string, HealthCheck> = {
  database: () => pool.query('SELECT 1'),
};

async function runCheck(check: HealthCheck) {
  const start = Date.now();
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      check(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), CHECK_TIMEOUT_MS);
      }),
    ]);
    return { status: 'up' as const, latencyMs: Date.now() - start };
  } catch (err) {
    // 접속 정보가 섞일 수 있어 응답·로그에는 에러 이름만 남긴다.
    console.error(JSON.stringify({ type: 'health_check_failed', message: (err as Error).name }));
    return { status: 'down' as const, latencyMs: Date.now() - start };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkHealth(checks: Record<string, HealthCheck> = defaultChecks) {
  const names = Object.keys(checks);
  const results = await Promise.all(names.map((name) => runCheck(checks[name]!)));
  const entries = names.map((name, i) => [name, results[i]!] as const);
  const ok = entries.every(([, r]) => r.status === 'up');
  return {
    httpStatus: ok ? 200 : 503,
    body: { status: ok ? 'ok' : 'degraded', checks: Object.fromEntries(entries) },
  };
}

export const healthRouter = Router();
healthRouter.get('/', async (_req, res) => {
  const { httpStatus, body } = await checkHealth();
  res.status(httpStatus).json(body);
});
