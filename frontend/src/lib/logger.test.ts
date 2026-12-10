import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { logger, redact, type LogLevel } from './logger';

const levels: LogLevel[] = ['debug', 'info', 'warn', 'error'];
const c = globalThis.console;
let spies: Record<LogLevel, MockInstance>;

beforeEach(() => {
  spies = {
    debug: vi.spyOn(c, 'debug').mockImplementation(() => {}),
    info: vi.spyOn(c, 'info').mockImplementation(() => {}),
    warn: vi.spyOn(c, 'warn').mockImplementation(() => {}),
    error: vi.spyOn(c, 'error').mockImplementation(() => {}),
  };
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('NFR-09 logger', () => {
  it.each(levels)('NFR-09 DEV에서 %s는 접두어와 redact된 meta로 console을 호출한다', (level) => {
    vi.stubEnv('DEV', true);
    logger[level]('hello', { path: '/a', accessToken: 'zzz' });
    expect(spies[level]).toHaveBeenCalledTimes(1);
    expect(spies[level]).toHaveBeenCalledWith('[mycalendar] hello', {
      path: '/a',
      accessToken: '[REDACTED]',
    });
  });

  it('NFR-09 meta 없이 호출해도 메시지를 출력한다', () => {
    vi.stubEnv('DEV', true);
    logger.info('only message');
    expect(spies.info).toHaveBeenCalledTimes(1);
    expect(spies.info.mock.calls[0][0]).toBe('[mycalendar] only message');
  });

  it.each(levels)('NFR-09 DEV가 false면 %s는 아무것도 출력하지 않는다', (level) => {
    vi.stubEnv('DEV', false);
    logger[level]('hidden', { a: 1 });
    for (const l of levels) expect(spies[l]).not.toHaveBeenCalled();
  });

  it('NFR-09 DEV는 호출 시점에 평가한다', () => {
    vi.stubEnv('DEV', true);
    logger.warn('on');
    vi.stubEnv('DEV', false);
    logger.warn('off');
    expect(spies.warn).toHaveBeenCalledTimes(1);
  });
});

describe('NFR-15 redact', () => {
  it('NFR-15 token·password·cookie·authorization·secret 키 값을 가린다', () => {
    expect(
      redact({
        token: 'a',
        accessToken: 'b',
        refresh_token: 'c',
        Password: 'd',
        passwordConfirm: 'e',
        'Set-Cookie': 'f',
        Authorization: 'g',
        clientSecret: 'h',
        path: '/ok',
        status: 200,
      }),
    ).toEqual({
      token: '[REDACTED]',
      accessToken: '[REDACTED]',
      refresh_token: '[REDACTED]',
      Password: '[REDACTED]',
      passwordConfirm: '[REDACTED]',
      'Set-Cookie': '[REDACTED]',
      Authorization: '[REDACTED]',
      clientSecret: '[REDACTED]',
      path: '/ok',
      status: 200,
    });
  });

  it('NFR-15 중첩 객체와 배열 안의 민감 키도 가린다', () => {
    expect(
      redact({
        req: {
          headers: { authorization: 'Bearer x' },
          list: [{ password: 'p', id: 1 }, 'plain', null],
        },
        none: null,
      }),
    ).toEqual({
      req: {
        headers: { authorization: '[REDACTED]' },
        list: [{ password: '[REDACTED]', id: 1 }, 'plain', null],
      },
      none: null,
    });
  });

  it('NFR-15 입력 객체를 변경하지 않는다', () => {
    const input = { nested: { token: 'keep' } };
    redact(input);
    expect(input.nested.token).toBe('keep');
  });

  it('NFR-15 빈 객체는 빈 객체를 반환한다', () => {
    expect(redact({})).toEqual({});
  });
});
