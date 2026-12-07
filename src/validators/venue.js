import { z } from 'zod';
import { nonEmpty, NON_EMPTY_MESSAGE } from './common.js';

const venueBase = z.object({
  name: z.string().trim().min(2).max(150),
  address: z.string().trim().min(3).max(255),
  capacity: z.number().int().min(1).max(100000),
  description: z.string().trim().max(1000).nullish(),
});

export const createVenueBody = venueBase;
export const updateVenueBody = venueBase.partial().refine(nonEmpty, NON_EMPTY_MESSAGE);
