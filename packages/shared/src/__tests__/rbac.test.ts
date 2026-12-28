import { describe, expect, it } from 'vitest';
import {
  can,
  getPermissionDenialCode,
  type RbacActor,
} from '../rbac';

const TEAM_MUSIC = '10000000-0000-4000-8000-000000000001';
const TEAM_PROD = '10000000-0000-4000-8000-000000000002';
const TEAM_USHER = '10000000-0000-4000-8000-000000000003';

const pendingUser: RbacActor = {
  id: '20000000-0000-4000-8000-000000000006',
  role: 'member',
  status: 'pending_approval',
  ledTeamIds: [],
  ledTeamSlugs: [],
};

const suspendedUser: RbacActor = {
  id: '20000000-0000-4000-8000-000000000007',
  role: 'ministry_admin',
  status: 'suspended',
  ledTeamIds: [],
  ledTeamSlugs: [],
};

const memberUser: RbacActor = {
  id: '20000000-0000-4000-8000-000000000005',
  role: 'member',
  status: 'active',
  ledTeamIds: [],
  ledTeamSlugs: [],
};

const musicLead: RbacActor = {
  id: '20000000-0000-4000-8000-000000000002',
  role: 'team_lead',
  status: 'active',
  ledTeamIds: [TEAM_MUSIC],
  ledTeamSlugs: ['music'],
};

const productionLead: RbacActor = {
  id: '20000000-0000-4000-8000-000000000003',
  role: 'team_lead',
  status: 'active',
  ledTeamIds: [TEAM_PROD],
  ledTeamSlugs: ['production'],
};

const usheringLead: RbacActor = {
  id: '20000000-0000-4000-8000-000000000004',
  role: 'team_lead',
  status: 'active',
  ledTeamIds: [TEAM_USHER],
  ledTeamSlugs: ['ushering'],
};

const multiLead: RbacActor = {
  id: '20000000-0000-4000-8000-000000000008',
  role: 'team_lead',
  status: 'active',
  ledTeamIds: [TEAM_MUSIC, TEAM_PROD],
  ledTeamSlugs: ['music', 'production'],
};

const adminUser: RbacActor = {
  id: '20000000-0000-4000-8000-000000000001',
  role: 'ministry_admin',
  status: 'active',
  ledTeamIds: [],
  ledTeamSlugs: [],
};

