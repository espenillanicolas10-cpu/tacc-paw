import { z } from 'zod';
import { apiSuccessSchema } from '../api-envelope';
import { swapStatusSchema, teamSlugSchema } from '../enums';
import { dateStringSchema, timeStringSchema } from './scheduling';

export const swapScopeSchema = z.enum(['all', 'mine', 'incoming', 'lead_queue']);
export type SwapScope = z.infer<typeof swapScopeSchema>;

export const swapsQuerySchema = z.object({
  scope: swapScopeSchema.default('all'),
  status: swapStatusSchema.optional(),
});
export type SwapsQuery = z.infer<typeof swapsQuerySchema>;

export const swapRequestSchema = z.object({
  id: z.string().uuid(),
  assignmentId: z.string().uuid(),
  serviceId: z.string().uuid(),
  serviceTitle: z.string().min(1),
  serviceDate: dateStringSchema,
  startTime: timeStringSchema,
  teamId: z.string().uuid(),
  teamSlug: teamSlugSchema,
  teamName: z.string().min(1),
  positionId: z.string().uuid(),
  category: z.string().min(1),
  positionName: z.string().min(1),
  requesterId: z.string().uuid(),
  requesterName: z.string().min(1),
  targetProfileId: z.string().uuid(),
  targetMemberName: z.string().min(1),
  status: swapStatusSchema,
  reason: z.string().nullable(),
  peerNote: z.string().nullable(),
  peerRespondedAt: z.string().datetime().nullable(),
  leadReviewerId: z.string().uuid().nullable(),
  leadReviewerName: z.string().nullable(),
  leadNote: z.string().nullable(),
  leadReviewedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type SwapRequest = z.infer<typeof swapRequestSchema>;

export const createSwapRequestSchema = z.object({
  assignmentId: z.string().uuid(),
  targetProfileId: z.string().uuid(),
  reason: z.string().trim().max(300).nullable().optional(),
});
export type CreateSwapRequest = z.infer<typeof createSwapRequestSchema>;

export const peerRespondSwapRequestSchema = z.object({
  action: z.enum(['accept', 'decline']),
  peerNote: z.string().trim().max(300).nullable().optional(),
});
export type PeerRespondSwapRequest = z.infer<
  typeof peerRespondSwapRequestSchema
>;

export const leadReviewSwapRequestSchema = z.object({
  action: z.enum(['approve', 'reject']),
  leadNote: z.string().trim().max(300).nullable().optional(),
  allowConflictOverride: z.boolean().default(false),
});
export type LeadReviewSwapRequest = z.infer<typeof leadReviewSwapRequestSchema>;

export const chatFormatSchema = z.enum(['messenger', 'viber', 'whatsapp']);
export type ChatFormat = z.infer<typeof chatFormatSchema>;

export const shareTextQuerySchema = z.object({
  format: chatFormatSchema.default('messenger'),
  includeRehearsal: z.boolean().default(true),
});
export type ShareTextQuery = z.infer<typeof shareTextQuerySchema>;

export const shareTextDataSchema = z.object({
  serviceId: z.string().uuid(),
  serviceTitle: z.string().min(1),
  format: chatFormatSchema,
  text: z.string().min(1),
});
export type ShareTextData = z.infer<typeof shareTextDataSchema>;

export const swapsListResponseSchema = apiSuccessSchema(
  z.array(swapRequestSchema),
);
export const swapResponseSchema = apiSuccessSchema(swapRequestSchema);
export const shareTextResponseSchema = apiSuccessSchema(shareTextDataSchema);
