import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { ApiError, configureAuthBridge, resetApiClient } from './client';
import { listSchedules } from './schedules';
import type { ScheduleListQuery } from './types';
import { callOf, errorResponse, jsonResponse, stubFetch } from '../test/helpers';

let fetchMock: Mock;

const base: ScheduleListQuery = {
  status: [],
  categoryId: [],
  sharerId: [],
  sort: 'startAt',
  order: 'asc',
};

const urlOf = (i = 0) => {
  const [url, init] = callOf(fetchMock, i);
  return { url: new URL(url, 'http://x'), init };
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

describe('listSchedules', () => {
  it('FR-20 GET /schedules의 schedules 배열을 돌려준다', async () => {
    const schedules = [{ id: 's1', title: '회의' }];
    fetchMock.mockResolvedValue(jsonResponse({ schedules }));
    await expect(listSchedules(base)).resolves.toEqual(schedules);
    const { url, init } = urlOf();
    expect(url.pathname).toBe('/api/v1/schedules');
    expect(init?.method ?? 'GET').toBe('GET');
  });

  it('BR-24 status·categoryId는 반복 키로 보내고 빈 배열이면 키를 만들지 않는다', async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ schedules: [] }));
    await listSchedules({
      ...base,
      status: ['NOT_STARTED', 'OVERDUE'],
      categoryId: ['c1', 'c 2'],
    });
    const { url } = urlOf(0);
    expect(url.searchParams.getAll('status')).toEqual(['NOT_STARTED', 'OVERDUE']);
    expect(url.searchParams.getAll('categoryId')).toEqual(['c1', 'c 2']);

    await listSchedules(base);
    const empty = urlOf(1).url;
    expect(empty.searchParams.has('status')).toBe(false);
    expect(empty.searchParams.has('categoryId')).toBe(false);
  });

  it('FE-11 sharerId는 반복 키, from·to는 있을 때만 보낸다', async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ schedules: [] }));
    await listSchedules({ ...base, sharerId: ['u1', 'u2'], from: '2026-12-01', to: '2026-12-31' });
    const { url } = urlOf(0);
    expect(url.searchParams.getAll('sharerId')).toEqual(['u1', 'u2']);
    expect(url.searchParams.get('from')).toBe('2026-12-01');
    expect(url.searchParams.get('to')).toBe('2026-12-31');

    await listSchedules(base);
    const empty = urlOf(1).url;
    expect(empty.searchParams.has('sharerId')).toBe(false);
    expect(empty.searchParams.has('from')).toBe(false);
    expect(empty.searchParams.has('to')).toBe(false);
  });

  it('BR-27 sort·order는 항상 보낸다', async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ schedules: [] }));
    await listSchedules(base);
    expect(urlOf(0).url.searchParams.get('sort')).toBe('startAt');
    expect(urlOf(0).url.searchParams.get('order')).toBe('asc');
    await listSchedules({ ...base, sort: 'endAt', order: 'desc' });
    expect(urlOf(1).url.searchParams.get('sort')).toBe('endAt');
    expect(urlOf(1).url.searchParams.get('order')).toBe('desc');
  });

  it('WF-13 400 VALIDATION_ERROR는 ApiError로 던진다', async () => {
    fetchMock.mockResolvedValue(errorResponse(400, 'VALIDATION_ERROR', '잘못된 요청'));
    const err = await listSchedules(base).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
  });
});
