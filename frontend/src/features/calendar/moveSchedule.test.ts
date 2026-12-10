import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { ApiError, configureAuthBridge, resetApiClient } from '../../api/client';
import { callsTo, errorResponse, jsonResponse, routeFetch, stubFetch } from '../../test/helpers';
import { moveSchedule } from './moveSchedule';

let fetchMock: Mock;

const base = {
  id: 's1',
  title: '월말 정산',
  memo: null,
  startAt: '2027-01-30T15:00:00.000Z',
  endAt: '2027-01-31T15:00:00.000Z',
  isAllDay: true,
  timeZone: 'Asia/Seoul',
  startDate: '2027-01-31',
  endDate: '2027-01-31',
  startTime: null,
  endTime: null,
  recurrence: { frequency: 'MONTHLY', until: '2027-06-30' },
  isCompleted: false,
  progressStatus: 'NOT_STARTED',
  isMine: true,
  owner: { id: 'u1', displayName: '홍' },
  category: { id: 'c1', name: '업무' },
};

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
  configureAuthBridge({ getAccessToken: () => 'T1', onSession: vi.fn(), onSessionLost: vi.fn() });
});

describe('FE-13 moveSchedule', () => {
  it('SC-14 GET으로 읽고 shiftPeriod 결과를 PATCH로 보낸다(반복 until도 이동)', async () => {
    routeFetch(fetchMock, {
      'GET /schedules/s1': () => jsonResponse(base),
      'PATCH /schedules/s1': () => jsonResponse({ ...base, startDate: '2027-01-30' }),
    });
    const result = await moveSchedule('s1', { days: -1, minutes: 0 });
    expect(result).toMatchObject({ startDate: '2027-01-30' });
    const patches = callsTo(fetchMock, 'PATCH /schedules/s1');
    expect(patches).toHaveLength(1);
    expect(JSON.parse(String(patches[0].body))).toMatchObject({
      startDate: '2027-01-30',
      endDate: '2027-01-30',
      isAllDay: true,
      recurrence: { frequency: 'MONTHLY', until: '2027-06-29' },
    });
    expect(callsTo(fetchMock, 'GET /schedules/s1')).toHaveLength(1);
  });

  it('SC-13 시간 일정은 분 이동을 PATCH 본문에 반영한다', async () => {
    routeFetch(fetchMock, {
      'GET /schedules/s1': () =>
        jsonResponse({
          ...base,
          isAllDay: false,
          recurrence: null,
          startDate: '2026-12-11',
          endDate: '2026-12-11',
          startTime: '10:00',
          endTime: '11:00',
        }),
      'PATCH /schedules/s1': () => jsonResponse(base),
    });
    await moveSchedule('s1', { days: 0, minutes: 30 });
    const body = JSON.parse(String(callsTo(fetchMock, 'PATCH /schedules/s1')[0].body));
    expect(body).toMatchObject({ startTime: '10:30', endTime: '11:30', isAllDay: false });
    expect(body).not.toHaveProperty('recurrence');
  });

  it('SC-13 GET이 404면 PATCH 없이 ApiError로 거부한다', async () => {
    routeFetch(fetchMock, {
      'GET /schedules/s1': () => errorResponse(404, 'SCHEDULE_NOT_FOUND', '없음'),
    });
    const err = await moveSchedule('s1', { days: 1, minutes: 0 }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 404, code: 'SCHEDULE_NOT_FOUND' });
    expect(callsTo(fetchMock, 'PATCH /schedules/s1')).toHaveLength(0);
  });

  it('SC-13 PATCH 403 SCHEDULE_READ_ONLY는 그대로 던진다', async () => {
    routeFetch(fetchMock, {
      'GET /schedules/s1': () => jsonResponse(base),
      'PATCH /schedules/s1': () => errorResponse(403, 'SCHEDULE_READ_ONLY', '읽기 전용'),
    });
    await expect(moveSchedule('s1', { days: 1, minutes: 0 })).rejects.toMatchObject({
      status: 403,
      code: 'SCHEDULE_READ_ONLY',
    });
  });
});
