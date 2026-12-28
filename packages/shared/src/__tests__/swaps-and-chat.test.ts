import { describe, expect, it } from 'vitest';
import {
  createSwapRequestSchema,
  formatServiceLineupForChat,
  leadReviewSwapRequestSchema,
  peerRespondSwapRequestSchema,
} from '../index';

describe('@paw/shared swaps & chat formatter', () => {
  const sampleInput = {
    serviceTitle: 'Sunday 1st Service',
    serviceDate: '2027-01-03',
    startTime: '09:00',
    endTime: '10:30',
    location: 'Main Sanctuary',
    themeNotes: 'Fresh Fire',
    rehearsalAt: '2027-01-02T06:00:00.000Z',
    rehearsalNotes: 'Soundcheck 30 min early',
    assignments: [
      {
        teamSlug: 'music' as const,
        teamName: 'Music Team',
        category: 'Musician',
        positionName: 'Keys',
        memberName: 'Hannah Santos',
        status: 'confirmed' as const,
      },
      {
        teamSlug: 'music' as const,
        teamName: 'Music Team',
        category: 'Musician',
        positionName: 'Drums',
        memberName: 'Elena Bautista',
        status: 'declined' as const,
      },
      {
        teamSlug: 'production' as const,
        teamName: 'Production Team',
        category: 'Tech',
        positionName: 'FOH Sound',
        memberName: 'Marco Villanueva',
        status: 'pending' as const,
      },
    ],
  };

  it('formats lineup cleanly for messenger, viber, and whatsapp', () => {
    const messenger = formatServiceLineupForChat({
      ...sampleInput,
      format: 'messenger',
      includeRehearsal: true,
    });
    expect(messenger).toContain('TACC WORSHIP & SERVICES (PAW)');
    expect(messenger).toContain('REHEARSAL SCHEDULE');
    expect(messenger).toContain('Keys: Hannah Santos [Confirmed]');
    expect(messenger).not.toContain('Elena Bautista'); // declined excluded!
    expect(messenger).toContain('USHERING TEAM');
    expect(messenger).toContain('- (No volunteers assigned yet)');

    const whatsapp = formatServiceLineupForChat({
      ...sampleInput,
      format: 'whatsapp',
      includeRehearsal: false,
    });
    expect(whatsapp).toContain('*TACC WORSHIP & SERVICES (PAW)*');
    expect(whatsapp).not.toContain('REHEARSAL SCHEDULE');

    const viber = formatServiceLineupForChat({
      ...sampleInput,
      format: 'viber',
      includeRehearsal: true,
    });
    expect(viber).toContain('PRODUCTION TEAM');
  });

  it('validates swap request schemas', () => {
    expect(
      createSwapRequestSchema.safeParse({
        assignmentId: '70000000-0000-4000-8000-000000000002',
        targetProfileId: '20000000-0000-4000-8000-000000000007',
        reason: 'Work shift',
      }).success,
    ).toBe(true);

    expect(
      peerRespondSwapRequestSchema.safeParse({ action: 'maybe' }).success,
    ).toBe(false);
    expect(
      leadReviewSwapRequestSchema.safeParse({ action: 'approve' }).success,
    ).toBe(true);
  });
});
