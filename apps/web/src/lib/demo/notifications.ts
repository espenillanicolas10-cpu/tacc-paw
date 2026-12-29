import crypto from 'node:crypto';
import {
  can,
  computeTimelineTimestamps,
  type MarkReadData,
  type MarkReadRequest,
  type NotificationItem,
  type NotificationsListData,
  type NotificationsQuery,
  type OfflineSnapshotData,
  type PushSubscribeRequest,
  type PushSubscriptionStatus,
  type RbacActor,
  type RunOfShowData,
  type RunOfShowItem,
  type SendServiceNotifyData,
  type SendServiceNotifyRequest,
  type SongDetail,
  type SongMediaLink,
} from '@paw/shared';
import { ApiHttpError } from '@/lib/api/errors';
import {
  buildServiceReminderEmailHtml,
  dispatchExternalChannels,
} from '@/lib/notifications/dispatch';
import {
  buildSchedulingIndexes,
  buildServiceSummaryIndexed,
} from './scheduling';
import {
  getInternalDemoStore,
  type DemoNotificationRecord,
  type DemoRunOfShowItemRecord,
  type DemoSongMediaRecord,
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
): { data: NotificationsListData; total: number } {
  const store = getInternalDemoStore();
  const mine = store.notifications
    .filter((n) => n.profileId === actor.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const unreadCount = mine.filter((n) => n.readAt === null).length;
  const filtered = mine.filter((n) => !query.unreadOnly || n.readAt === null);
  const start = (query.page - 1) * query.pageSize;
  const items = filtered
    .slice(start, start + query.pageSize)
    .map(buildNotificationDto);

  return {
    data: { items, unreadCount },
    total: filtered.length,
  };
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
    if (existing.profileId !== actor.id) {
      throw new ApiHttpError(
        409,
        'CONFLICT_DUPLICATE',
        'This push subscription endpoint is already registered to another account.',
      );
    }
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
  if (service.status === 'draft' || service.status === 'cancelled') {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'Reminders can only be sent for published services.',
    );
  }

  const targetTeamIds =
    input.teamIds && input.teamIds.length > 0
      ? input.teamIds
      : actor.role === 'ministry_admin'
        ? store.teams.map((t) => t.id)
        : actor.ledTeamIds;

  if (actor.role !== 'ministry_admin' && targetTeamIds.length === 0) {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_TEAM_SCOPE',
      'Team Leads must be assigned to at least one team to send reminders.',
    );
  }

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
  const store = getInternalDemoStore();
  const canSeeDrafts = can(actor, 'service:edit');

  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const endUtc = new Date(todayUtc.getTime() + days * 24 * 60 * 60 * 1000);
  const fromDate = todayUtc.toISOString().slice(0, 10);
  const toDate = endUtc.toISOString().slice(0, 10);

  const upcomingServices = store.services
    .filter((svc) => {
      if (
        !canSeeDrafts &&
        svc.status !== 'published' &&
        svc.status !== 'completed'
      ) {
        return false;
      }
      return svc.serviceDate >= fromDate && svc.serviceDate <= toDate;
    })
    .sort(
      (a, b) =>
        a.serviceDate.localeCompare(b.serviceDate) ||
        a.startTime.localeCompare(b.startTime),
    );

  // Build O(1) indexes once — zero N+1 loops across services, assignments, ROS, or songs
  const schedulingIndexes = buildSchedulingIndexes(store);
  const rosByServiceId = new Map<string, DemoRunOfShowItemRecord[]>();
  for (const item of store.runOfShowItems) {
    const bucket = rosByServiceId.get(item.serviceId);
    if (bucket) {
      bucket.push(item);
    } else {
      rosByServiceId.set(item.serviceId, [item]);
    }
  }
  const songsById = new Map(store.songs.map((s) => [s.id, s]));
  const mediaBySongId = new Map<string, DemoSongMediaRecord[]>();
  for (const media of store.songMediaLinks) {
    const bucket = mediaBySongId.get(media.songId);
    if (bucket) {
      bucket.push(media);
    } else {
      mediaBySongId.set(media.songId, [media]);
    }
  }

  const services = upcomingServices.map((svc) => {
    const { summary, assignments } = buildServiceSummaryIndexed(
      schedulingIndexes,
      svc,
      actor,
    );
    const conflictsCount = assignments.filter(
      (a) => a.conflicts.length > 0,
    ).length;
    return {
      service: summary,
      assignments,
      conflictsCount,
    };
  });

  const referencedSongIds = new Set<string>();
  const runOfShows: RunOfShowData[] = upcomingServices.map((svc) => {
    const records = [...(rosByServiceId.get(svc.id) ?? [])].sort(
      (a, b) => a.sortOrder - b.sortOrder,
    );
    const timeline = computeTimelineTimestamps(
      svc.startTime,
      records.map((r) => ({
        durationSeconds: r.durationSeconds,
        itemType: r.itemType,
      })),
    );
    const items: RunOfShowItem[] = records.map((r, idx) => {
      if (r.songId) referencedSongIds.add(r.songId);
      const song = r.songId ? songsById.get(r.songId) : undefined;
      return {
        id: r.id,
        serviceId: r.serviceId,
        sortOrder: idx + 1,
        itemType: r.itemType,
        title: r.title,
        durationSeconds: r.durationSeconds,
        startTimestamp: timeline.itemStartTimes[idx] ?? svc.startTime,
        songId: r.songId,
        songTitle: song?.title ?? null,
        songDefaultKey: song?.defaultKey ?? null,
        songKeyOverride: r.songKeyOverride,
        effectiveKey: r.songKeyOverride ?? song?.defaultKey ?? null,
        assigneeLabel: r.assigneeLabel,
        cueMusic: r.cueMusic,
        cueTech: r.cueTech,
        cuePresentor: r.cuePresentor,
        cueUsher: r.cueUsher,
      };
    });

    return {
      serviceId: svc.id,
      startTime: svc.startTime,
      estimatedEndTime: timeline.estimatedEndTime,
      totalDurationSeconds: timeline.totalDurationSeconds,
      items,
    };
  });

  const orderedSongs = [...store.songs].sort((a, b) => {
    const aRef = referencedSongIds.has(a.id) ? 0 : 1;
    const bRef = referencedSongIds.has(b.id) ? 0 : 1;
    return aRef - bRef || a.title.localeCompare(b.title);
  });

  const songs: SongDetail[] = orderedSongs.slice(0, 50).map((song) => {
    const mediaLinks: SongMediaLink[] = [
      ...(mediaBySongId.get(song.id) ?? []),
    ]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((m) => ({
        id: m.id,
        songId: m.songId,
        provider: m.provider,
        category: m.category,
        label: m.label,
        url: m.url,
        notes: m.notes,
        sortOrder: m.sortOrder,
        createdAt: m.createdAt,
      }));
    return {
      id: song.id,
      title: song.title,
      artist: song.artist,
      defaultKey: song.defaultKey,
      bpm: song.bpm,
      timeSignature: song.timeSignature,
      ccliNumber: song.ccliNumber,
      tags: [...song.tags],
      hasPdf: Boolean(song.pdfStoragePath),
      mediaCount: mediaLinks.length,
      updatedAt: song.updatedAt,
      chordproContent: song.chordproContent,
      pdfStoragePath: song.pdfStoragePath,
      notes: song.notes,
      mediaLinks,
      createdAt: song.createdAt,
    };
  });

  return {
    syncedAt: now.toISOString(),
    daysWindow: days,
    services,
    runOfShows,
    songs,
  };
}
