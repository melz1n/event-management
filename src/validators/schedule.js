import { z } from 'zod';
import { dateTime, nonEmpty, NON_EMPTY_MESSAGE, END_AFTER_START } from './common.js';

const itemBase = z.object({
  title: z.string().trim().min(2).max(200),
  speaker: z.string().trim().max(150).nullish(),
  startsAt: dateTime,
  endsAt: dateTime,
});

const endsAfterStart = (e) => !e.startsAt || !e.endsAt || e.endsAt > e.startsAt;
const endsOpts = { message: END_AFTER_START, path: ['endsAt'] };

export const createScheduleBody = itemBase.refine(endsAfterStart, endsOpts);
export const updateScheduleBody = itemBase
  .partial()
  .refine(nonEmpty, NON_EMPTY_MESSAGE)
  .refine(endsAfterStart, endsOpts);
