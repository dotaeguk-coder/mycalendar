import { getSchedule, updateSchedule } from '../../api/schedules.ts';
import type { Schedule } from '../../api/types.ts';
import { shiftPeriod, type MoveDelta } from './calendarModel.ts';

// 최신 일정을 읽어 이동량을 적용해 저장한다. 회차 재계산은 하지 않고 호출자가 재조회한다(L-14).
export async function moveSchedule(scheduleId: string, delta: MoveDelta): Promise<Schedule> {
  const schedule = await getSchedule(scheduleId);
  return updateSchedule(scheduleId, shiftPeriod(schedule, delta));
}
