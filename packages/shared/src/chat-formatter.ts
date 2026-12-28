import type { AssignmentStatus, TeamSlug } from './enums';
import type { ChatFormat } from './schemas/swaps';

export interface ChatLineupAssignment {
  teamSlug: TeamSlug;
  teamName: string;
  category: string;
  positionName: string;
  memberName: string;
  status: AssignmentStatus;
}

export interface ChatLineupInput {
  serviceTitle: string;
  serviceDate: string;
  startTime: string;
  endTime: string | null;
  location: string;
  themeNotes: string | null;
  rehearsalAt: string | null;
  rehearsalNotes: string | null;
  assignments: ChatLineupAssignment[];
  format: ChatFormat;
  includeRehearsal: boolean;
}

const STATUS_BADGE: Record<Exclude<AssignmentStatus, 'declined'>, string> = {
  confirmed: 'Confirmed',
  pending: 'Pending',
  swap_requested: 'Swap Requested',
};

const TEAM_ORDER: Array<{ slug: TeamSlug; label: string }> = [
  { slug: 'music', label: 'MUSIC TEAM' },
  { slug: 'production', label: 'PRODUCTION TEAM' },
  { slug: 'ushering', label: 'USHERING TEAM' },
];

function emphasize(text: string, format: ChatFormat): string {
  if (format === 'whatsapp') return `*${text}*`;
  return text;
}

function formatRehearsalLabel(rehearsalAt: string): string {
  const date = new Date(rehearsalAt);
  if (Number.isNaN(date.getTime())) return rehearsalAt;
  return date.toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  }) + ' UTC';
}

export function formatServiceLineupForChat(input: ChatLineupInput): string {
  const { format } = input;
  const timeRange = input.endTime
    ? `${input.startTime} - ${input.endTime}`
    : input.startTime;

  const lines: string[] = [
    emphasize('TACC WORSHIP & SERVICES (PAW)', format),
    emphasize(input.serviceTitle.toUpperCase(), format),
    `Date: ${input.serviceDate}`,
    `Time: ${timeRange}`,
    `Location: ${input.location}`,
  ];

  if (input.themeNotes) {
    lines.push(`Theme: ${input.themeNotes}`);
  }

  if (input.includeRehearsal && input.rehearsalAt) {
    lines.push('');
    lines.push(emphasize('REHEARSAL SCHEDULE', format));
    lines.push(`Call Time: ${formatRehearsalLabel(input.rehearsalAt)}`);
    if (input.rehearsalNotes) {
      lines.push(`Note: ${input.rehearsalNotes}`);
    }
  }

  const activeAssignments = input.assignments.filter(
    (a) => a.status !== 'declined',
  );

  for (const team of TEAM_ORDER) {
    const teamRows = activeAssignments.filter((a) => a.teamSlug === team.slug);
    lines.push('');
    lines.push(emphasize(team.label, format));
    if (teamRows.length === 0) {
      lines.push('- (No volunteers assigned yet)');
      continue;
    }
    for (const row of teamRows) {
      const badge = STATUS_BADGE[row.status as Exclude<AssignmentStatus, 'declined'>];
      lines.push(
        `- ${row.positionName}: ${row.memberName} [${badge}]`,
      );
    }
  }

  lines.push('');
  lines.push(
    'Please confirm or update your availability in the TACC PAW app. Thank you for serving!',
  );

  return lines.join('\n');
}