describe('@paw/shared RBAC permission matrix', () => {
  it('blocks suspended users completely', () => {
    expect(can(suspendedUser, 'me:read')).toBe(false);
    expect(can(suspendedUser, 'service:delete')).toBe(false);
    expect(getPermissionDenialCode(suspendedUser, 'me:read')).toBe(
      'ACCOUNT_SUSPENDED',
    );
  });

  it('allows pending users only me:read', () => {
    expect(can(pendingUser, 'me:read')).toBe(true);
    expect(can(pendingUser, 'me:update', { ownerId: pendingUser.id })).toBe(
      false,
    );
    expect(can(pendingUser, 'service:read')).toBe(false);
    expect(can(pendingUser, 'song:read')).toBe(false);
    expect(getPermissionDenialCode(pendingUser, 'service:read')).toBe(
      'ACCOUNT_PENDING_APPROVAL',
    );
  });

  it('enforces member read/own-only scope', () => {
    expect(can(memberUser, 'me:update', { ownerId: memberUser.id })).toBe(true);
    expect(can(memberUser, 'me:update', { ownerId: adminUser.id })).toBe(false);
    expect(can(memberUser, 'blockout:create', { ownerId: memberUser.id })).toBe(
      true,
    );
    expect(
      can(memberUser, 'blockout:delete', { ownerId: memberUser.id }),
    ).toBe(true);
    expect(can(memberUser, 'blockout:delete', { ownerId: adminUser.id })).toBe(
      false,
    );
    expect(can(memberUser, 'service:read')).toBe(true);
    expect(can(memberUser, 'song:read')).toBe(true);
    expect(can(memberUser, 'offline:sync')).toBe(true);
    expect(can(memberUser, 'share_text:read')).toBe(true);
    expect(can(memberUser, 'song:manage')).toBe(false);
    expect(
      can(memberUser, 'assignment:manage', {
        teamId: TEAM_MUSIC,
        teamSlug: 'music',
      }),
    ).toBe(false);
    expect(getPermissionDenialCode(memberUser, 'member:approve')).toBe(
      'FORBIDDEN_ROLE',
    );
  });

  it('scopes Music, Production, and Ushering Leads to their respective teams', () => {
    // Music Lead
    expect(can(musicLead, 'song:manage')).toBe(true);
    expect(can(musicLead, 'run_of_show:cue_music')).toBe(true);
    expect(can(musicLead, 'run_of_show:cue_tech')).toBe(false);
    expect(can(musicLead, 'run_of_show:cue_usher')).toBe(false);
    expect(can(musicLead, 'assignment:manage', { teamId: TEAM_MUSIC })).toBe(
      true,
    );
    expect(can(musicLead, 'assignment:manage', { teamId: TEAM_PROD })).toBe(
      false,
    );
    expect(
      getPermissionDenialCode(musicLead, 'assignment:manage', {
        teamId: TEAM_PROD,
      }),
    ).toBe('FORBIDDEN_TEAM_SCOPE');
    expect(getPermissionDenialCode(musicLead, 'run_of_show:cue_tech')).toBe(
      'FORBIDDEN_TEAM_SCOPE',
    );
    expect(can(musicLead, 'member:approve')).toBe(false);
    expect(getPermissionDenialCode(musicLead, 'member:approve')).toBe(
      'FORBIDDEN_ROLE',
    );

    // Production Lead
    expect(can(productionLead, 'run_of_show:cue_tech')).toBe(true);
    expect(can(productionLead, 'run_of_show:cue_presentor')).toBe(true);
    expect(can(productionLead, 'run_of_show:cue_music')).toBe(false);
    expect(can(productionLead, 'song:manage')).toBe(false);
    expect(
      can(productionLead, 'swap:lead_review', { teamId: TEAM_PROD }),
    ).toBe(true);
    expect(
      can(productionLead, 'swap:lead_review', { teamId: TEAM_USHER }),
    ).toBe(false);

    // Ushering Lead
    expect(can(usheringLead, 'run_of_show:cue_usher')).toBe(true);
    expect(can(usheringLead, 'run_of_show:cue_presentor')).toBe(false);
    expect(
      can(usheringLead, 'notification:send_service', { teamSlug: 'ushering' }),
    ).toBe(true);
    expect(
      can(usheringLead, 'notification:send_service', { teamSlug: 'music' }),
    ).toBe(false);
  });

  it('grants multi-team leads the union of led teams', () => {
    expect(can(multiLead, 'song:manage')).toBe(true);
    expect(can(multiLead, 'run_of_show:cue_music')).toBe(true);
    expect(can(multiLead, 'run_of_show:cue_tech')).toBe(true);
    expect(can(multiLead, 'run_of_show:cue_presentor')).toBe(true);
    expect(can(multiLead, 'run_of_show:cue_usher')).toBe(false);
    expect(can(multiLead, 'service:delete')).toBe(false);
  });

  it('grants ministry_admin full management rights while keeping own-only respond/swap guards', () => {
    expect(can(adminUser, 'invite:manage')).toBe(true);
    expect(can(adminUser, 'member:approve')).toBe(true);
    expect(can(adminUser, 'position:manage')).toBe(true);
    expect(can(adminUser, 'service:delete')).toBe(true);
    expect(can(adminUser, 'template:delete')).toBe(true);
    expect(can(adminUser, 'song:manage')).toBe(true);
    expect(can(adminUser, 'run_of_show:cue_usher')).toBe(true);
    expect(
      can(adminUser, 'assignment:respond', { ownerId: adminUser.id }),
    ).toBe(true);
    expect(
      can(adminUser, 'assignment:respond', { ownerId: memberUser.id }),
    ).toBe(false);
    expect(
      can(adminUser, 'swap:peer_respond', { targetProfileId: adminUser.id }),
    ).toBe(true);
    expect(
      can(adminUser, 'swap:peer_respond', { targetProfileId: memberUser.id }),
    ).toBe(false);
  });

  it('fails closed when ownerId or targetProfileId is omitted on own/target actions', () => {
    expect(can(memberUser, 'assignment:respond')).toBe(false);
    expect(can(adminUser, 'assignment:respond')).toBe(false);
    expect(can(memberUser, 'blockout:delete')).toBe(false);
    expect(can(memberUser, 'swap:peer_respond')).toBe(false);
    expect(can(memberUser, 'swap:create')).toBe(false);
    expect(can(memberUser, 'me:update')).toBe(false);
  });
});
