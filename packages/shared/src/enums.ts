import { z } from 'zod';

export const ministryRoleSchema = z.enum([
  'ministry_admin',
  'team_lead',
  'member',
]);
export type MinistryRole = z.infer<typeof ministryRoleSchema>;

export const accountStatusSchema = z.enum([
  'pending_approval',
  'active',
  'suspended',
]);
export type AccountStatus = z.infer<typeof accountStatusSchema>;

export const teamSlugSchema = z.enum(['music', 'production', 'ushering']);
export type TeamSlug = z.infer<typeof teamSlugSchema>;

export const serviceStatusSchema = z.enum([
  'draft',
  'published',
  'completed',
  'cancelled',
]);
export type ServiceStatus = z.infer<typeof serviceStatusSchema>;

export const assignmentStatusSchema = z.enum([
  'pending',
  'confirmed',
  'declined',
  'swap_requested',
]);
export type AssignmentStatus = z.infer<typeof assignmentStatusSchema>;

export const swapStatusSchema = z.enum([
  'pending_peer',
  'pending_lead',
  'approved',
  'rejected',
  'cancelled',
]);
export type SwapStatus = z.infer<typeof swapStatusSchema>;

export const runItemTypeSchema = z.enum(['song', 'segment', 'header']);
export type RunItemType = z.infer<typeof runItemTypeSchema>;

export const mediaProviderSchema = z.enum([
  'youtube',
  'spotify',
  'google_drive',
  'pdf_upload',
  'other',
]);
export type MediaProvider = z.infer<typeof mediaProviderSchema>;

export const mediaCategorySchema = z.enum([
  'rehearsal_audio',
  'dance_choreo',
  'reference_track',
  'chord_pdf',
  'other',
]);
export type MediaCategory = z.infer<typeof mediaCategorySchema>;

export const notificationTypeSchema = z.enum([
  'assignment_created',
  'assignment_updated',
  'assignment_declined',
  'swap_requested',
  'swap_peer_accepted',
  'swap_peer_declined',
  'swap_lead_approved',
  'swap_lead_rejected',
  'member_pending_approval',
  'member_approved',
  'service_reminder',
]);
export type NotificationType = z.infer<typeof notificationTypeSchema>;
