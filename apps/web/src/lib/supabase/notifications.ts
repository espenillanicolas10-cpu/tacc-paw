import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@paw/db';
import {
  can,
  checkAssignmentConflicts,
  computeTimelineTimestamps,
  type AssignmentCounts,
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
  type ServiceAssignment,
  type ServiceSummary,
  type SongDetail,
  type SongMediaLink,
} from '@paw/shared';
import { ApiHttpError } from '@/lib/api/errors';
import {
  buildServiceReminderEmailHtml,
  dispatchExternalChannels,
} from '@/lib/notifications/dispatch';
import { createAdminSupabaseClient } from './admin';
import { getSupabaseServiceRoleKey } from './config';
import { toIsoTimestamp } from './mappers';
import { normalizeClockTime } from './scheduling';

type DbClient = SupabaseClient<Database>;
type NotificationRow = Database['public']['Tables']['notifications']['Row'];
type RosRow = Database['public']['Tables']['run_of_show_items']['Row'];
type SongMediaRow = Database['public']['Tables']['song_media_links']['Row'];
type AssignmentRow = Database['public']['Tables']['service_assignments']['Row'];

function mapDbError(
  error: { code?: string; message: string },
  fallback: string,
): never {
  if (error.code === '42501') {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_TEAM_SCOPE',
      'You do not have permission to perform this action.',
    );
  }
  if (error.code === '23505') {
    throw new ApiHttpError(
      409,
      'CONFLICT_DUPLICATE',
      'A matching record already exists.',
    );
  }
  if (error.code === 'PGRST116') {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Requested record was not found.');
  }
  throw new ApiHttpError(500, 'INTERNAL_ERROR', `${fallback}: ${error.message}`);
}

function asMetadataObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function buildNotificationDto(row: NotificationRow): NotificationItem {
  return {
    id: row.id,
    profileId: row.profile_id,
    type: row.type,
    title: row.title,
    body: row.body,
    linkUrl: row.link_url,
    metadata: asMetadataObject(row.metadata),
    readAt: row.read_at ? toIsoTimestamp(row.read_at) : null,
    createdAt: toIsoTimestamp(row.created_at),
  };
}

export async function listSupabaseNotifications(
  supabase: DbClient,
  actor: RbacActor,
  query: NotificationsQuery,
): Promise<{ data: NotificationsListData; total: number }> {
  const [unreadRes, listRes] = await Promise.all([
    supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('profile_id', actor.id)
      .is('read_at', null),
    (() => {
      let q = supabase
        .from('notifications')
        .select('*', { count: 'exact' })
        .eq('profile_id', actor.id)
        .order('created_at', { ascending: false });
      if (query.unreadOnly) {
        q = q.is('read_at', null);
      }
      const start = (query.page - 1) * query.pageSize;
      return q.range(start, start + query.pageSize - 1);
    })(),
  ]);

  if (unreadRes.error) {
    mapDbError(unreadRes.error, 'Failed to count unread notifications');
  }
  if (listRes.error) {
    mapDbError(listRes.error, 'Failed to load notifications');
  }

  return {
    data: {
      items: (listRes.data ?? []).map(buildNotificationDto),
      unreadCount: unreadRes.count ?? 0,
    },
    total: listRes.count ?? 0,
  };
}

export async function markSupabaseNotificationsRead(
  supabase: DbClient,
  actor: RbacActor,
  input: MarkReadRequest,
): Promise<MarkReadData> {
  const now = new Date().toISOString();
  let updateQuery = supabase
    .from('notifications')
    .update({ read_at: now })
    .eq('profile_id', actor.id)
    .is('read_at', null);

  if (!input.all && input.ids && input.ids.length > 0) {
    updateQuery = updateQuery.in('id', input.ids);
  } else if (!input.all) {
    const { count } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('profile_id', actor.id)
      .is('read_at', null);
    return { updatedCount: 0, unreadCount: count ?? 0 };
  }

  const { data: updatedRows, error: updateError } = await updateQuery.select('id');
  if (updateError) {
    mapDbError(updateError, 'Failed to mark notifications as read');
  }

  const { count: remainingUnread, error: countError } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('profile_id', actor.id)
    .is('read_at', null);

  if (countError) {
    mapDbError(countError, 'Failed to count remaining unread notifications');
  }

  return {
    updatedCount: (updatedRows ?? []).length,
    unreadCount: remainingUnread ?? 0,
  };
}

