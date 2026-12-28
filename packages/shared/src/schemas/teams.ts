import { z } from 'zod';
import { apiSuccessSchema } from '../api-envelope';
import {
  accountStatusSchema,
  ministryRoleSchema,
  teamSlugSchema,
} from '../enums';
import { memberPositionSummarySchema, profileSchema } from './auth';

export const positionSchema = z.object({
  id: z.string().uuid(),
  teamId: z.string().uuid(),
  category: z.string().min(1),
  name: z.string().min(1),
  sortOrder: z.number().int().nonnegative(),
  isActive: z.boolean(),
});
export type Position = z.infer<typeof positionSchema>;

export const teamLeadSummarySchema = z.object({
  id: z.string().uuid(),
  fullName: z.string().min(1),
  email: z.string().email(),
});
export type TeamLeadSummary = z.infer<typeof teamLeadSummarySchema>;

export const teamWithPositionsSchema = z.object({
  id: z.string().uuid(),
  slug: teamSlugSchema,
  name: z.string().min(1),
  description: z.string().nullable(),
  sortOrder: z.number().int().nonnegative(),
  leads: z.array(teamLeadSummarySchema),
  positions: z.array(positionSchema),
});
export type TeamWithPositions = z.infer<typeof teamWithPositionsSchema>;

export const teamsListResponseSchema = apiSuccessSchema(
  z.array(teamWithPositionsSchema),
);
export type TeamsListResponse = z.infer<typeof teamsListResponseSchema>;

export const createPositionRequestSchema = z.object({
  teamId: z.string().uuid(),
  category: z.string().trim().min(2).max(48),
  name: z.string().trim().min(2).max(64),
  sortOrder: z.number().int().min(0).max(999).optional(),
});
export type CreatePositionRequest = z.infer<typeof createPositionRequestSchema>;

export const updatePositionRequestSchema = z
  .object({
    category: z.string().trim().min(2).max(48).optional(),
    name: z.string().trim().min(2).max(64).optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one position field must be provided.',
  });
export type UpdatePositionRequest = z.infer<typeof updatePositionRequestSchema>;

export const positionResponseSchema = apiSuccessSchema(positionSchema);

export const archivePositionDataSchema = z.object({
  id: z.string().uuid(),
  isActive: z.literal(false),
});
export const archivePositionResponseSchema = apiSuccessSchema(
  archivePositionDataSchema,
);

export const memberDirectoryItemSchema = z.object({
  profile: profileSchema,
  ledTeamIds: z.array(z.string().uuid()),
  ledTeamSlugs: z.array(teamSlugSchema),
  positions: z.array(memberPositionSummarySchema),
});
export type MemberDirectoryItem = z.infer<typeof memberDirectoryItemSchema>;

export const membersQuerySchema = z.object({
  status: accountStatusSchema.optional(),
  teamId: z.string().uuid().optional(),
  positionId: z.string().uuid().optional(),
  q: z.string().trim().max(120).optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(50),
});
export type MembersQuery = z.infer<typeof membersQuerySchema>;

export const membersListDataSchema = z.object({
  items: z.array(memberDirectoryItemSchema),
  total: z.number().int().nonnegative(),
});
export type MembersListData = z.infer<typeof membersListDataSchema>;

export const membersListResponseSchema = apiSuccessSchema(
  membersListDataSchema,
);
export const memberDetailResponseSchema = apiSuccessSchema(
  memberDirectoryItemSchema,
);

export const approveMemberRequestSchema = z.object({
  positionIds: z.array(z.string().uuid()).optional(),
});
export type ApproveMemberRequest = z.infer<typeof approveMemberRequestSchema>;

export const rejectMemberRequestSchema = z.object({
  reason: z.string().trim().max(240).optional(),
});
export type RejectMemberRequest = z.infer<typeof rejectMemberRequestSchema>;

export const updateMemberRolesRequestSchema = z
  .object({
    role: ministryRoleSchema,
    ledTeamIds: z.array(z.string().uuid()).optional(),
  })
  .refine(
    (value) =>
      value.role !== 'team_lead' ||
      (Array.isArray(value.ledTeamIds) && value.ledTeamIds.length > 0),
    {
      message: 'Team Lead role requires at least one assigned team.',
      path: ['ledTeamIds'],
    },
  );
export type UpdateMemberRolesRequest = z.infer<
  typeof updateMemberRolesRequestSchema
>;

export const updateMemberPositionsRequestSchema = z.object({
  positionIds: z.array(z.string().uuid()),
  primaryPositionId: z.string().uuid().nullable().optional(),
  teamId: z.string().uuid().optional(),
});
export type UpdateMemberPositionsRequest = z.infer<
  typeof updateMemberPositionsRequestSchema
>;

export const inviteStatusSchema = z.enum(['active', 'used', 'expired']);
export type InviteStatus = z.infer<typeof inviteStatusSchema>;

export const inviteSchema = z.object({
  id: z.string().uuid(),
  token: z.string().min(6),
  email: z.string().email().nullable(),
  assignedRole: ministryRoleSchema,
  ledTeamIds: z.array(z.string().uuid()).default([]),
  notes: z.string().nullable(),
  status: inviteStatusSchema,
  inviteUrl: z.string().min(1),
  createdBy: z.string().uuid(),
  createdByName: z.string().min(1),
  expiresAt: z.string().datetime(),
  usedBy: z.string().uuid().nullable(),
  usedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});
export type Invite = z.infer<typeof inviteSchema>;

export const invitesListResponseSchema = apiSuccessSchema(
  z.array(inviteSchema),
);
export const inviteResponseSchema = apiSuccessSchema(inviteSchema);

export const createInviteRequestSchema = z
  .object({
    email: z.string().trim().email().nullable().optional(),
    assignedRole: ministryRoleSchema.default('member'),
    ledTeamIds: z.array(z.string().uuid()).optional(),
    expiresInDays: z.number().int().min(1).max(30).default(7),
    notes: z.string().trim().max(240).nullable().optional(),
  })
  .refine(
    (value) =>
      value.assignedRole !== 'team_lead' ||
      (Array.isArray(value.ledTeamIds) && value.ledTeamIds.length > 0),
    {
      message: 'Team Lead invites require at least one assigned team.',
      path: ['ledTeamIds'],
    },
  );
export type CreateInviteRequest = z.infer<typeof createInviteRequestSchema>;

export const deleteInviteDataSchema = z.object({
  deleted: z.literal(true),
  id: z.string().uuid(),
});
export const deleteInviteResponseSchema = apiSuccessSchema(
  deleteInviteDataSchema,
);

export const invitePreviewSchema = z.object({
  token: z.string().min(6),
  assignedRole: ministryRoleSchema,
  emailHint: z.string().nullable(),
  notes: z.string().nullable(),
  status: inviteStatusSchema,
  expiresAt: z.string().datetime(),
});
export type InvitePreview = z.infer<typeof invitePreviewSchema>;

export const invitePreviewResponseSchema = apiSuccessSchema(
  invitePreviewSchema,
);

export const acceptInviteRequestSchema = z.object({
  token: z.string().trim().min(6),
});
export type AcceptInviteRequest = z.infer<typeof acceptInviteRequestSchema>;

export const acceptInviteResponseSchema = apiSuccessSchema(
  memberDirectoryItemSchema,
);
