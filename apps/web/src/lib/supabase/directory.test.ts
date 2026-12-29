import { describe, expect, it } from 'vitest';
import {
  computeInviteStatus,
  computeMemberPositionDiff,
  maskInviteEmail,
  promoteRoleByRank,
} from './directory';

describe('supabase directory helpers', () => {
  it('masks invite emails safely', () => {
    expect(maskInviteEmail('caleb.mendoza@tacc.church')).toBe('ca***@tacc.church');
    expect(maskInviteEmail('a@tacc.church')).toBe('a***@tacc.church');
    expect(maskInviteEmail(null)).toBeNull();
    expect(maskInviteEmail('malformed')).toBeNull();
  });

  it('computes active, used, and expired invite statuses', () => {
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const past = new Date(Date.now() - 60 * 60 * 1000).toISOString();

    expect(computeInviteStatus({ used_at: null, expires_at: future })).toBe('active');
    expect(computeInviteStatus({ used_at: past, expires_at: future })).toBe('used');
    expect(computeInviteStatus({ used_at: null, expires_at: past })).toBe('expired');
  });

  it('never demotes existing role when redeeming lower-rank invite', () => {
    expect(promoteRoleByRank('member', 'team_lead')).toBe('team_lead');
    expect(promoteRoleByRank('ministry_admin', 'member')).toBe('ministry_admin');
    expect(promoteRoleByRank('team_lead', 'member')).toBe('team_lead');
    expect(promoteRoleByRank('team_lead', 'ministry_admin')).toBe('ministry_admin');
  });

  it('diffs member positions without touching unaffected other-team rows', () => {
    const current = [
      { positionId: 'pos-usher-1', isPrimary: true },
      { positionId: 'pos-music-old', isPrimary: false },
      { positionId: 'pos-music-keep', isPrimary: false },
    ];
    const finalPositionIds = ['pos-usher-1', 'pos-music-keep', 'pos-music-new'];
    const diff = computeMemberPositionDiff(
      current,
      finalPositionIds,
      'pos-usher-1',
    );

    expect(diff.toDelete).toEqual(['pos-music-old']);
    expect(diff.toInsert).toEqual([
      { positionId: 'pos-music-new', isPrimary: false },
    ]);
    expect(diff.toUpdatePrimary).toEqual([]);
  });

  it('flags primary flag flips only on rows whose isPrimary actually changes', () => {
    const current = [
      { positionId: 'pos-a', isPrimary: true },
      { positionId: 'pos-b', isPrimary: false },
    ];
    const diff = computeMemberPositionDiff(current, ['pos-a', 'pos-b'], 'pos-b');

    expect(diff.toDelete).toEqual([]);
    expect(diff.toInsert).toEqual([]);
    expect(diff.toUpdatePrimary).toEqual([
      { positionId: 'pos-a', isPrimary: false },
      { positionId: 'pos-b', isPrimary: true },
    ]);
  });
});
