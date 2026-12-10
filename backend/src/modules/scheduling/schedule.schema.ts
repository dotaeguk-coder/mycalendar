import { z } from 'zod';
import { FREQUENCIES } from '../../domain/period.ts';
import { PROGRESS_STATUSES } from '../../domain/progress-status.ts';
import { SORT_KEYS, SORT_ORDERS } from '../../domain/schedule-filter.ts';

const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: '시간은 HH:mm 형식이어야 합니다.' })
  .nullable()
  .optional();
const recurrence = z
  .object({ frequency: z.enum(FREQUENCIES), until: z.iso.date().nullable().optional() })
  .nullable()
  .optional();
const period = {
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  startTime: time,
  endTime: time,
  isAllDay: z.boolean().optional(),
};
const title = z
  .string()
  .trim()
  .min(1, { error: '제목을 입력해 주세요.' })
  .max(100, { error: '제목은 100자 이내여야 합니다.' });
const memo = z
  .string()
  .max(2000, { error: '메모는 2,000자 이내여야 합니다.' })
  .nullable()
  .optional();
const categoryId = z.uuid().nullable().optional();

export const PERIOD_KEYS = ['startDate', 'endDate', 'startTime', 'endTime', 'isAllDay'] as const;

// 시간 지정 일정은 시작·종료 시간을 함께 받는다(BR-07a)
const oneTime = (v: { isAllDay?: boolean; startTime?: string | null; endTime?: string | null }) =>
  v.isAllDay === true || (v.startTime == null) === (v.endTime == null);
const oneTimeError = { error: '시작·종료 시간을 함께 입력해 주세요.' };

export const createScheduleSchema = z
  .object({ ...period, title, memo, categoryId, recurrence })
  .refine(oneTime, oneTimeError);

export const updateScheduleSchema = z
  .object({
    startDate: period.startDate.optional(),
    endDate: period.endDate.optional(),
    startTime: time,
    endTime: time,
    isAllDay: period.isAllDay,
    title: title.optional(),
    memo,
    categoryId,
    recurrence,
    isCompleted: z.boolean().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    error: '변경할 항목이 없습니다.',
  })
  .refine((v) => !PERIOD_KEYS.some((k) => v[k] !== undefined) || (v.startDate && v.endDate), {
    error: '기간을 바꿀 때는 시작일과 종료일이 필요합니다.',
  })
  .refine(oneTime, oneTimeError);

export const scheduleParamsSchema = z.object({ scheduleId: z.uuid() });

// 같은 키를 반복해 보내면 배열, 한 번이면 문자열, 없으면 빈 배열
const many = <T extends z.ZodType>(item: T) =>
  z.preprocess((v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]), z.array(item));
const filters = {
  status: many(z.enum(PROGRESS_STATUSES)),
  categoryId: many(z.uuid()),
  sharerId: many(z.uuid()),
};

export const listQuerySchema = z
  .object({
    ...filters,
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    sort: z.enum(SORT_KEYS).default('startAt'),
    order: z.enum(SORT_ORDERS).default('asc'),
  })
  .refine((v) => (v.from === undefined) === (v.to === undefined), {
    error: '기간은 시작일과 종료일을 함께 입력해 주세요.',
  });
export const occurrenceQuerySchema = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  ...filters,
});

export type CreateScheduleInput = z.infer<typeof createScheduleSchema>;
export type UpdateScheduleInput = z.infer<typeof updateScheduleSchema>;
export type ListQuery = z.infer<typeof listQuerySchema>;
export type OccurrenceQuery = z.infer<typeof occurrenceQuerySchema>;
