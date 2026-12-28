import type { AssignmentStatus } from './enums';
import type {
  ConflictWarning,
  ConflictsCheckData,
} from './schemas/scheduling';

export interface ExistingServiceAssignmentInput {
  id: string;
  profileId: string;
  status: AssignmentStatus;
  positionLabel: string;
}

export interface MemberBlockoutInput {
  id: string;
  profileId: string;
  startDate: string;
  endDate: string;
  reason: string | null;
}

export function checkAssignmentConflicts(input: {
  serviceDate: string;
  profileId: string;
  existingServiceAssignments: ExistingServiceAssignmentInput[];
  memberBlockouts: MemberBlockoutInput[];
  ignoreAssignmentId?: string;
}): ConflictsCheckData {
  const doubleBookings: ConflictWarning[] = [];
  for (const assignment of input.existingServiceAssignments) {
    if (assignment.profileId !== input.profileId) continue;
    if (assignment.status === 'declined') continue;
    if (input.ignoreAssignmentId && assignment.id === input.ignoreAssignmentId) {
      continue;
    }
    doubleBookings.push({
      kind: 'double_booked',
      code: 'CONFLICT_DOUBLE_BOOKED',
      message: `Already assigned as ${assignment.positionLabel} for this service.`,
      relatedId: assignment.id,
      relatedLabel: assignment.positionLabel,
    });
  }

  const blockouts: ConflictWarning[] = [];
  for (const blockout of input.memberBlockouts) {
    if (blockout.profileId !== input.profileId) continue;
    if (
      blockout.startDate <= input.serviceDate &&
      blockout.endDate >= input.serviceDate
    ) {
      const range =
        blockout.startDate === blockout.endDate
          ? blockout.startDate
          : `${blockout.startDate} to ${blockout.endDate}`;
      const label = blockout.reason ? `${blockout.reason} (${range})` : range;
      blockouts.push({
        kind: 'blockout_date',
        code: 'CONFLICT_BLOCKOUT_DATE',
        message: `Marked unavailable on ${input.serviceDate}: ${label}.`,
        relatedId: blockout.id,
        relatedLabel: label,
      });
    }
  }

  const warnings = [...doubleBookings, ...blockouts];
  return {
    hasConflicts: warnings.length > 0,
    doubleBookings,
    blockouts,
    warnings,
  };
}
