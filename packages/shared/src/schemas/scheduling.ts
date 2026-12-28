import { z } from 'zod';
import { apiSuccessSchema } from '../api-envelope';
import {
  assignmentStatusSchema,
  serviceStatusSchema,
  teamSlugSchema,
} from '../enums';

export function isValidCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function isValidClockTime(value: string): boolean {
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) return false;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const second = match[3] !== undefined ? Number(match[3]) : 0;
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59 && second >= 0 && second <= 59;
}

export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected date in YYYY-MM-DD format.')
  .refine(isValidCalendarDate, 'Invalid calendar date.');

export const timeStringSchema = z
  .string()
  .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Expected time in HH:MM format.')
  .refine(isValidClockTime, 'Invalid clock time.');

export const conflictWarningSchema = z.object({
  kind: z.enum(['double_booked', 'blockout_date']),
  code: z.enum(['CONFLICT_DOUBLE_BOOKED', 'CONFLICT_BLOCKOUT_DATE']),
  message: z.string().min(1),
  relatedId: z.string().uuid(),
  relatedLabel: z.string().min(1),
});
export type ConflictWarning = z.infer<typeof conflictWarningSchema>;

export const assignmentCountsSchema = z.object({
  total: z.number().int().nonnegative(),
  confirmed: z.number().int().nonnegative(),
  pending: z.number().int().nonnegative(),
  declined: z.number().int().nonnegative(),
});
export type AssignmentCounts = z.infer<typeof assignmentCountsSchema>;

export const serviceAssignmentSchema = z.object({
  id: z.string().uuid(),
  serviceId: z.string().uuid(),
  positionId: z.string().uuid(),
  teamId: z.string().uuid(),
  teamSlug: teamSlugSchema,
  teamName: z.string().min(1),
  category: z.string().min(1),
  positionName: z.string().min(1),
  profileId: z.string().uuid(),
  memberName: z.string().min(1),
  memberEmail: z.string().email(),
  status: assignmentStatusSchema,
  notes: z.string().nullable(),
  declineReason: z.string().nullable(),
  conflictOverride: z.boolean(),
  respondedAt: z.string().datetime().nullable(),
  conflicts: z.array(conflictWarningSchema),
});
export type ServiceAssignment = z.infer<typeof serviceAssignmentSchema>;

export const serviceSummarySchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1),
  serviceType: z.string().min(1),
  serviceDate: dateStringSchema,
  startTime: timeStringSchema,
  endTime: timeStringSchema.nullable(),
  location: z.string().min(1),
  rehearsalAt: z.string().datetime().nullable(),
  rehearsalNotes: z.string().nullable(),
  themeNotes: z.string().nullable(),
  status: serviceStatusSchema,
  templateId: z.string().uuid().nullable(),
  publishedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  assignmentCounts: assignmentCountsSchema,
  myAssignments: z.array(serviceAssignmentSchema),
});
export type ServiceSummary = z.infer<typeof serviceSummarySchema>;

export const serviceDetailSchema = z.object({
  service: serviceSummarySchema,
  assignments: z.array(serviceAssignmentSchema),
  conflictsCount: z.number().int().nonnegative(),
});
export type ServiceDetail = z.infer<typeof serviceDetailSchema>;

export const servicesQuerySchema = z.object({
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
  status: serviceStatusSchema.optional(),
});
export type ServicesQuery = z.infer<typeof servicesQuerySchema>;

export const createServiceRequestSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    serviceType: z.string().trim().min(2).max(64).default('Sunday Service'),
    serviceDate: dateStringSchema,
    startTime: timeStringSchema,
    endTime: timeStringSchema.nullable().optional(),
    location: z.string().trim().min(2).max(120).default('Main Sanctuary'),
    rehearsalAt: z.string().datetime().nullable().optional(),
    rehearsalNotes: z.string().trim().max(300).nullable().optional(),
    themeNotes: z.string().trim().max(500).nullable().optional(),
    templateId: z.string().uuid().nullable().optional(),
    status: z.enum(['draft', 'published']).default('draft'),
  })
  .refine(
    (value) => !value.endTime || value.endTime > value.startTime,
    {
      message: 'End time must be later than start time.',
      path: ['endTime'],
    },
  );
export type CreateServiceRequest = z.infer<typeof createServiceRequestSchema>;

