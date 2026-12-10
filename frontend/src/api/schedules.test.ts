import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { configureAuthBridge, resetApiClient } from './client';
import { createSchedule, deleteSchedule, getSchedule, updateSchedule } from './schedules';
import { callOf, jsonResponse, stubFetch } from '../test/helpers';

let fetchMock: Mock;

const schedule = { id: 's 1', title: '회의' };

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
  configureAuthBridge({
    getAccessToken: () => 'T1',
    onSession: vi.fn(),
    onSessionLost: vi.fn(),
  });
});

describe('schedules API', () => {
  it('FR-12 getSchedule은 GET /schedules/{id}를 보내고 본문을 돌려준다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(schedule));
    await expect(getSchedule('s 1')).resolves.toEqual(schedule);
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/schedules/s%201');
    expect(init?.method ?? 'GET').toBe('GET');
  });

  it('FR-10 createSchedule은 POST /schedules에 입력을 그대로 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(schedule, 201));
    const input = { title: '회의', startDate: '2026-12-10', endDate: '2026-12-10' };
    await expect(createSchedule(input)).resolves.toEqual(schedule);
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/schedules');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual(input);
  });

  it('FR-12 updateSchedule은 PATCH /schedules/{id}에 입력을 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(schedule));
    await updateSchedule('s 1', { title: '새 제목' });
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/schedules/s%201');
    expect(init?.method).toBe('PATCH');
    expect(JSON.parse(String(init?.body))).toEqual({ title: '새 제목' });
  });

  it('FR-13 updateSchedule({isCompleted:true})는 그 필드만 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(schedule));
    await updateSchedule('s1', { isCompleted: true });
    expect(JSON.parse(String(callOf(fetchMock, 0)[1]?.body))).toEqual({ isCompleted: true });
  });

  it('FR-12 deleteSchedule은 DELETE /schedules/{id}를 보내고 undefined를 돌려준다', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(deleteSchedule('s1')).resolves.toBeUndefined();
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/schedules/s1');
    expect(init?.method).toBe('DELETE');
  });
});
