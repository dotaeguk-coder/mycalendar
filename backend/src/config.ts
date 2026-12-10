// S-01: process.env는 이 파일에서만 읽는다. 실패 시 키 이름만 알린다(값은 비밀일 수 있다).
const env = process.env;
const bad: string[] = [];

function required(key: string, rule: string, ok: (v: string) => boolean): string {
  const v = env[key] ?? '';
  if (v === '' || !ok(v)) bad.push(rule === '' ? key : `${key}(${rule})`);
  return v;
}

// 선택 키: 비어 있으면 기본값, 값이 있으면 양의 정수여야 한다.
function positiveInt(key: string, fallback: number): number {
  const v = env[key] ?? '';
  if (v === '') return fallback;
  if (!/^\d+$/.test(v) || Number(v) < 1) bad.push(`${key}(양의 정수)`);
  return Number(v);
}

const databaseUrl = required('DATABASE_URL', '', () => true);
const jwtAccessSecret = required(
  'JWT_ACCESS_SECRET',
  '32바이트 이상',
  (v) => Buffer.byteLength(v, 'utf8') >= 32,
);
const corsOrigin = required('CORS_ORIGIN', '스킴+호스트 Origin', (v) => {
  try {
    return new URL(v).origin === v;
  } catch {
    return false;
  }
});
const portText = required('PORT', '0~65535 정수', (v) => /^\d+$/.test(v) && Number(v) <= 65535);
const nodeEnv = required('NODE_ENV', 'development|test|production', (v) =>
  ['development', 'test', 'production'].includes(v),
);
const accessTokenTtlSeconds = positiveInt('ACCESS_TOKEN_TTL_SECONDS', 15 * 60);
const refreshTokenTtlDays = positiveInt('REFRESH_TOKEN_TTL_DAYS', 14);

if (bad.length > 0) {
  console.error(`환경변수 오류: ${bad.join(', ')}`);
  process.exit(1);
}

export const config = {
  databaseUrl,
  jwtAccessSecret,
  corsOrigin,
  accessTokenTtlSeconds,
  refreshTokenTtlMs: refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  port: Number(portText),
  nodeEnv: nodeEnv as 'development' | 'test' | 'production',
  isProduction: nodeEnv === 'production',
};
