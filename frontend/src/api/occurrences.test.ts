import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { ApiError, configureAuthBridge, resetApiClient } from './client';
import { listOccurrences } from './occurrences';
import { callOf, errorResponse, jsonResponse, stubFetch } from '../test/helpers';
import type { Occurrence } from './types';

let fetchMock: Mock;

const occurrence: Occurrence = {
  scheduleId: 's1',
  title: 'X',
  startAt: '2026-12-11T01:00:00.000Z',
  endAt: '2026-12-11T02:00:00.000Z',
  isAllDay: false,
  isRecurring: false,
  progressStatus: 'NOT_STARTED',
  isMine: true,
  owner: { id: 'u1', displayName: '홍길동' },
  category: { id: 'c1', name: '업무' },
};

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
  configureAuthBridge({
    getAccessToken: () => 'T1',
    onSession: vi.fn(),
    onSessionLost: vi.fn(),
  });
});

describe('occurrences API', () => {
  it('FR-30 GET /occurrences?from&to 응답의 occurrences 배열을 돌려준다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ occurrences: [occurrence] }));
    await expect(listOccurrences('2026-11-29', '2027-01-10')).resolves.toEqual([occurrence]);
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/occurrences?from=2026-11-29&to=2027-01-10');
    expect(init?.method ?? 'GET').toBe('GET');
  });

  it('FE-11 categoryId·sharerId 필터를 키 반복으로 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ occurrences: [] }));
    await listOccurrences('2026-12-06', '2026-12-13', {
      categoryId: ['c1', 'c2'],
      sharerId: ['u2'],
    });
    const [url] = callOf(fetchMock, 0);
    const q = new URL(url, 'http://x').searchParams;
    expect(q.get('from')).toBe('2026-12-06');
    expect(q.get('to')).toBe('2026-12-13');
    expect(q.getAll('categoryId')).toEqual(['c1', 'c2']);
    expect(q.getAll('sharerId')).toEqual(['u2']);
  });

  it('FE-11 빈 필터 배열은 쿼리에 넣지 않는다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ occurrences: [] }));
    await listOccurrences('2026-12-06', '2026-12-13', { categoryId: [], sharerId: [] });
    expect(callOf(fetchMock, 0)[0]).toBe('/api/v1/occurrences?from=2026-12-06&to=2026-12-13');
  });

  it('NFR-04 400 VALIDATION_ERROR는 ApiError로 던진다', async () => {
    fetchMock.mockResolvedValue(
      errorResponse(400, 'VALIDATION_ERROR', '조회 범위는 최대 42일입니다.'),
    );
    const err = await listOccurrences('2026-11-01', '2026-12-14').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
  });

  it('FR-30 signal을 fetch에 넘기고 abort하면 거부된다', async () => {
    fetchMock.mockImplementation(
      (_url: unknown, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('a', 'AbortError')),
          );
        }),
    );
    const controller = new AbortController();
    const p = listOccurrences('2026-11-29', '2027-01-10', {}, controller.signal);
    const [, init] = callOf(fetchMock, 0);
    expect(init?.signal).toBe(controller.signal);
    controller.abort();
    await expect(p).rejects.toBeDefined();
  });
});
