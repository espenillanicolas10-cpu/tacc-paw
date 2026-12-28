import { describe, expect, it } from 'vitest';
import {
  checkAssignmentConflicts,
  createBlockoutRequestSchema,
  createServiceRequestSchema,
  respondAssignmentRequestSchema,
} from '../index';

const MEMBER_ID = '20000000-0000-4000-8000-000000000005';
const OTHER_ID = '20000000-0000-4000-8000-000000000007';
const ASN_1 = '70000000-0000-4000-8000-000000000001';
const ASN_2 = '70000000-0000-4000-8000-000000000002';
const BLK_1 = '80000000-0000-4000-8000-000000000001';

describe('@paw/shared conflicts & scheduling schemas', () => {
  it('detects active double-bookings while ignoring declined and self slots', () => {
    const result = checkAssignmentConflicts({
      serviceDate: '2027-01-03',
      profileId: MEMBER_ID,
      existingServiceAssignments: [
        {
          id: ASN_1,
          profileId: MEMBER_ID,
          status: 'confirmed',
          positionLabel: 'Acoustic Guitar',
        },
        {
          id: ASN_2,
          profileId: MEMBER_ID,
          status: 'declined',
          positionLabel: 'Backup Vocalist',
        },
      ],
      memberBlockouts: [],
    });

    expect(result.hasConflicts).toBe(true);
    expect(result.doubleBookings).toHaveLength(1);
    expect(result.doubleBookings[0]?.code).toBe('CONFLICT_DOUBLE_BOOKED');

    const ignored = checkAssignmentConflicts({
      serviceDate: '2027-01-03',
      profileId: MEMBER_ID,
      ignoreAssignmentId: ASN_1,
      existingServiceAssignments: [
        {
          id: ASN_1,
          profileId: MEMBER_ID,
          status: 'confirmed',
          positionLabel: 'Acoustic Guitar',
        },
      ],
      memberBlockouts: [],
    });
    expect(ignored.hasConflicts).toBe(false);
  });

  it('detects inclusive blockout date overlaps and ignores other members', () => {
    const startBoundary = checkAssignmentConflicts({
      serviceDate: '2027-01-06',
      profileId: MEMBER_ID,
      existingServiceAssignments: [],
      memberBlockouts: [
        {
          id: BLK_1,
          profileId: MEMBER_ID,
          startDate: '2027-01-06',
          endDate: '2027-01-07',
          reason: 'Out of town',
        },
        {
          id: '80000000-0000-4000-8000-000000000002',
          profileId: OTHER_ID,
          startDate: '2027-01-06',
          endDate: '2027-01-06',
          reason: 'Other member',
        },
      ],
    });
    expect(startBoundary.blockouts).toHaveLength(1);
    expect(startBoundary.blockouts[0]?.code).toBe('CONFLICT_BLOCKOUT_DATE');

    const outside = checkAssignmentConflicts({
      serviceDate: '2027-01-08',
      profileId: MEMBER_ID,
      existingServiceAssignments: [],
      memberBlockouts: [
        {
          id: BLK_1,
          profileId: MEMBER_ID,
          startDate: '2027-01-06',
          endDate: '2027-01-07',
          reason: 'Out of town',
        },
      ],
    });
    expect(outside.hasConflicts).toBe(false);
  });

  it('validates service times, decline reasons, and blockout date ranges', () => {
    expect(
      createServiceRequestSchema.safeParse({
        title: 'Sunday Service',
        serviceDate: '2027-01-10',
        startTime: '11:00',
        endTime: '10:00',
      }).success,
    ).toBe(false);

    expect(
      respondAssignmentRequestSchema.safeParse({ status: 'declined' }).success,
    ).toBe(false);
    expect(
      respondAssignmentRequestSchema.safeParse({
        status: 'declined',
        declineReason: 'Out of town',
      }).success,
    ).toBe(true);
    expect(
      respondAssignmentRequestSchema.safeParse({ status: 'confirmed' }).success,
    ).toBe(true);

    expect(
      createBlockoutRequestSchema.safeParse({
        startDate: '2027-01-10',
        endDate: '2027-01-09',
      }).success,
    ).toBe(false);
  });
});