export const updateServiceRequestSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    serviceType: z.string().trim().min(2).max(64).optional(),
    serviceDate: dateStringSchema.optional(),
    startTime: timeStringSchema.optional(),
    endTime: timeStringSchema.nullable().optional(),
    location: z.string().trim().min(2).max(120).optional(),
    rehearsalAt: z.string().datetime().nullable().optional(),
    rehearsalNotes: z.string().trim().max(300).nullable().optional(),
    themeNotes: z.string().trim().max(500).nullable().optional(),
    status: serviceStatusSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one service field must be provided.',
  })
  .refine(
    (value) =>
      !value.startTime || !value.endTime || value.endTime > value.startTime,
    {
      message: 'End time must be later than start time.',
      path: ['endTime'],
    },
  );
export type UpdateServiceRequest = z.infer<typeof updateServiceRequestSchema>;

export const createAssignmentRequestSchema = z.object({
  positionId: z.string().uuid(),
  profileId: z.string().uuid(),
  notes: z.string().trim().max(240).nullable().optional(),
  allowConflictOverride: z.boolean().default(false),
});
export type CreateAssignmentRequest = z.infer<
  typeof createAssignmentRequestSchema
>;

export const respondAssignmentRequestSchema = z
  .object({
    status: z.enum(['confirmed', 'declined']),
    declineReason: z.string().trim().max(300).nullable().optional(),
  })
  .refine(
    (value) =>
      value.status !== 'declined' ||
      (typeof value.declineReason === 'string' &&
        value.declineReason.trim().length >= 3),
    {
      message: 'Please provide a brief reason (at least 3 characters) when declining.',
      path: ['declineReason'],
    },
  );
export type RespondAssignmentRequest = z.infer<
  typeof respondAssignmentRequestSchema
>;

export const conflictsQuerySchema = z.object({
  profileId: z.string().uuid(),
  positionId: z.string().uuid().optional(),
});
export type ConflictsQuery = z.infer<typeof conflictsQuerySchema>;

export const conflictsCheckDataSchema = z.object({
  hasConflicts: z.boolean(),
  doubleBookings: z.array(conflictWarningSchema),
  blockouts: z.array(conflictWarningSchema),
  warnings: z.array(conflictWarningSchema),
});
export type ConflictsCheckData = z.infer<typeof conflictsCheckDataSchema>;

export const blockoutDateSchema = z.object({
  id: z.string().uuid(),
  profileId: z.string().uuid(),
  memberName: z.string().min(1),
  startDate: dateStringSchema,
  endDate: dateStringSchema,
  reason: z.string().nullable(),
  createdAt: z.string().datetime(),
});
export type BlockoutDate = z.infer<typeof blockoutDateSchema>;

export const blockoutsQuerySchema = z.object({
  profileId: z.string().uuid().optional(),
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
});
export type BlockoutsQuery = z.infer<typeof blockoutsQuerySchema>;

export const createBlockoutRequestSchema = z
  .object({
    startDate: dateStringSchema,
    endDate: dateStringSchema,
    reason: z.string().trim().max(240).nullable().optional(),
  })
  .refine((value) => value.endDate >= value.startDate, {
    message: 'End date must be on or after start date.',
    path: ['endDate'],
  });
export type CreateBlockoutRequest = z.infer<typeof createBlockoutRequestSchema>;

export const deleteResourceDataSchema = z.object({
  deleted: z.literal(true),
  id: z.string().uuid(),
});
export type DeleteResourceData = z.infer<typeof deleteResourceDataSchema>;

export const servicesListResponseSchema = apiSuccessSchema(
  z.array(serviceSummarySchema),
);
export const serviceSummaryResponseSchema =
  apiSuccessSchema(serviceSummarySchema);
export const serviceDetailResponseSchema =
  apiSuccessSchema(serviceDetailSchema);
export const deleteResourceResponseSchema = apiSuccessSchema(
  deleteResourceDataSchema,
);
export const assignmentResponseSchema = apiSuccessSchema(
  serviceAssignmentSchema,
);
export const conflictsCheckResponseSchema = apiSuccessSchema(
  conflictsCheckDataSchema,
);
export const blockoutsListResponseSchema = apiSuccessSchema(
  z.array(blockoutDateSchema),
);
export const blockoutResponseSchema = apiSuccessSchema(blockoutDateSchema);
