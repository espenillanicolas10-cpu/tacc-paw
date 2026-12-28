import crypto from 'node:crypto';
import {
  can,
  type MarkReadData,
  type MarkReadRequest,
  type NotificationItem,
  type NotificationsListData,
  type NotificationsQuery,
  type OfflineSnapshotData,
  type PushSubscribeRequest,
  type PushSubscriptionStatus,
  type RbacActor,
  type SendServiceNotifyData,
  type SendServiceNotifyRequest,
} from '@paw/shared';
import { ApiHttpError } from '@/lib/api/errors';
import {
  buildServiceReminderEmailHtml,
  dispatchExternalChannels,
} from '@/lib/notifications/dispatch';
import { getDemoRunOfShow } from './run-of-show';
import { getDemoServiceDetail, listDemoServices } from './scheduling';
import { getDemoSongDetail, listDemoSongs } from './songs';
import {
  getInternalDemoStore,
  type DemoNotificationRecord,
} from './store';

function buildNotificationDto(record: DemoNotificationRecord): NotificationItem {
  return {
    id: record.id,
    profileId: record.profileId,
    type: record.type,
    title: record.title,
    body: record.body,
    linkUrl: record.linkUrl,
    metadata: { ...record.metadata },
    readAt: record.readAt,
    createdAt: record.createdAt,
  };
}

export function listDemoNotifications(
  actor: RbacActor,
  query: NotificationsQuery,
): NotificationsListData {
  const store = getInternalDemoStore();
  const mine = store.notifications
    .filter((n) => n.profileId === actor.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const unreadCount = mine.filter((n) => n.readAt === null).length;
  const items = mine
    .filter((n) => !query.unreadOnly || n.readAt === null)
    .map(buildNotificationDto);

  return { items, unreadCount };
}

export function markDemoNotificationsRead(
  actor: RbacActor,
  input: MarkReadRequest,
): MarkReadData {
  const store = getInternalDemoStore();
  const now = new Date().toISOString();
  const idSet = input.ids ? new Set(input.ids) : null;
  let updatedCount = 0;

  for (const n of store.notifications) {
    if (n.profileId !== actor.id || n.readAt !== null) continue;
    if (input.all || (idSet && idSet.has(n.id))) {
      n.readAt = now;
      updatedCount += 1;
    }
  }

  const unreadCount = store.notifications.filter(
    (n) => n.profileId === actor.id && n.readAt === null,
  ).length;

  return { updatedCount, unreadCount };
}

export function subscribeDemoPush(
  actor: RbacActor,
  input: PushSubscribeRequest,
): PushSubscriptionStatus {
  const store = getInternalDemoStore();
  const existing = store.pushSubscriptions.find(
    (s) => s.endpoint === input.endpoint,
  );
  if (existing) {
    existing.profileId = actor.id;
    existing.p256dh = input.keys.p256dh;
    existing.auth = input.keys.auth;
    existing.userAgent = input.userAgent ?? null;
  } else {
    store.pushSubscriptions.push({
      id: crypto.randomUUID(),
      profileId: actor.id,
      endpoint: input.endpoint,
      p256dh: input.keys.p256dh,
      auth: input.keys.auth,
      userAgent: input.userAgent ?? null,
      createdAt: new Date().toISOString(),
    });
  }

  const count = store.pushSubscriptions.filter(
    (s) => s.profileId === actor.id,
  ).length;

  return { subscribed: count > 0, subscriptionCount: count };
}

export function unsubscribeDemoPush(
  actor: RbacActor,
  endpoint: string,
): PushSubscriptionStatus {
  const store = getInternalDemoStore();
  store.pushSubscriptions = store.pushSubscriptions.filter(
    (s) => !(s.profileId === actor.id && s.endpoint === endpoint),
  );
  const count = store.pushSubscriptions.filter(
    (s) => s.profileId === actor.id,
  ).length;
  return { subscribed: count > 0, subscriptionCount: count };
}

export async function notifyDemoServiceTeam(
  serviceId: string,
  actor: RbacActor,
  input: SendServiceNotifyRequest,
): Promise<SendServiceNotifyData> {
  if (actor.role === 'member') {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_ROLE',
      'Only Team Leads and Ministry Admins can dispatch service reminders.',
    );
  }

  const store = getInternalDemoStore();
  const service = store.services.find((s) => s.id === serviceId);
  if (!service) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }

  const targetTeamIds =
    input.teamIds && input.teamIds.length > 0
      ? input.teamIds
      : actor.role === 'ministry_admin'
        ? store.teams.map((t) => t.id)
        : actor.ledTeamIds;

  for (const tid of targetTeamIds) {
    if (!can(actor, 'notification:send_service', { teamId: tid })) {
      throw new ApiHttpError(
        403,
        'FORBIDDEN_TEAM_SCOPE',
        'Team Leads can only send reminders to their own team.',
      );
    }
  }

  const targetSet = new Set(targetTeamIds);
  const recipientIds = new Set<string>();
  for (const asn of store.assignments) {
    if (asn.serviceId !== serviceId || asn.status === 'declined') continue;
    const pos = store.positions.find((p) => p.id === asn.positionId);
    if (pos && targetSet.has(pos.teamId)) {
      recipientIds.add(asn.profileId);
    }
  }

  const recipients = store.members
    .filter(
      (m) => m.profile.status === 'active' && recipientIds.has(m.profile.id),
    )
    .map((m) => ({
      id: m.profile.id,
      email: m.profile.email,
      fullName: m.profile.fullName,
      emailAlerts: m.profile.emailAlerts,
      pushAlerts: m.profile.pushAlerts,
    }));

  const title = `Reminder: ${service.title}`;
  const body =
    input.message ??
    `${service.serviceDate} at ${service.startTime} (${service.location}). Please check your lineup and cues.`;
  const linkUrl = `/services/${serviceId}`;
  const now = new Date().toISOString();

  let inAppCreated = 0;
  if (input.channels.includes('in_app')) {
    for (const r of recipients) {
      store.notifications.unshift({
        id: crypto.randomUUID(),
        profileId: r.id,
        type: 'service_reminder',
        title,
        body,
        linkUrl,
        metadata: { serviceId },
        readAt: null,
        createdAt: now,
      });
      inAppCreated += 1;
    }
  }

  const external = await dispatchExternalChannels({
    channels: input.channels,
    recipients,
    pushSubscriptions: store.pushSubscriptions,
    title,
    body,
    linkUrl,
    emailHtml: buildServiceReminderEmailHtml({
      serviceTitle: service.title,
      serviceDate: service.serviceDate,
      startTime: service.startTime,
      location: service.location,
      message: input.message,
    }),
  });

  return {
    serviceId,
    recipientsCount: recipients.length,
    queuedChannels: input.channels,
    deliverySummary: {
      inAppCreated,
      pushQueued: external.pushQueued,
      emailQueued: external.emailQueued,
      demoSimulated: external.demoSimulated,
    },
  };
}

export function getDemoOfflineUpcomingBundle(
  actor: RbacActor,
  days: number,
): OfflineSnapshotData {
  const summaries = listDemoServices(actor, {});
  const services = summaries.map((s) => getDemoServiceDetail(s.id, actor));
  const runOfShows = summaries.map((s) => getDemoRunOfShow(s.id, actor));
  const songList = listDemoSongs({});
  const songs = songList.items.slice(0, 50).map((s) => getDemoSongDetail(s.id));

  return {
    syncedAt: new Date().toISOString(),
    daysWindow: days,
    services,
    runOfShows,
    songs,
  };
}
