import { describe, expect, it } from 'vitest';
import {
  createInviteRequestSchema,
  createPositionRequestSchema,
  membersQuerySchema,
  updateMemberRolesRequestSchema,
  updatePositionRequestSchema,
} from '../index';

const TEAM_MUSIC = '10000000-0000-4000-8000-000000000001';

describe('@paw/shared teams, members & invite schemas', () => {
  it('validates position create and update payloads', () => {
    expect(
      createPositionRequestSchema.parse({
        teamId: TEAM_MUSIC,
        category: ' Musician ',
        name: ' Saxophone ',
      }),
    ).toEqual({
      teamId: TEAM_MUSIC,
      category: 'Musician',
      name: 'Saxophone',
    });

    expect(updatePositionRequestSchema.safeParse({}).success).toBe(false);
    expect(
      updatePositionRequestSchema.safeParse({ isActive: false }).success,
    ).toBe(true);
  });

  it('requires ledTeamIds when setting team_lead role', () => {
    expect(
      updateMemberRolesRequestSchema.safeParse({ role: 'team_lead' }).success,
    ).toBe(false);
    expect(
      updateMemberRolesRequestSchema.safeParse({
        role: 'team_lead',
        ledTeamIds: [],
      }).success,
    ).toBe(false);
    expect(
      updateMemberRolesRequestSchema.safeParse({
        role: 'team_lead',
        ledTeamIds: [TEAM_MUSIC],
      }).success,
    ).toBe(true);
    expect(
      updateMemberRolesRequestSchema.safeParse({ role: 'member' }).success,
    ).toBe(true);
  });

  it('validates invite expiry bounds and defaults', () => {
    expect(createInviteRequestSchema.parse({})).toEqual({
      assignedRole: 'member',
      expiresInDays: 7,
    });
    expect(
      createInviteRequestSchema.safeParse({ expiresInDays: 0 }).success,
    ).toBe(false);
    expect(
      createInviteRequestSchema.safeParse({ expiresInDays: 31 }).success,
    ).toBe(false);
    expect(
      createInviteRequestSchema.safeParse({ assignedRole: 'team_lead' })
        .success,
    ).toBe(false);
    expect(
      createInviteRequestSchema.safeParse({
        assignedRole: 'team_lead',
        ledTeamIds: [],
      }).success,
    ).toBe(false);
    expect(
      createInviteRequestSchema.safeParse({
        assignedRole: 'team_lead',
        ledTeamIds: [TEAM_MUSIC],
      }).success,
    ).toBe(true);
  });

  it('validates member directory query parameters', () => {
    expect(
      membersQuerySchema.parse({
        status: 'active',
        teamId: TEAM_MUSIC,
        q: 'Hannah',
      }),
    ).toEqual({
      status: 'active',
      teamId: TEAM_MUSIC,
      q: 'Hannah',
      page: 1,
      pageSize: 50,
    });

    expect(
      membersQuerySchema.safeParse({ teamId: 'not-a-uuid' }).success,
    ).toBe(false);
  });
});
