export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const SENSITIVE_KEY = /token|password|cookie|authorization|secret/i;

export function redact(meta: Record<string, unknown>): Record<string, unknown> {
  const walk = (value: unknown, key?: string): unknown => {
    if (key !== undefined && SENSITIVE_KEY.test(key)) return '[REDACTED]';
    if (Array.isArray(value)) return value.map((v) => walk(v));
    if (value !== null && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, k)]));
    }
    return value;
  };
  return walk(meta) as Record<string, unknown>;
}

function log(level: LogLevel, message: string, meta: Record<string, unknown> = {}): void {
  // 개발 환경에서만 출력한다. DEV는 빌드 시 false로 치환되어 운영 번들에서 제거된다.
  if (!import.meta.env.DEV) return;
  console[level](`[mycalendar] ${message}`, redact(meta));
}

export const logger: Record<LogLevel, (message: string, meta?: Record<string, unknown>) => void> = {
  debug: (m, meta) => log('debug', m, meta),
  info: (m, meta) => log('info', m, meta),
  warn: (m, meta) => log('warn', m, meta),
  error: (m, meta) => log('error', m, meta),
};