export async function subscribeSupabasePush(
  supabase: DbClient,
  actor: RbacActor,
  input: PushSubscribeRequest,
): Promise<PushSubscriptionStatus> {
  const { data: existing, error: findError } = await supabase
    .from('push_subscriptions')
    .select('id, profile_id')
    .eq('endpoint', input.endpoint)
    .maybeSingle();

  if (findError) {
    mapDbError(findError, 'Failed to check push subscription');
  }

  if (existing) {
    const { error: updateError } = await supabase
      .from('push_subscriptions')
      .update({
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        user_agent: input.userAgent ?? null,
      })
      .eq('id', existing.id);
    if (updateError) {
      mapDbError(updateError, 'Failed to update push subscription');
    }
  } else {
    const { error: insertError } = await supabase
      .from('push_subscriptions')
      .insert({
        profile_id: actor.id,
        endpoint: input.endpoint,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        user_agent: input.userAgent ?? null,
      });
    if (insertError) {
      if (insertError.code === '23505') {
        throw new ApiHttpError(
          409,
          'CONFLICT_DUPLICATE',
          'This push subscription endpoint is already registered to another account.',
        );
      }
      mapDbError(insertError, 'Failed to save push subscription');
    }
  }

  const { count, error: countError } = await supabase
    .from('push_subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('profile_id', actor.id);

  if (countError) {
    mapDbError(countError, 'Failed to count push subscriptions');
  }

  const subscriptionCount = count ?? 0;
  return { subscribed: subscriptionCount > 0, subscriptionCount };
}

export async function unsubscribeSupabasePush(
  supabase: DbClient,
  actor: RbacActor,
  endpoint: string,
): Promise<PushSubscriptionStatus> {
  const { error: deleteError } = await supabase
    .from('push_subscriptions')
    .delete()
    .eq('profile_id', actor.id)
    .eq('endpoint', endpoint);

  if (deleteError) {
    mapDbError(deleteError, 'Failed to remove push subscription');
  }

  const { count, error: countError } = await supabase
    .from('push_subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('profile_id', actor.id);

  if (countError) {
    mapDbError(countError, 'Failed to count push subscriptions');
  }

  const subscriptionCount = count ?? 0;
  return { subscribed: subscriptionCount > 0, subscriptionCount };
}

export async function notifySupabaseServiceTeam(
  supabase: DbClient,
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

  const [serviceRes, teamsRes, positionsRes, assignmentsRes] =
    await Promise.all([
      supabase.from('services').select('*').eq('id', serviceId).maybeSingle(),
      supabase.from('teams').select('id'),
      supabase.from('positions').select('id, team_id'),
      supabase
        .from('service_assignments')
        .select('profile_id, position_id, status')
        .eq('service_id', serviceId)
        .neq('status', 'declined'),
    ]);

  if (serviceRes.error) mapDbError(serviceRes.error, 'Failed to load service');
  if (!serviceRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }
  const service = serviceRes.data;
  if (service.status === 'draft' || service.status === 'cancelled') {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'Reminders can only be sent for published services.',
    );
  }

  if (teamsRes.error) mapDbError(teamsRes.error, 'Failed to load teams');
  if (positionsRes.error) {
    mapDbError(positionsRes.error, 'Failed to load positions');
  }
  if (assignmentsRes.error) {
    mapDbError(assignmentsRes.error, 'Failed to load service assignments');
  }

  const targetTeamIds =
    input.teamIds && input.teamIds.length > 0
      ? input.teamIds
      : actor.role === 'ministry_admin'
        ? (teamsRes.data ?? []).map((t) => t.id)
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

  const posTeamById = new Map(
    (positionsRes.data ?? []).map((p) => [p.id, p.team_id]),
  );
  const targetSet = new Set(targetTeamIds);
  const recipientIds = new Set<string>();
  for (const asn of assignmentsRes.data ?? []) {
    const teamId = posTeamById.get(asn.position_id);
    if (teamId && targetSet.has(teamId)) {
      recipientIds.add(asn.profile_id);
    }
  }

  if (!getSupabaseServiceRoleKey()) {
    throw new ApiHttpError(
      503,
      'INTERNAL_ERROR',
      'SUPABASE_SERVICE_ROLE_KEY is required to dispatch live team notifications.',
    );
  }

  const adminClient = createAdminSupabaseClient();
  const recipientIdList = Array.from(recipientIds);
  const profilesRes =
    recipientIdList.length > 0
      ? await adminClient
          .from('profiles')
          .select('id, email, full_name, email_alerts, push_alerts, status')
          .in('id', recipientIdList)
          .eq('status', 'active')
      : { data: [], error: null };

  if (profilesRes.error) {
    mapDbError(profilesRes.error, 'Failed to load notification recipients');
  }

  const recipients = (profilesRes.data ?? []).map((p) => ({
    id: p.id,
    email: p.email,
    fullName: p.full_name,
    emailAlerts: p.email_alerts,
    pushAlerts: p.push_alerts,
  }));

  const normalizedStart = normalizeClockTime(service.start_time) ?? service.start_time;
  const title = `Reminder: ${service.title}`;
  const body =
    input.message ??
    `${service.service_date} at ${normalizedStart} (${service.location}). Please check your lineup and cues.`;
  const linkUrl = `/services/${serviceId}`;

  let inAppCreated = 0;
  if (input.channels.includes('in_app') && recipients.length > 0) {
    const { data: inserted, error: insertError } = await adminClient
      .from('notifications')
      .insert(
        recipients.map((r) => ({
          profile_id: r.id,
          type: 'service_reminder' as const,
          title,
          body,
          link_url: linkUrl,
          metadata: { serviceId },
        })),
      )
      .select('id');
    if (insertError) {
      mapDbError(insertError, 'Failed to insert in-app notifications');
    }
    inAppCreated = (inserted ?? []).length;
  }

  const pushSubsRes =
    input.channels.includes('push') && recipients.length > 0
      ? await adminClient
          .from('push_subscriptions')
          .select('profile_id, endpoint, p256dh, auth')
          .in(
            'profile_id',
            recipients.map((r) => r.id),
          )
      : { data: [], error: null };
  if (pushSubsRes.error) {
    mapDbError(pushSubsRes.error, 'Failed to load push subscriptions');
  }

  const external = await dispatchExternalChannels({
    channels: input.channels,
    recipients,
    pushSubscriptions: (pushSubsRes.data ?? []).map((s) => ({
      profileId: s.profile_id,
      endpoint: s.endpoint,
      p256dh: s.p256dh,
      auth: s.auth,
    })),
    title,
    body,
    linkUrl,
    emailHtml: buildServiceReminderEmailHtml({
      serviceTitle: service.title,
      serviceDate: service.service_date,
      startTime: normalizedStart,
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

export async function getSupabaseOfflineUpcomingBundle(
  supabase: DbClient,
  actor: RbacActor,
  days: number,
): Promise<OfflineSnapshotData> {
  const canSeeDrafts = can(actor, 'service:edit');
  const canViewAllBlockouts = can(actor, 'blockout:view_all');

  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const endUtc = new Date(todayUtc.getTime() + days * 24 * 60 * 60 * 1000);
  const fromDate = todayUtc.toISOString().slice(0, 10);
  const toDate = endUtc.toISOString().slice(0, 10);

  let servicesQuery = supabase
    .from('services')
    .select('*')
    .gte('service_date', fromDate)
    .lte('service_date', toDate)
    .order('service_date', { ascending: true })
    .order('start_time', { ascending: true });

  if (!canSeeDrafts) {
    servicesQuery = servicesQuery.in('status', ['published', 'completed']);
  }

  const blockoutsQuery = canViewAllBlockouts
    ? supabase.from('blockout_dates').select('*')
    : supabase.from('blockout_dates').select('*').eq('profile_id', actor.id);

  const [
    servicesRes,
    positionsRes,
    teamsRes,
    profilesRes,
    blockoutsRes,
    songsRes,
    mediaRes,
  ] = await Promise.all([
    servicesQuery,
    supabase.from('positions').select('*'),
    supabase.from('teams').select('*'),
    supabase.from('profiles').select('id, full_name, email'),
    blockoutsQuery,
    supabase.from('songs').select('*'),
    supabase
      .from('song_media_links')
      .select('*')
      .order('sort_order', { ascending: true }),
  ]);

  if (servicesRes.error) mapDbError(servicesRes.error, 'Failed to load services');
  if (positionsRes.error) {
    mapDbError(positionsRes.error, 'Failed to load positions');
  }
  if (teamsRes.error) mapDbError(teamsRes.error, 'Failed to load teams');
  if (profilesRes.error) mapDbError(profilesRes.error, 'Failed to load profiles');
  if (blockoutsRes.error) {
    mapDbError(blockoutsRes.error, 'Failed to load blockouts');
  }
  if (songsRes.error) mapDbError(songsRes.error, 'Failed to load songs');
  if (mediaRes.error) mapDbError(mediaRes.error, 'Failed to load song media');

  const upcomingServices = servicesRes.data ?? [];
  const serviceIds = upcomingServices.map((s) => s.id);

  const [assignmentsRes, rosRes] =
    serviceIds.length > 0
      ? await Promise.all([
          supabase
            .from('service_assignments')
            .select('*')
            .in('service_id', serviceIds),
          supabase
            .from('run_of_show_items')
            .select('*')
            .in('service_id', serviceIds)
            .order('sort_order', { ascending: true }),
        ])
      : [
          { data: [] as AssignmentRow[], error: null },
          { data: [] as RosRow[], error: null },
        ];

  if (assignmentsRes.error) {
    mapDbError(assignmentsRes.error, 'Failed to load assignments');
  }
  if (rosRes.error) mapDbError(rosRes.error, 'Failed to load run-of-show items');

  const positionsById = new Map((positionsRes.data ?? []).map((p) => [p.id, p]));
  const teamsById = new Map((teamsRes.data ?? []).map((t) => [t.id, t]));
  const profilesById = new Map((profilesRes.data ?? []).map((p) => [p.id, p]));
  const songsById = new Map((songsRes.data ?? []).map((s) => [s.id, s]));

  const assignmentsByServiceId = new Map<string, AssignmentRow[]>();
  for (const asn of assignmentsRes.data ?? []) {
    const bucket = assignmentsByServiceId.get(asn.service_id);
    if (bucket) {
      bucket.push(asn);
    } else {
      assignmentsByServiceId.set(asn.service_id, [asn]);
    }
  }

  const blockoutsByProfileId = new Map<
    string,
    Array<{
      id: string;
      profileId: string;
      startDate: string;
      endDate: string;
      reason: string | null;
    }>
  >();
  for (const blk of blockoutsRes.data ?? []) {
    const mapped = {
      id: blk.id,
      profileId: blk.profile_id,
      startDate: blk.start_date,
      endDate: blk.end_date,
      reason: blk.reason,
    };
    const bucket = blockoutsByProfileId.get(blk.profile_id);
    if (bucket) {
      bucket.push(mapped);
    } else {
      blockoutsByProfileId.set(blk.profile_id, [mapped]);
    }
  }

  const rosByServiceId = new Map<string, RosRow[]>();
  for (const item of rosRes.data ?? []) {
    const bucket = rosByServiceId.get(item.service_id);
    if (bucket) {
      bucket.push(item);
    } else {
      rosByServiceId.set(item.service_id, [item]);
    }
  }

  const mediaBySongId = new Map<string, SongMediaRow[]>();
  for (const media of mediaRes.data ?? []) {
    const bucket = mediaBySongId.get(media.song_id);
    if (bucket) {
      bucket.push(media);
    } else {
      mediaBySongId.set(media.song_id, [media]);
    }
  }

  const services = upcomingServices.map((svc) => {
    const serviceRecords = assignmentsByServiceId.get(svc.id) ?? [];
    const existingServiceAssignments = serviceRecords.map((a) => {
      const p = positionsById.get(a.position_id);
      return {
        id: a.id,
        profileId: a.profile_id,
        status: a.status,
        positionLabel: p ? `${p.category}: ${p.name}` : 'Unknown Position',
      };
    });

    const assignments: ServiceAssignment[] = serviceRecords
      .map((record) => {
        const pos = positionsById.get(record.position_id);
        if (!pos) return null;
        const team = teamsById.get(pos.team_id);
        if (!team) return null;
        const member = profilesById.get(record.profile_id);
        if (!member) return null;

        const canSeePrivate =
          canViewAllBlockouts || record.profile_id === actor.id;
        const conflictReport =
          canSeePrivate && record.status !== 'declined'
            ? checkAssignmentConflicts({
                serviceDate: svc.service_date,
                profileId: record.profile_id,
                ignoreAssignmentId: record.id,
                existingServiceAssignments,
                memberBlockouts:
                  blockoutsByProfileId.get(record.profile_id) ?? [],
              })
            : { warnings: [] };

        return {
          id: record.id,
          serviceId: record.service_id,
          positionId: record.position_id,
          teamId: team.id,
          teamSlug: team.slug,
          teamName: team.name,
          category: pos.category,
          positionName: pos.name,
          profileId: record.profile_id,
          memberName: member.full_name,
          memberEmail: member.email,
          status: record.status,
          notes: record.notes,
          declineReason: canSeePrivate ? record.decline_reason : null,
          conflictOverride: record.conflict_override,
          respondedAt: record.responded_at
            ? toIsoTimestamp(record.responded_at)
            : null,
          conflicts: conflictReport.warnings,
        };
      })
      .filter((item): item is ServiceAssignment => item !== null)
      .sort(
        (a, b) =>
          a.teamName.localeCompare(b.teamName) ||
          a.positionName.localeCompare(b.positionName),
      );

    const assignmentCounts: AssignmentCounts = {
      total: assignments.length,
      confirmed: assignments.filter((a) => a.status === 'confirmed').length,
      pending: assignments.filter(
        (a) => a.status === 'pending' || a.status === 'swap_requested',
      ).length,
      declined: assignments.filter((a) => a.status === 'declined').length,
    };

    const summary: ServiceSummary = {
      id: svc.id,
      title: svc.title,
      serviceType: svc.service_type,
      serviceDate: svc.service_date,
      startTime: normalizeClockTime(svc.start_time) ?? svc.start_time,
      endTime: normalizeClockTime(svc.end_time),
      location: svc.location,
      rehearsalAt: svc.rehearsal_at ? toIsoTimestamp(svc.rehearsal_at) : null,
      rehearsalNotes: svc.rehearsal_notes,
      themeNotes: svc.theme_notes,
      status: svc.status,
      templateId: svc.template_id,
      publishedAt: svc.published_at ? toIsoTimestamp(svc.published_at) : null,
      createdAt: toIsoTimestamp(svc.created_at),
      updatedAt: toIsoTimestamp(svc.updated_at),
      assignmentCounts,
      myAssignments: assignments.filter((a) => a.profileId === actor.id),
    };

    const conflictsCount = assignments.filter(
      (a) => a.conflicts.length > 0,
    ).length;
    return { service: summary, assignments, conflictsCount };
  });

  const referencedSongIds = new Set<string>();
  const runOfShows: RunOfShowData[] = upcomingServices.map((svc) => {
    const startTime = normalizeClockTime(svc.start_time) ?? svc.start_time;
    const records = [...(rosByServiceId.get(svc.id) ?? [])].sort(
      (a, b) => a.sort_order - b.sort_order,
    );
    const timeline = computeTimelineTimestamps(
      startTime,
      records.map((r) => ({
        durationSeconds: r.duration_seconds,
        itemType: r.item_type,
      })),
    );
    const items: RunOfShowItem[] = records.map((r, idx) => {
      if (r.song_id) referencedSongIds.add(r.song_id);
      const song = r.song_id ? songsById.get(r.song_id) : undefined;
      return {
        id: r.id,
        serviceId: r.service_id,
        sortOrder: idx + 1,
        itemType: r.item_type,
        title: r.title,
        durationSeconds: r.duration_seconds,
        startTimestamp: timeline.itemStartTimes[idx] ?? startTime,
        songId: r.song_id,
        songTitle: song?.title ?? null,
        songDefaultKey: song?.default_key ?? null,
        songKeyOverride: r.song_key_override,
        effectiveKey: r.song_key_override ?? song?.default_key ?? null,
        assigneeLabel: r.assignee_label,
        cueMusic: r.cue_music,
        cueTech: r.cue_tech,
        cuePresentor: r.cue_presentor,
        cueUsher: r.cue_usher,
      };
    });

    return {
      serviceId: svc.id,
      startTime,
      estimatedEndTime: timeline.estimatedEndTime,
      totalDurationSeconds: timeline.totalDurationSeconds,
      items,
    };
  });

  const orderedSongs = [...(songsRes.data ?? [])].sort((a, b) => {
    const aRef = referencedSongIds.has(a.id) ? 0 : 1;
    const bRef = referencedSongIds.has(b.id) ? 0 : 1;
    return aRef - bRef || a.title.localeCompare(b.title);
  });

  const songs: SongDetail[] = orderedSongs.slice(0, 50).map((song) => {
    const mediaLinks: SongMediaLink[] = [
      ...(mediaBySongId.get(song.id) ?? []),
    ]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((m) => ({
        id: m.id,
        songId: m.song_id,
        provider: m.provider,
        category: m.category,
        label: m.label,
        url: m.url,
        notes: m.notes,
        sortOrder: m.sort_order,
        createdAt: toIsoTimestamp(m.created_at),
      }));

    return {
      id: song.id,
      title: song.title,
      artist: song.artist,
      defaultKey: song.default_key,
      bpm: song.bpm,
      timeSignature: song.time_signature,
      ccliNumber: song.ccli_number,
      tags: [...song.tags],
      hasPdf: Boolean(song.pdf_storage_path),
      mediaCount: mediaLinks.length,
      updatedAt: toIsoTimestamp(song.updated_at),
      chordproContent: song.chordpro_content,
      pdfStoragePath: song.pdf_storage_path,
      notes: song.notes,
      mediaLinks,
      createdAt: toIsoTimestamp(song.created_at),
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
