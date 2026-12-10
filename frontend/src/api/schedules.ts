import { apiFetch } from './client.ts';
import type {
  Schedule,
  ScheduleCreateRequest,
  ScheduleListQuery,
  ScheduleUpdateRequest,
} from './types.ts';

const path = (scheduleId: string) => `/schedules/${encodeURIComponent(scheduleId)}`;

export function getSchedule(scheduleId: string, signal?: AbortSignal): Promise<Schedule> {
  return apiFetch<Schedule>(path(scheduleId), { signal });
}

export function createSchedule(input: ScheduleCreateRequest): Promise<Schedule> {
  return apiFetch<Schedule>('/schedules', { method: 'POST', body: input });
}

export function updateSchedule(
  scheduleId: string,
  input: ScheduleUpdateRequest,
): Promise<Schedule> {
  return apiFetch<Schedule>(path(scheduleId), { method: 'PATCH', body: input });
}

export function deleteSchedule(scheduleId: string): Promise<void> {
  return apiFetch(path(scheduleId), { method: 'DELETE' });
}

export async function listSchedules(
  query: ScheduleListQuery,
  signal?: AbortSignal,
): Promise<Schedule[]> {
  const body = await apiFetch<{ schedules: Schedule[] }>('/schedules', { query, signal });
  return body.schedules;
}
