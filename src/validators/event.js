import { z } from 'zod';
import { dateTime, nonEmpty, NON_EMPTY_MESSAGE, END_AFTER_START } from './common.js';

const eventBase = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(2000).nullish(),
  startsAt: dateTime,
  endsAt: dateTime,
  capacity: z.number().int().min(1).max(100000),
  venueId: z.number().int().positive(),
});

const endsAfterStart = (e) => !e.startsAt || !e.endsAt || e.endsAt > e.startsAt;
const endsOpts = { message: END_AFTER_START, path: ['endsAt'] };

export const createEventBody = eventBase.refine(endsAfterStart, endsOpts);

export const updateEventBody = eventBase
  .partial()
  .extend({ status: z.enum(['planned', 'cancelled', 'completed']).optional() })
  .refine(nonEmpty, NON_EMPTY_MESSAGE)
  .refine(endsAfterStart, endsOpts);

const queryDate = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Ожидается дата в формате ISO 8601')
  .transform((v) => new Date(v));

export const listEventsQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  status: z.enum(['planned', 'cancelled', 'completed']).optional(),
  venueId: z.coerce.number().int().positive().optional(),
  from: queryDate.optional(),
  to: queryDate.optional(),
  search: z.string().trim().min(1).max(100).optional(),
});
