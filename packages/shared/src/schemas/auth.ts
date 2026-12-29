import { z } from 'zod';
import { apiSuccessSchema } from '../api-envelope';
import {
  accountStatusSchema,
  ministryRoleSchema,
  teamSlugSchema,
} from '../enums';

export const DEMO_PERSONAS = [
  'admin',
  'music_lead',
  'production_lead',
  'ushering_lead',
  'member',
  'pending',
] as const;

export const demoPersonaSchema = z.enum(DEMO_PERSONAS);
export type DemoPersona = z.infer<typeof demoPersonaSchema>;

export const themePreferenceSchema = z.enum(['dark', 'light']);
export type ThemePreference = z.infer<typeof themePreferenceSchema>;

export const profileSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string().min(2),
  phone: z.string().nullable(),
  avatarUrl: z.string().url().nullable(),
  role: ministryRoleSchema,
  status: accountStatusSchema,
  preferredTheme: themePreferenceSchema,
  emailAlerts: z.boolean(),
  pushAlerts: z.boolean(),
  approvedBy: z.string().uuid().nullable().optional(),
  approvedAt: z.string().datetime().nullable().optional(),
  suspensionReason: z.string().max(240).nullable().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Profile = z.infer<typeof profileSchema>;

export const memberPositionSummarySchema = z.object({
  positionId: z.string().uuid(),
  teamId: z.string().uuid(),
  teamSlug: teamSlugSchema,
  teamName: z.string().min(1),
  category: z.string().min(1),
  positionName: z.string().min(1),
  isPrimary: z.boolean(),
});
export type MemberPositionSummary = z.infer<typeof memberPositionSummarySchema>;

export const meDataSchema = z.object({
  profile: profileSchema,
  ledTeamIds: z.array(z.string().uuid()),
  ledTeamSlugs: z.array(teamSlugSchema),
  positions: z.array(memberPositionSummarySchema),
  mode: z.enum(['demo', 'supabase']),
  demoPersona: demoPersonaSchema.optional(),
});
export type MeData = z.infer<typeof meDataSchema>;

export const meResponseSchema = apiSuccessSchema(meDataSchema);
export type MeResponse = z.infer<typeof meResponseSchema>;

export const updatePreferencesRequestSchema = z
  .object({
    preferredTheme: themePreferenceSchema.optional(),
    emailAlerts: z.boolean().optional(),
    pushAlerts: z.boolean().optional(),
    phone: z.string().max(32).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one preference field must be provided.',
  });
export type UpdatePreferencesRequest = z.infer<
  typeof updatePreferencesRequestSchema
>;

export const updatePreferencesResponseSchema = apiSuccessSchema(profileSchema);
export type UpdatePreferencesResponse = z.infer<
  typeof updatePreferencesResponseSchema
>;
