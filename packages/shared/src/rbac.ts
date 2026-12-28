import type { AccountStatus, MinistryRole, TeamSlug } from './enums';

export interface RbacActor {
  id: string;
  role: MinistryRole;
  status: AccountStatus;
  ledTeamIds: string[];
  ledTeamSlugs: TeamSlug[];
}

export type RbacAction =
  | 'me:read'
  | 'me:update'
  | 'blockout:create'
  | 'blockout:delete'
  | 'blockout:view_all'
  | 'invite:manage'
  | 'member:approve'
  | 'member:manage_roles'
  | 'position:read'
  | 'position:manage'
  | 'member_position:manage'
  | 'service:read'
  | 'service:create'
  | 'service:edit'
  | 'service:publish'
  | 'service:delete'
  | 'assignment:manage'
  | 'assignment:respond'
  | 'swap:create'
  | 'swap:peer_respond'
  | 'swap:lead_review'
  | 'template:read'
  | 'template:create_edit'
  | 'template:delete'
  | 'run_of_show:read'
  | 'run_of_show:structure_edit'
  | 'run_of_show:cue_music'
  | 'run_of_show:cue_tech'
  | 'run_of_show:cue_presentor'
  | 'run_of_show:cue_usher'
  | 'song:read'
  | 'song:manage'
  | 'share_text:read'
  | 'notification:send_service'
  | 'offline:sync';

export interface RbacResource {
  ownerId?: string;
  targetProfileId?: string;
  teamId?: string;
  teamSlug?: TeamSlug;
}

const TEAM_SCOPED_LEAD_ACTIONS = new Set<RbacAction>([
  'member_position:manage',
  'service:publish',
  'assignment:manage',
  'swap:lead_review',
  'notification:send_service',
]);

const MEMBER_BASE_ACTIONS = new Set<RbacAction>([
  'me:read',
  'service:read',
  'template:read',
  'run_of_show:read',
  'song:read',
  'share_text:read',
  'offline:sync',
]);

const ANY_LEAD_ACTIONS = new Set<RbacAction>([
  'blockout:view_all',
  'position:read',
  'service:create',
  'service:edit',
  'template:create_edit',
  'run_of_show:structure_edit',
]);

function isOwner(actor: RbacActor, resource?: RbacResource): boolean {
  return resource?.ownerId === undefined || resource.ownerId === actor.id;
}

function isTarget(actor: RbacActor, resource?: RbacResource): boolean {
  return (
    resource?.targetProfileId === undefined ||
    resource.targetProfileId === actor.id
  );
}

function isAnyTeamLead(actor: RbacActor): boolean {
  return (
    actor.role === 'team_lead' &&
    (actor.ledTeamIds.length > 0 || actor.ledTeamSlugs.length > 0)
  );
}

function leadsTeam(actor: RbacActor, resource?: RbacResource): boolean {
  if (actor.role !== 'team_lead') {
    return false;
  }
  if (resource?.teamId && actor.ledTeamIds.includes(resource.teamId)) {
    return true;
  }
  if (resource?.teamSlug && actor.ledTeamSlugs.includes(resource.teamSlug)) {
    return true;
  }
  return false;
}

function leadsSlug(actor: RbacActor, slug: TeamSlug): boolean {
  return actor.role === 'team_lead' && actor.ledTeamSlugs.includes(slug);
}

export function can(
  actor: RbacActor,
  action: RbacAction,
  resource?: RbacResource,
): boolean {
  if (actor.status === 'suspended') {
    return false;
  }

  if (actor.status === 'pending_approval') {
    return action === 'me:read';
  }

  // Own-only / target-only actions apply uniformly to all active roles
  if (action === 'assignment:respond' || action === 'swap:create') {
    return isOwner(actor, resource);
  }
  if (action === 'swap:peer_respond') {
    return isTarget(actor, resource);
  }
  if (action === 'me:update' || action === 'blockout:create') {
    return isOwner(actor, resource);
  }

  if (actor.role === 'ministry_admin') {
    return true;
  }

  if (action === 'blockout:delete') {
    return isOwner(actor, resource);
  }

  if (MEMBER_BASE_ACTIONS.has(action)) {
    return true;
  }

  if (actor.role === 'member') {
    return false;
  }

  // Team Lead permissions
  if (ANY_LEAD_ACTIONS.has(action)) {
    return isAnyTeamLead(actor);
  }

  if (TEAM_SCOPED_LEAD_ACTIONS.has(action)) {
    return leadsTeam(actor, resource);
  }

  switch (action) {
    case 'run_of_show:cue_music':
    case 'song:manage':
      return leadsSlug(actor, 'music');
    case 'run_of_show:cue_tech':
    case 'run_of_show:cue_presentor':
      return leadsSlug(actor, 'production');
    case 'run_of_show:cue_usher':
      return leadsSlug(actor, 'ushering');
    default:
      return false;
  }
}

export function getPermissionDenialCode(
  actor: RbacActor,
  action: RbacAction,
  resource?: RbacResource,
):
  | 'ACCOUNT_PENDING_APPROVAL'
  | 'ACCOUNT_SUSPENDED'
  | 'FORBIDDEN_TEAM_SCOPE'
  | 'FORBIDDEN_ROLE' {
  if (actor.status === 'suspended') {
    return 'ACCOUNT_SUSPENDED';
  }
  if (actor.status === 'pending_approval') {
    return 'ACCOUNT_PENDING_APPROVAL';
  }

  if (actor.role === 'team_lead') {
    if (TEAM_SCOPED_LEAD_ACTIONS.has(action) && !leadsTeam(actor, resource)) {
      return 'FORBIDDEN_TEAM_SCOPE';
    }
    if (
      action === 'run_of_show:cue_music' ||
      action === 'song:manage' ||
      action === 'run_of_show:cue_tech' ||
      action === 'run_of_show:cue_presentor' ||
      action === 'run_of_show:cue_usher'
    ) {
      return 'FORBIDDEN_TEAM_SCOPE';
    }
  }

  return 'FORBIDDEN_ROLE';
}
