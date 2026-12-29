import { z } from 'zod';
import { apiSuccessSchema } from '../api-envelope';
import { runItemTypeSchema } from '../enums';
import { timeStringSchema } from './scheduling';

export const runOfShowItemSchema = z.object({
  id: z.string().uuid(),
  serviceId: z.string().uuid(),
  sortOrder: z.number().int().positive(),
  itemType: runItemTypeSchema,
  title: z.string().min(1),
  durationSeconds: z.number().int().nonnegative(),
  startTimestamp: timeStringSchema,
  songId: z.string().uuid().nullable(),
  songTitle: z.string().nullable(),
  songDefaultKey: z.string().nullable(),
  songKeyOverride: z.string().nullable(),
  effectiveKey: z.string().nullable(),
  assigneeLabel: z.string().nullable(),
  cueMusic: z.string().nullable(),
  cueTech: z.string().nullable(),
  cuePresentor: z.string().nullable(),
  cueUsher: z.string().nullable(),
});
export type RunOfShowItem = z.infer<typeof runOfShowItemSchema>;

export const runOfShowDataSchema = z.object({
  serviceId: z.string().uuid(),
  startTime: timeStringSchema,
  estimatedEndTime: timeStringSchema,
  totalDurationSeconds: z.number().int().nonnegative(),
  items: z.array(runOfShowItemSchema),
});
export type RunOfShowData = z.infer<typeof runOfShowDataSchema>;

export const createRunOfShowItemRequestSchema = z.object({
  itemType: runItemTypeSchema.default('segment'),
  title: z.string().trim().min(2).max(120),
  durationSeconds: z.number().int().min(0).max(14_400).default(300),
  songId: z.string().uuid().nullable().optional(),
  songKeyOverride: z.string().trim().max(6).nullable().optional(),
  assigneeLabel: z.string().trim().max(64).nullable().optional(),
  cueMusic: z.string().trim().max(240).nullable().optional(),
  cueTech: z.string().trim().max(240).nullable().optional(),
  cuePresentor: z.string().trim().max(240).nullable().optional(),
  cueUsher: z.string().trim().max(240).nullable().optional(),
  insertAt: z.number().int().positive().optional(),
});
export type CreateRunOfShowItemRequest = z.infer<
  typeof createRunOfShowItemRequestSchema
>;

export const updateRunOfShowItemRequestSchema = z
  .object({
    itemType: runItemTypeSchema.optional(),
    title: z.string().trim().min(2).max(120).optional(),
    durationSeconds: z.number().int().min(0).max(14_400).optional(),
    songId: z.string().uuid().nullable().optional(),
    songKeyOverride: z.string().trim().max(6).nullable().optional(),
    assigneeLabel: z.string().trim().max(64).nullable().optional(),
    cueMusic: z.string().trim().max(240).nullable().optional(),
    cueTech: z.string().trim().max(240).nullable().optional(),
    cuePresentor: z.string().trim().max(240).nullable().optional(),
    cueUsher: z.string().trim().max(240).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one run-of-show field must be provided.',
  });
export type UpdateRunOfShowItemRequest = z.infer<
  typeof updateRunOfShowItemRequestSchema
>;

export const reorderRunOfShowRequestSchema = z.object({
  orderedItemIds: z.array(z.string().uuid()).min(1),
});
export type ReorderRunOfShowRequest = z.infer<
  typeof reorderRunOfShowRequestSchema
>;

export const applyTemplateRequestSchema = z.object({
  templateId: z.string().uuid(),
  mode: z.enum(['replace', 'append']).default('replace'),
});
export type ApplyTemplateRequest = z.infer<typeof applyTemplateRequestSchema>;

export const templateItemInputSchema = z.object({
  itemType: runItemTypeSchema.default('segment'),
  title: z.string().trim().min(2).max(120),
  durationSeconds: z.number().int().min(0).max(14_400).default(300),
  assigneeLabel: z.string().trim().max(64).nullable().optional(),
  cueMusic: z.string().trim().max(240).nullable().optional(),
  cueTech: z.string().trim().max(240).nullable().optional(),
  cuePresentor: z.string().trim().max(240).nullable().optional(),
  cueUsher: z.string().trim().max(240).nullable().optional(),
});
export type TemplateItemInput = z.infer<typeof templateItemInputSchema>;

export const serviceTemplateItemSchema = z.object({
  id: z.string().uuid(),
  templateId: z.string().uuid(),
  sortOrder: z.number().int().positive(),
  itemType: runItemTypeSchema,
  title: z.string().min(1),
  durationSeconds: z.number().int().nonnegative(),
  assigneeLabel: z.string().nullable(),
  cueMusic: z.string().nullable(),
  cueTech: z.string().nullable(),
  cuePresentor: z.string().nullable(),
  cueUsher: z.string().nullable(),
});
export type ServiceTemplateItem = z.infer<typeof serviceTemplateItemSchema>;

export const serviceTemplateSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  description: z.string().nullable(),
  defaultStart: timeStringSchema.nullable(),
  totalDurationSeconds: z.number().int().nonnegative(),
  items: z.array(serviceTemplateItemSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type ServiceTemplate = z.infer<typeof serviceTemplateSchema>;

export const createTemplateRequestSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).nullable().optional(),
  defaultStart: timeStringSchema.nullable().optional(),
  items: z.array(templateItemInputSchema).min(1),
});
export type CreateTemplateRequest = z.infer<typeof createTemplateRequestSchema>;

export const duplicateTemplateRequestSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
});
export type DuplicateTemplateRequest = z.infer<
  typeof duplicateTemplateRequestSchema
>;

export const updateTemplateRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(300).nullable().optional(),
    defaultStart: timeStringSchema.nullable().optional(),
    items: z.array(templateItemInputSchema).min(1).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one template field must be provided.',
  });
export type UpdateTemplateRequest = z.infer<typeof updateTemplateRequestSchema>;

export const runOfShowResponseSchema = apiSuccessSchema(runOfShowDataSchema);
export const runOfShowItemResponseSchema =
  apiSuccessSchema(runOfShowItemSchema);
export const templatesListResponseSchema = apiSuccessSchema(
  z.array(serviceTemplateSchema),
);
export const templateDetailResponseSchema = apiSuccessSchema(
  serviceTemplateSchema,
);
