import type { Request, Response } from 'express';
import {
  createScheduleSchema,
  listQuerySchema,
  occurrenceQuerySchema,
  scheduleParamsSchema,
  updateScheduleSchema,
} from './schedule.schema.ts';
import * as scheduleService from './schedule.service.ts';

export async function list(req: Request, res: Response): Promise<void> {
  const query = listQuerySchema.parse(req.query);
  res.json({ schedules: await scheduleService.listSchedules(req.userId, req.timeZone, query) });
}

export async function create(req: Request, res: Response): Promise<void> {
  const input = createScheduleSchema.parse(req.body);
  res.status(201).json(await scheduleService.createSchedule(req.userId, req.timeZone, input));
}

export async function get(req: Request, res: Response): Promise<void> {
  const { scheduleId } = scheduleParamsSchema.parse(req.params);
  res.json(await scheduleService.getSchedule(req.userId, scheduleId));
}

export async function update(req: Request, res: Response): Promise<void> {
  const { scheduleId } = scheduleParamsSchema.parse(req.params);
  const input = updateScheduleSchema.parse(req.body);
  res.json(await scheduleService.updateSchedule(req.userId, req.timeZone, scheduleId, input));
}

export async function remove(req: Request, res: Response): Promise<void> {
  const { scheduleId } = scheduleParamsSchema.parse(req.params);
  await scheduleService.deleteSchedule(req.userId, scheduleId);
  res.status(204).end();
}

export async function listOccurrences(req: Request, res: Response): Promise<void> {
  const query = occurrenceQuerySchema.parse(req.query);
  res.json({
    occurrences: await scheduleService.listOccurrences(req.userId, req.timeZone, query),
  });
}
