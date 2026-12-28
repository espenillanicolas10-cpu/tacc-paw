import { z } from 'zod';
import { apiSuccessSchema } from '../api-envelope';
import { notificationTypeSchema } from '../enums';
import { runOfShowDataSchema } from './run-of-show';
import { serviceDetailSchema } from './scheduling';
import { songDetailSchema } from './songs';
import { isSafePushEndpointUrl } from './url';

export { isSafePushEndpointUrl };

export const notificationChannelSchema = z.enum(['in_app', 'push', 'email']);
export type NotificationChannel = z.infer<typeof notificationChannelSchema>;

export const notificationItemSchema = z.object({
  id: z.string().uuid(),
  profileId: z.string().uuid(),
  type: notificationTypeSchema,
  title: z.string().min(1),
  body: z.string().min(1),
  linkUrl: z.string().nullable(),
  metadata: z.record(z.unknown()),
  readAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});
export type NotificationItem = z.infer<typeof notificationItemSchema>;

export const notificationsQuerySchema = z.object({
  unreadOnly: z.boolean().default(false),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(50),
});
export type NotificationsQuery = z.infer<typeof notificationsQuerySchema>;

export const notificationsListDataSchema = z.object({
  items: z.array(notificationItemSchema),
  unreadCount: z.number().int().nonnegative(),
});
export type NotificationsListData = z.infer<typeof notificationsListDataSchema>;

export const markReadRequestSchema = z
  .object({
    ids: z.array(z.string().uuid()).min(1).optional(),
    all: z.boolean().optional(),
  })
  .refine((v) => v.all === true || (Array.isArray(v.ids) && v.ids.length > 0), {
    message: 'Provide either "all: true" or at least one notification ID.',
  });
export type MarkReadRequest = z.infer<typeof markReadRequestSchema>;

export const markReadDataSchema = z.object({
  updatedCount: z.number().int().nonnegative(),
  unreadCount: z.number().int().nonnegative(),
});
export type MarkReadData = z.infer<typeof markReadDataSchema>;

const pushEndpointUrlSchema = z
  .string()
  .url()
  .refine(isSafePushEndpointUrl, {
    message: 'Push endpoint must be a public https:// URL.',
  });

export const pushSubscribeRequestSchema = z.object({
  endpoint: pushEndpointUrlSchema,
  keys: z.object({
    p256dh: z.string().min(8),
    auth: z.string().min(8),
  }),
  userAgent: z.string().max(240).nullable().optional(),
});
export type PushSubscribeRequest = z.infer<typeof pushSubscribeRequestSchema>;

export const pushUnsubscribeRequestSchema = z.object({
  endpoint: pushEndpointUrlSchema,
});
export type PushUnsubscribeRequest = z.infer<
  typeof pushUnsubscribeRequestSchema
>;

export const pushSubscriptionStatusSchema = z.object({
  subscribed: z.boolean(),
  subscriptionCount: z.number().int().nonnegative(),
});
export type PushSubscriptionStatus = z.infer<
  typeof pushSubscriptionStatusSchema
>;

export const sendServiceNotifyRequestSchema = z.object({
  teamIds: z.array(z.string().uuid()).optional(),
  channels: z
    .array(notificationChannelSchema)
    .min(1)
    .default(['in_app', 'push', 'email']),
  message: z.string().trim().max(400).nullable().optional(),
});
export type SendServiceNotifyRequest = z.infer<
  typeof sendServiceNotifyRequestSchema
>;

export const sendServiceNotifyDataSchema = z.object({
  serviceId: z.string().uuid(),
  recipientsCount: z.number().int().nonnegative(),
  queuedChannels: z.array(notificationChannelSchema),
  deliverySummary: z.object({
    inAppCreated: z.number().int().nonnegative(),
    pushQueued: z.number().int().nonnegative(),
    emailQueued: z.number().int().nonnegative(),
    demoSimulated: z.boolean(),
  }),
});
export type SendServiceNotifyData = z.infer<typeof sendServiceNotifyDataSchema>;

export const offlineUpcomingQuerySchema = z.object({
  days: z.number().int().min(1).max(30).default(14),
});
export type OfflineUpcomingQuery = z.infer<typeof offlineUpcomingQuerySchema>;

export const offlineSnapshotDataSchema = z.object({
  syncedAt: z.string().datetime(),
  daysWindow: z.number().int().min(1).max(30),
  services: z.array(serviceDetailSchema),
  runOfShows: z.array(runOfShowDataSchema),
  songs: z.array(songDetailSchema),
});
export type OfflineSnapshotData = z.infer<typeof offlineSnapshotDataSchema>;

export const notificationsListResponseSchema = apiSuccessSchema(
  notificationsListDataSchema,
);
export const markReadResponseSchema = apiSuccessSchema(markReadDataSchema);
export const pushSubscriptionStatusResponseSchema = apiSuccessSchema(
  pushSubscriptionStatusSchema,
);
export const sendServiceNotifyResponseSchema = apiSuccessSchema(
  sendServiceNotifyDataSchema,
);
export const offlineSnapshotResponseSchema = apiSuccessSchema(
  offlineSnapshotDataSchema,
);
