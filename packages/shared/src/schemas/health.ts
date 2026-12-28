import { z } from 'zod';
import { apiSuccessSchema } from '../api-envelope';

export const healthDataSchema = z.object({
  status: z.literal('ok'),
  service: z.literal('paw-web'),
  version: z.string().min(1),
  mode: z.enum(['demo', 'supabase']),
  timestamp: z.string().datetime(),
});
export type HealthData = z.infer<typeof healthDataSchema>;

export const healthResponseSchema = apiSuccessSchema(healthDataSchema);
export type HealthResponse = z.infer<typeof healthResponseSchema>;
