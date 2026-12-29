import crypto from 'node:crypto';
import {
  can,
  type AssignmentStatus,
  type CreateInviteRequest,
  type CreatePositionRequest,
  type DemoPersona,
  type Invite,
  type InvitePreview,
  type InviteStatus,
  type MeData,
  type MediaCategory,
  type MediaProvider,
  type MemberDirectoryItem,
  type MemberPositionSummary,
  type MembersQuery,
  type MinistryRole,
  type NotificationType,
  type Position,
  type Profile,
  type RbacActor,
  type RunItemType,
  type ServiceStatus,
  type SwapStatus,
  type TeamSlug,
  type TeamWithPositions,
  type UpdateMemberPositionsRequest,
  type UpdatePositionRequest,
  type UpdatePreferencesRequest,
} from '@paw/shared';
import { ApiHttpError } from '@/lib/api/errors';
import { resetRateLimits } from '@/lib/api/rate-limit';

export interface DemoTeamRecord {
  id: string;
  slug: TeamSlug;
  name: string;
  description: string;
  sortOrder: number;
}

interface DemoMemberRecord {
  profile: Profile;
  ledTeamIds: string[];
  positions: { positionId: string; isPrimary: boolean }[];
}

interface DemoInviteRecord {
  id: string;
  token: string;
  email: string | null;
  assignedRole: MinistryRole;
  ledTeamIds: string[];
  notes: string | null;
  createdBy: string;
  expiresAt: string;
  usedBy: string | null;
  usedAt: string | null;
  createdAt: string;
}

export interface DemoServiceRecord {
  id: string;
  title: string;
  serviceType: string;
  serviceDate: string;
  startTime: string;
  endTime: string | null;
  location: string;
  rehearsalAt: string | null;
  rehearsalNotes: string | null;
  themeNotes: string | null;
  status: ServiceStatus;
  templateId: string | null;
  publishedAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DemoAssignmentRecord {
  id: string;
  serviceId: string;
  positionId: string;
  profileId: string;
  status: AssignmentStatus;
  notes: string | null;
  declineReason: string | null;
  conflictOverride: boolean;
  assignedBy: string | null;
  respondedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DemoBlockoutRecord {
  id: string;
  profileId: string;
  startDate: string;
  endDate: string;
  reason: string | null;
  createdAt: string;
}

export interface DemoSwapRecord {
  id: string;
  assignmentId: string;
  requesterId: string;
  targetProfileId: string;
  previousAssignmentStatus: AssignmentStatus;
  status: SwapStatus;
  reason: string | null;
  peerNote: string | null;
  peerRespondedAt: string | null;
  leadReviewerId: string | null;
  leadNote: string | null;
  leadReviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DemoSongRecord {
  id: string;
  title: string;
  artist: string | null;
  defaultKey: string;
  bpm: number | null;
  timeSignature: string;
  ccliNumber: string | null;
  tags: string[];
  chordproContent: string;
  pdfStoragePath: string | null;
  notes: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DemoSongMediaRecord {
  id: string;
  songId: string;
  provider: MediaProvider;
  category: MediaCategory;
  label: string;
  url: string;
  notes: string | null;
  sortOrder: number;
  createdAt: string;
}

export interface DemoTemplateItemRecord {
  id: string;
  templateId: string;
  sortOrder: number;
  itemType: RunItemType;
  title: string;
  durationSeconds: number;
  assigneeLabel: string | null;
  cueMusic: string | null;
  cueTech: string | null;
  cuePresentor: string | null;
  cueUsher: string | null;
}

export interface DemoTemplateRecord {
  id: string;
  name: string;
  description: string | null;
  defaultStart: string | null;
  items: DemoTemplateItemRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface DemoRunOfShowItemRecord {
  id: string;
  serviceId: string;
  sortOrder: number;
  itemType: RunItemType;
  title: string;
  durationSeconds: number;
  songId: string | null;
  songKeyOverride: string | null;
  assigneeLabel: string | null;
  cueMusic: string | null;
  cueTech: string | null;
  cuePresentor: string | null;
  cueUsher: string | null;
}

export interface DemoNotificationRecord {
  id: string;
  profileId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkUrl: string | null;
  metadata: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export interface DemoPushSubscriptionRecord {
  id: string;
  profileId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string | null;
  createdAt: string;
}

export interface DemoStoreState {
  teams: DemoTeamRecord[];
  positions: Position[];
  members: DemoMemberRecord[];
  personaToMemberId: Record<DemoPersona, string>;
  invites: DemoInviteRecord[];
  services: DemoServiceRecord[];
  assignments: DemoAssignmentRecord[];
  blockouts: DemoBlockoutRecord[];
  swaps: DemoSwapRecord[];
  songs: DemoSongRecord[];
  songMediaLinks: DemoSongMediaRecord[];
  templates: DemoTemplateRecord[];
  runOfShowItems: DemoRunOfShowItemRecord[];
  notifications: DemoNotificationRecord[];
  pushSubscriptions: DemoPushSubscriptionRecord[];
}

const TEAM_IDS = {
  music: '10000000-0000-4000-8000-000000000001',
  production: '10000000-0000-4000-8000-000000000002',
  ushering: '10000000-0000-4000-8000-000000000003',
} as const;

const SEED_TIMESTAMP = '2026-12-01T08:00:00.000Z';

const ROLE_RANK: Record<MinistryRole, number> = {
  member: 1,
  team_lead: 2,
  ministry_admin: 3,
};

function createInitialTeams(): DemoTeamRecord[] {
  return [
    {
      id: TEAM_IDS.music,
      slug: 'music',
      name: 'Music Team',
      description:
        'Musicians, singers, and dance ministry leading congregational worship.',
      sortOrder: 1,
    },
    {
      id: TEAM_IDS.production,
      slug: 'production',
      name: 'Production Team',
      description:
        'Audio, lighting, camera/livestream tech, and slides/lyrics presentors.',
      sortOrder: 2,
    },
    {
      id: TEAM_IDS.ushering,
      slug: 'ushering',
      name: 'Ushering Team',
      description:
        'Hospitality, sanctuary seating, entrance greeting, and offering support.',
      sortOrder: 3,
    },
  ];
}

function createInitialPositions(): Position[] {
  return [
    { id: '11000000-0000-4000-8000-000000000001', teamId: TEAM_IDS.music, category: 'Musician', name: 'Keys', sortOrder: 1, isActive: true },
    { id: '11000000-0000-4000-8000-000000000002', teamId: TEAM_IDS.music, category: 'Musician', name: 'Drums', sortOrder: 2, isActive: true },
    { id: '11000000-0000-4000-8000-000000000003', teamId: TEAM_IDS.music, category: 'Musician', name: 'Acoustic Guitar', sortOrder: 3, isActive: true },
    { id: '11000000-0000-4000-8000-000000000004', teamId: TEAM_IDS.music, category: 'Musician', name: 'Electric Guitar', sortOrder: 4, isActive: true },
    { id: '11000000-0000-4000-8000-000000000005', teamId: TEAM_IDS.music, category: 'Musician', name: 'Bass', sortOrder: 5, isActive: true },
    { id: '11000000-0000-4000-8000-000000000006', teamId: TEAM_IDS.music, category: 'Singer', name: 'Worship Leader', sortOrder: 6, isActive: true },
    { id: '11000000-0000-4000-8000-000000000007', teamId: TEAM_IDS.music, category: 'Singer', name: 'Backup Vocalist', sortOrder: 7, isActive: true },
    { id: '11000000-0000-4000-8000-000000000008', teamId: TEAM_IDS.music, category: 'Dancer', name: 'Choreo Lead', sortOrder: 8, isActive: true },
    { id: '11000000-0000-4000-8000-000000000009', teamId: TEAM_IDS.music, category: 'Dancer', name: 'Dancer', sortOrder: 9, isActive: true },
    { id: '12000000-0000-4000-8000-000000000001', teamId: TEAM_IDS.production, category: 'Tech', name: 'FOH Sound', sortOrder: 1, isActive: true },
    { id: '12000000-0000-4000-8000-000000000002', teamId: TEAM_IDS.production, category: 'Tech', name: 'Lights', sortOrder: 2, isActive: true },
    { id: '12000000-0000-4000-8000-000000000003', teamId: TEAM_IDS.production, category: 'Tech', name: 'Camera & Livestream', sortOrder: 3, isActive: true },
    { id: '12000000-0000-4000-8000-000000000004', teamId: TEAM_IDS.production, category: 'Presentors', name: 'Slides & Lyrics Operator', sortOrder: 4, isActive: true },
    { id: '13000000-0000-4000-8000-000000000001', teamId: TEAM_IDS.ushering, category: 'Ushering', name: 'Head Usher', sortOrder: 1, isActive: true },
    { id: '13000000-0000-4000-8000-000000000002', teamId: TEAM_IDS.ushering, category: 'Ushering', name: 'Entrance & Greeter', sortOrder: 2, isActive: true },
    { id: '13000000-0000-4000-8000-000000000003', teamId: TEAM_IDS.ushering, category: 'Ushering', name: 'Sanctuary & Seating', sortOrder: 3, isActive: true },
    { id: '13000000-0000-4000-8000-000000000004', teamId: TEAM_IDS.ushering, category: 'Ushering', name: 'Offering & Communion', sortOrder: 4, isActive: true },
  ];
}

function createInitialMembers(): DemoMemberRecord[] {
  return [
    {
      profile: {
        id: '20000000-0000-4000-8000-000000000001',
        email: 'admin@tacc.local',
        fullName: 'Pastor Daniel Reyes',
        phone: '+63 917 555 0101',
        avatarUrl: null,
        role: 'ministry_admin',
        status: 'active',
        preferredTheme: 'dark',
        emailAlerts: true,
        pushAlerts: true,
        createdAt: SEED_TIMESTAMP,
        updatedAt: SEED_TIMESTAMP,
      },
      ledTeamIds: [],
      positions: [{ positionId: '11000000-0000-4000-8000-000000000006', isPrimary: true }],
    },
    {
      profile: {
        id: '20000000-0000-4000-8000-000000000002',
        email: 'music.lead@tacc.local',
        fullName: 'Hannah Santos',
        phone: '+63 917 555 0102',
        avatarUrl: null,
        role: 'team_lead',
        status: 'active',
        preferredTheme: 'dark',
        emailAlerts: true,
        pushAlerts: true,
        createdAt: SEED_TIMESTAMP,
        updatedAt: SEED_TIMESTAMP,
      },
      ledTeamIds: [TEAM_IDS.music],
      positions: [
        { positionId: '11000000-0000-4000-8000-000000000001', isPrimary: true },
        { positionId: '11000000-0000-4000-8000-000000000006', isPrimary: false },
      ],
    },
    {
      profile: {
        id: '20000000-0000-4000-8000-000000000003',
        email: 'prod.lead@tacc.local',
        fullName: 'Marco Villanueva',
        phone: '+63 917 555 0103',
        avatarUrl: null,
        role: 'team_lead',
        status: 'active',
        preferredTheme: 'dark',
        emailAlerts: true,
        pushAlerts: true,
        createdAt: SEED_TIMESTAMP,
        updatedAt: SEED_TIMESTAMP,
      },
      ledTeamIds: [TEAM_IDS.production],
      positions: [
        { positionId: '12000000-0000-4000-8000-000000000001', isPrimary: true },
        { positionId: '12000000-0000-4000-8000-000000000004', isPrimary: false },
      ],
    },
    {
      profile: {
        id: '20000000-0000-4000-8000-000000000004',
        email: 'usher.lead@tacc.local',
        fullName: 'Grace Navarro',
        phone: '+63 917 555 0104',
        avatarUrl: null,
        role: 'team_lead',
        status: 'active',
        preferredTheme: 'dark',
        emailAlerts: true,
        pushAlerts: true,
        createdAt: SEED_TIMESTAMP,
        updatedAt: SEED_TIMESTAMP,
      },
      ledTeamIds: [TEAM_IDS.ushering],
      positions: [{ positionId: '13000000-0000-4000-8000-000000000001', isPrimary: true }],
    },
    {
      profile: {
        id: '20000000-0000-4000-8000-000000000005',
        email: 'caleb.mendoza@tacc.local',
        fullName: 'Caleb Mendoza',
        phone: '+63 917 555 0105',
        avatarUrl: null,
        role: 'member',
        status: 'active',
        preferredTheme: 'dark',
        emailAlerts: true,
        pushAlerts: true,
        createdAt: SEED_TIMESTAMP,
        updatedAt: SEED_TIMESTAMP,
      },
      ledTeamIds: [],
      positions: [
        { positionId: '11000000-0000-4000-8000-000000000003', isPrimary: true },
        { positionId: '13000000-0000-4000-8000-000000000002', isPrimary: false },
      ],
    },
    {
      profile: {
        id: '20000000-0000-4000-8000-000000000006',
        email: 'new.volunteer@tacc.local',
        fullName: 'Mia Dela Cruz',
        phone: null,
        avatarUrl: null,
        role: 'member',
        status: 'pending_approval',
        preferredTheme: 'dark',
        emailAlerts: true,
        pushAlerts: true,
        createdAt: SEED_TIMESTAMP,
        updatedAt: SEED_TIMESTAMP,
      },
      ledTeamIds: [],
      positions: [],
    },
    {
      profile: {
        id: '20000000-0000-4000-8000-000000000007',
        email: 'elena.bautista@tacc.local',
        fullName: 'Elena Bautista',
        phone: '+63 917 555 0107',
        avatarUrl: null,
        role: 'member',
        status: 'active',
        preferredTheme: 'dark',
        emailAlerts: true,
        pushAlerts: true,
        createdAt: SEED_TIMESTAMP,
        updatedAt: SEED_TIMESTAMP,
      },
      ledTeamIds: [],
      positions: [
        { positionId: '11000000-0000-4000-8000-000000000002', isPrimary: true },
        { positionId: '11000000-0000-4000-8000-000000000007', isPrimary: false },
      ],
    },
    {
      profile: {
        id: '20000000-0000-4000-8000-000000000008',
        email: 'sam.rivera@tacc.local',
        fullName: 'Sam Rivera',
        phone: '+63 917 555 0108',
        avatarUrl: null,
        role: 'member',
        status: 'active',
        preferredTheme: 'dark',
        emailAlerts: true,
        pushAlerts: true,
        createdAt: SEED_TIMESTAMP,
        updatedAt: SEED_TIMESTAMP,
      },
      ledTeamIds: [],
      positions: [
        { positionId: '11000000-0000-4000-8000-000000000008', isPrimary: true },
        { positionId: '11000000-0000-4000-8000-000000000009', isPrimary: false },
      ],
    },
    {
      profile: {
        id: '20000000-0000-4000-8000-000000000009',
        email: 'toby.aquino@tacc.local',
        fullName: 'Toby Aquino',
        phone: '+63 917 555 0109',
        avatarUrl: null,
        role: 'member',
        status: 'active',
        preferredTheme: 'dark',
        emailAlerts: true,
        pushAlerts: true,
        createdAt: SEED_TIMESTAMP,
        updatedAt: SEED_TIMESTAMP,
      },
      ledTeamIds: [],
      positions: [
        { positionId: '12000000-0000-4000-8000-000000000002', isPrimary: true },
        { positionId: '12000000-0000-4000-8000-000000000003', isPrimary: false },
      ],
    },
    {
      profile: {
        id: '20000000-0000-4000-8000-000000000010',
        email: 'lukas.tan@tacc.local',
        fullName: 'Lukas Tan',
        phone: '+63 917 555 0110',
        avatarUrl: null,
        role: 'member',
        status: 'pending_approval',
        preferredTheme: 'dark',
        emailAlerts: true,
        pushAlerts: true,
        createdAt: SEED_TIMESTAMP,
        updatedAt: SEED_TIMESTAMP,
      },
      ledTeamIds: [],
      positions: [],
    },
  ];
}

function createInitialInvites(): DemoInviteRecord[] {
  const twoWeeksAhead = new Date(
    Date.now() + 14 * 24 * 60 * 60 * 1000,
  ).toISOString();
  const oneWeekAhead = new Date(
    Date.now() + 7 * 24 * 60 * 60 * 1000,
  ).toISOString();
  return [
    {
      id: '50000000-0000-4000-8000-000000000001',
      token: 'paw_demo_welcome_2026',
      email: null,
      assignedRole: 'member',
      ledTeamIds: [],
      notes: 'Sunday volunteer onboarding link',
      createdBy: '20000000-0000-4000-8000-000000000001',
      expiresAt: twoWeeksAhead,
      usedBy: null,
      usedAt: null,
      createdAt: SEED_TIMESTAMP,
    },
    {
      id: '50000000-0000-4000-8000-000000000002',
      token: 'paw_demo_used_2025',
      email: 'caleb.mendoza@tacc.local',
      assignedRole: 'member',
      ledTeamIds: [],
      notes: 'Previously redeemed invite',
      createdBy: '20000000-0000-4000-8000-000000000001',
      expiresAt: oneWeekAhead,
      usedBy: '20000000-0000-4000-8000-000000000005',
      usedAt: SEED_TIMESTAMP,
      createdAt: SEED_TIMESTAMP,
    },
  ];
}

function createInitialServices(): DemoServiceRecord[] {
  return [
    {
      id: '60000000-0000-4000-8000-000000000001',
      title: 'Sunday 1st Service',
      serviceType: 'Sunday Service',
      serviceDate: '2027-01-03',
      startTime: '09:00',
      endTime: '10:30',
      location: 'Main Sanctuary',
      rehearsalAt: '2027-01-02T06:00:00.000Z',
      rehearsalNotes: 'Soundcheck starts 30 mins before band rehearsal.',
      themeNotes: 'Ignite the Year — Fresh Fire',
      status: 'published',
      templateId: '30000000-0000-4000-8000-000000000001',
      publishedAt: SEED_TIMESTAMP,
      createdBy: '20000000-0000-4000-8000-000000000001',
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    },
    {
      id: '60000000-0000-4000-8000-000000000002',
      title: 'Sunday 2nd Service',
      serviceType: 'Sunday Service',
      serviceDate: '2027-01-03',
      startTime: '11:00',
      endTime: '12:30',
      location: 'Main Sanctuary',
      rehearsalAt: '2027-01-02T06:00:00.000Z',
      rehearsalNotes: 'Same worship setlist as 1st service.',
      themeNotes: 'Ignite the Year — Fresh Fire',
      status: 'published',
      templateId: '30000000-0000-4000-8000-000000000001',
      publishedAt: SEED_TIMESTAMP,
      createdBy: '20000000-0000-4000-8000-000000000001',
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    },
    {
      id: '60000000-0000-4000-8000-000000000003',
      title: 'Midweek Prayer & Worship',
      serviceType: 'Midweek',
      serviceDate: '2027-01-06',
      startTime: '19:00',
      endTime: '20:30',
      location: 'Fellowship Hall',
      rehearsalAt: '2027-01-06T09:30:00.000Z',
      rehearsalNotes: 'Acoustic set + communion prep.',
      themeNotes: 'Seek First',
      status: 'draft',
      templateId: '30000000-0000-4000-8000-000000000002',
      publishedAt: null,
      createdBy: '20000000-0000-4000-8000-000000000002',
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    },
  ];
}

function createInitialAssignments(): DemoAssignmentRecord[] {
  return [
    {
      id: '70000000-0000-4000-8000-000000000001',
      serviceId: '60000000-0000-4000-8000-000000000001',
      positionId: '11000000-0000-4000-8000-000000000001', // Keys
      profileId: '20000000-0000-4000-8000-000000000002', // Hannah
      status: 'confirmed',
      notes: 'MD on Sunday morning',
      declineReason: null,
      conflictOverride: false,
      assignedBy: '20000000-0000-4000-8000-000000000001',
      respondedAt: SEED_TIMESTAMP,
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    },
    {
      id: '70000000-0000-4000-8000-000000000002',
      serviceId: '60000000-0000-4000-8000-000000000001',
      positionId: '11000000-0000-4000-8000-000000000003', // Acoustic Guitar
      profileId: '20000000-0000-4000-8000-000000000005', // Caleb (pending!)
      status: 'pending',
      notes: 'Capo 2 on opener',
      declineReason: null,
      conflictOverride: false,
      assignedBy: '20000000-0000-4000-8000-000000000002',
      respondedAt: null,
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    },
    {
      id: '70000000-0000-4000-8000-000000000003',
      serviceId: '60000000-0000-4000-8000-000000000001',
      positionId: '11000000-0000-4000-8000-000000000002', // Drums
      profileId: '20000000-0000-4000-8000-000000000007', // Elena
      status: 'confirmed',
      notes: null,
      declineReason: null,
      conflictOverride: false,
      assignedBy: '20000000-0000-4000-8000-000000000002',
      respondedAt: SEED_TIMESTAMP,
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    },
    {
      id: '70000000-0000-4000-8000-000000000004',
      serviceId: '60000000-0000-4000-8000-000000000001',
      positionId: '12000000-0000-4000-8000-000000000001', // FOH Sound
      profileId: '20000000-0000-4000-8000-000000000003', // Marco
      status: 'confirmed',
      notes: null,
      declineReason: null,
      conflictOverride: false,
      assignedBy: '20000000-0000-4000-8000-000000000001',
      respondedAt: SEED_TIMESTAMP,
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    },
    {
      id: '70000000-0000-4000-8000-000000000005',
      serviceId: '60000000-0000-4000-8000-000000000001',
      positionId: '13000000-0000-4000-8000-000000000001', // Head Usher
      profileId: '20000000-0000-4000-8000-000000000004', // Grace
      status: 'confirmed',
      notes: 'Arrive 8:15 AM',
      declineReason: null,
      conflictOverride: false,
      assignedBy: '20000000-0000-4000-8000-000000000001',
      respondedAt: SEED_TIMESTAMP,
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    },
    {
      id: '70000000-0000-4000-8000-000000000006',
      serviceId: '60000000-0000-4000-8000-000000000002',
      positionId: '12000000-0000-4000-8000-000000000002', // Lights
      profileId: '20000000-0000-4000-8000-000000000009', // Toby
      status: 'swap_requested',
      notes: 'Warm amber wash on opener',
      declineReason: null,
      conflictOverride: false,
      assignedBy: '20000000-0000-4000-8000-000000000003',
      respondedAt: SEED_TIMESTAMP,
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    },
  ];
}

function createInitialBlockouts(): DemoBlockoutRecord[] {
  return [
    {
      id: '80000000-0000-4000-8000-000000000001',
      profileId: '20000000-0000-4000-8000-000000000007', // Elena
      startDate: '2027-01-06',
      endDate: '2027-01-07',
      reason: 'Family trip out of town',
      createdAt: SEED_TIMESTAMP,
    },
    {
      id: '80000000-0000-4000-8000-000000000002',
      profileId: '20000000-0000-4000-8000-000000000005', // Caleb
      startDate: '2027-01-10',
      endDate: '2027-01-10',
      reason: 'Work shift',
      createdAt: SEED_TIMESTAMP,
    },
  ];
}

function createInitialSwaps(): DemoSwapRecord[] {
  return [
    {
      id: '90000000-0000-4000-8000-000000000001',
      assignmentId: '70000000-0000-4000-8000-000000000006', // Toby Lights 2nd Service
      requesterId: '20000000-0000-4000-8000-000000000009', // Toby
      targetProfileId: '20000000-0000-4000-8000-000000000003', // Marco (production_lead)
      previousAssignmentStatus: 'confirmed',
      status: 'pending_peer',
      reason: 'Family lunch after 1st service',
      peerNote: null,
      peerRespondedAt: null,
      leadReviewerId: null,
      leadNote: null,
      leadReviewedAt: null,
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    },
  ];
}

function createInitialSongs(): DemoSongRecord[] {
  return [
    {
      id: '40000000-0000-4000-8000-000000000001',
      title: 'Flame of Your Grace',
      artist: 'TACC Worship (Sample)',
      defaultKey: 'G',
      bpm: 126,
      timeSignature: '4/4',
      ccliNumber: null,
      tags: ['praise', 'upbeat', 'opener'],
      chordproContent: `{title: Flame of Your Grace}
{key: G}
{bpm: 126}

[Verse 1]
[G]We gather here with [D/F#]open hearts
[Em7]Ready for Your [C]light to shine
[G]Your presence fills this [D/F#]sanctuary
[Em7]Renewing every [C]heart and mind

[Chorus]
[G]Light the fire [D]deep within us
[Em7]Lead us forward [C]by Your grace
[G]Every voice will [D]rise together
[Em7]Singing praise a[C]cross this place`,
      pdfStoragePath: 'chord-pdfs/40000000-0000-4000-8000-000000000001/flame-lead-sheet.pdf',
      notes: 'Sample starter song for ChordPro transposition and Presentor lyrics copy.',
      createdBy: '20000000-0000-4000-8000-000000000002',
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    },
    {
      id: '40000000-0000-4000-8000-000000000002',
      title: 'Steady Anchor',
      artist: 'TACC Worship (Sample)',
      defaultKey: 'D',
      bpm: 72,
      timeSignature: '4/4',
      ccliNumber: null,
      tags: ['worship', 'reflection', 'communion'],
      chordproContent: `{title: Steady Anchor}
{key: D}
{bpm: 72}

[Verse 1]
[D]Through every storm You [A/C#]hold me fast
[Bm7]My peace is anchored [G]in Your love
[D]When shadows rise I [A/C#]lift my eyes
[Bm7]To find my strength in [G]You alone

[Chorus]
[G]You are [D]faithful, [A]You are [Bm7]good
[G]My steady [D]anchor [A]evermore`,
      pdfStoragePath: null,
      notes: 'Ideal for communion and ministry response moments.',
      createdBy: '20000000-0000-4000-8000-000000000002',
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    },
    {
      id: '40000000-0000-4000-8000-000000000003',
      title: 'Rise and Praise',
      artist: 'TACC Worship (Sample)',
      defaultKey: 'A',
      bpm: 132,
      timeSignature: '4/4',
      ccliNumber: null,
      tags: ['praise', 'dance', 'youth'],
      chordproContent: `{title: Rise and Praise}
{key: A}
{bpm: 132}

[Verse 1]
[A]Lift your voice a[E/G#]cross this room
[F#m7]Joy has come and [D]fear is gone
[A]Every step we [E/G#]move in faith
[F#m7]Dancing in the [D]rising dawn

[Chorus]
[A]Rise and praise the [E]Living King
[F#m7]Every heart and [D]soul will sing`,
      pdfStoragePath: null,
      notes: 'Includes sample dance choreography reference link.',
      createdBy: '20000000-0000-4000-8000-000000000002',
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    },
  ];
}

function createInitialSongMedia(): DemoSongMediaRecord[] {
  return [
    {
      id: '41000000-0000-4000-8000-000000000001',
      songId: '40000000-0000-4000-8000-000000000001',
      provider: 'youtube',
      category: 'rehearsal_audio',
      label: 'Rehearsal Guide Video (Sample)',
      url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
      notes: 'Replace with Sunday rehearsal recording',
      sortOrder: 1,
      createdAt: SEED_TIMESTAMP,
    },
    {
      id: '41000000-0000-4000-8000-000000000002',
      songId: '40000000-0000-4000-8000-000000000002',
      provider: 'spotify',
      category: 'reference_track',
      label: 'Reference Track (Sample)',
      url: 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT',
      notes: 'Replace with preferred worship recording',
      sortOrder: 1,
      createdAt: SEED_TIMESTAMP,
    },
    {
      id: '41000000-0000-4000-8000-000000000003',
      songId: '40000000-0000-4000-8000-000000000003',
      provider: 'google_drive',
      category: 'dance_choreo',
      label: 'Dance Choreography Breakdown (Sample)',
      url: 'https://drive.google.com/drive/folders/sample-choreo',
      notes: 'Choreo Lead breakdown for Youth Night',
      sortOrder: 1,
      createdAt: SEED_TIMESTAMP,
    },
  ];
}

function createInitialTemplates(): DemoTemplateRecord[] {
  return [
    {
      id: '30000000-0000-4000-8000-000000000001',
      name: 'Standard Sunday Service',
      description:
        'Default Sunday worship flow with praise, sermon, offering, and closing song.',
      defaultStart: '09:00',
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
      items: [
        {
          id: '31000000-0000-4000-8000-000000000001',
          templateId: '30000000-0000-4000-8000-000000000001',
          sortOrder: 1,
          itemType: 'segment',
          title: 'Pre-Service Countdown & Welcome',
          durationSeconds: 300,
          assigneeLabel: 'Host',
          cueMusic: 'Soft pad in G',
          cueTech: 'House 60%, BGM fade',
          cuePresentor: '5-min countdown video',
          cueUsher: 'Doors open, greet at lobby',
        },
        {
          id: '31000000-0000-4000-8000-000000000002',
          templateId: '30000000-0000-4000-8000-000000000001',
          sortOrder: 2,
          itemType: 'song',
          title: 'Opening Praise Song',
          durationSeconds: 300,
          assigneeLabel: 'Worship Leader',
          cueMusic: 'Full band upbeat',
          cueTech: 'Stage bright warm amber',
          cuePresentor: 'Praise lyrics deck',
          cueUsher: 'Guide latecomers to rear rows',
        },
        {
          id: '31000000-0000-4000-8000-000000000003',
          templateId: '30000000-0000-4000-8000-000000000001',
          sortOrder: 3,
          itemType: 'song',
          title: 'Worship Set Song 2',
          durationSeconds: 360,
          assigneeLabel: 'Worship Leader',
          cueMusic: 'Dynamic build into bridge',
          cueTech: 'Dim house to 20%',
          cuePresentor: 'Keep lower-thirds clear',
          cueUsher: 'Hold doors during prayer',
        },
        {
          id: '31000000-0000-4000-8000-000000000004',
          templateId: '30000000-0000-4000-8000-000000000001',
          sortOrder: 4,
          itemType: 'segment',
          title: 'Announcements & Offering',
          durationSeconds: 420,
          assigneeLabel: 'Host',
          cueMusic: 'Acoustic bed',
          cueTech: 'Handheld 1 live',
          cuePresentor: 'Announcements loop',
          cueUsher: 'Prep offering baskets',
        },
        {
          id: '31000000-0000-4000-8000-000000000005',
          templateId: '30000000-0000-4000-8000-000000000001',
          sortOrder: 5,
          itemType: 'segment',
          title: 'Sermon / Word',
          durationSeconds: 2400,
          assigneeLabel: 'Pastor',
          cueMusic: 'Keys on standby',
          cueTech: 'Pulpit mic + record stream',
          cuePresentor: 'Scripture slides',
          cueUsher: 'Assist sanctuary seating',
        },
        {
          id: '31000000-0000-4000-8000-000000000006',
          templateId: '30000000-0000-4000-8000-000000000001',
          sortOrder: 6,
          itemType: 'song',
          title: 'Response & Closing Song',
          durationSeconds: 360,
          assigneeLabel: 'Worship Leader',
          cueMusic: 'Swell pad then full band',
          cueTech: 'Warm stage wash',
          cuePresentor: 'Closing lyrics + benediction',
          cueUsher: 'Reset exits for dismissal',
        },
      ],
    },
    {
      id: '30000000-0000-4000-8000-000000000002',
      name: 'Communion Sunday',
      description:
        "First-Sunday template including Lord's Table preparation and communion cues.",
      defaultStart: '09:00',
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
      items: [
        {
          id: '32000000-0000-4000-8000-000000000001',
          templateId: '30000000-0000-4000-8000-000000000002',
          sortOrder: 1,
          itemType: 'segment',
          title: 'Communion Prep & Call to Worship',
          durationSeconds: 300,
          assigneeLabel: 'Host',
          cueMusic: 'Gentle piano instrumental',
          cueTech: 'Stage warm low',
          cuePresentor: 'Communion scripture',
          cueUsher: 'Stage communion trays at aisles',
        },
        {
          id: '32000000-0000-4000-8000-000000000002',
          templateId: '30000000-0000-4000-8000-000000000002',
          sortOrder: 2,
          itemType: 'segment',
          title: "Serving of the Lord's Table",
          durationSeconds: 600,
          assigneeLabel: 'Pastor',
          cueMusic: 'Reverent acoustic + strings',
          cueTech: 'Soft amber lighting',
          cuePresentor: 'Quiet reflection slide',
          cueUsher: 'Serve elements row by row',
        },
      ],
    },
    {
      id: '30000000-0000-4000-8000-000000000003',
      name: 'Youth / Worship Night',
      description:
        'Extended worship set, ministry response, and creative dance showcase.',
      defaultStart: '18:00',
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
      items: [
        {
          id: '33000000-0000-4000-8000-000000000001',
          templateId: '30000000-0000-4000-8000-000000000003',
          sortOrder: 1,
          itemType: 'song',
          title: 'Extended Worship Set',
          durationSeconds: 1200,
          assigneeLabel: 'Worship Leader',
          cueMusic: 'Full band + dance choreography',
          cueTech: 'Dynamic lighting cues',
          cuePresentor: 'Full-screen worship lyrics',
          cueUsher: 'Clear front aisle for ministry',
        },
      ],
    },
  ];
}

function createInitialRunOfShow(): DemoRunOfShowItemRecord[] {
  return [
    {
      id: '35000000-0000-4000-8000-000000000001',
      serviceId: '60000000-0000-4000-8000-000000000001',
      sortOrder: 1,
      itemType: 'segment',
      title: 'Pre-Service Countdown & Welcome',
      durationSeconds: 300,
      songId: null,
      songKeyOverride: null,
      assigneeLabel: 'Host',
      cueMusic: 'Soft pad in G',
      cueTech: 'House 60%, BGM fade',
      cuePresentor: '5-min countdown video',
      cueUsher: 'Doors open, greet at lobby',
    },
    {
      id: '35000000-0000-4000-8000-000000000002',
      serviceId: '60000000-0000-4000-8000-000000000001',
      sortOrder: 2,
      itemType: 'song',
      title: 'Flame of Your Grace',
      durationSeconds: 300,
      songId: '40000000-0000-4000-8000-000000000001',
      songKeyOverride: 'A',
      assigneeLabel: 'Hannah Santos',
      cueMusic: 'Full band, Capo 2 for Acoustic',
      cueTech: 'Stage bright warm amber',
      cuePresentor: 'Verse 1 -> Chorus x2',
      cueUsher: 'Guide latecomers to rear rows',
    },
    {
      id: '35000000-0000-4000-8000-000000000003',
      serviceId: '60000000-0000-4000-8000-000000000001',
      sortOrder: 3,
      itemType: 'song',
      title: 'Steady Anchor',
      durationSeconds: 360,
      songId: '40000000-0000-4000-8000-000000000002',
      songKeyOverride: null,
      assigneeLabel: 'Hannah Santos',
      cueMusic: 'Keys + vocal intro, build at chorus',
      cueTech: 'Dim house to 20%',
      cuePresentor: 'Clean lower-thirds for livestream',
      cueUsher: 'Hold doors during prayer',
    },
    {
      id: '35000000-0000-4000-8000-000000000004',
      serviceId: '60000000-0000-4000-8000-000000000001',
      sortOrder: 4,
      itemType: 'segment',
      title: 'Announcements & Offering',
      durationSeconds: 420,
      songId: null,
      songKeyOverride: null,
      assigneeLabel: 'Host',
      cueMusic: 'Acoustic bed',
      cueTech: 'Handheld 1 live',
      cuePresentor: 'Announcements deck',
      cueUsher: 'Pass offering baskets',
    },
    {
      id: '35000000-0000-4000-8000-000000000005',
      serviceId: '60000000-0000-4000-8000-000000000001',
      sortOrder: 5,
      itemType: 'segment',
      title: 'Sermon / Word',
      durationSeconds: 2400,
      songId: null,
      songKeyOverride: null,
      assigneeLabel: 'Pastor Daniel Reyes',
      cueMusic: 'Keys standby for altar call',
      cueTech: 'Pulpit mic + record stream',
      cuePresentor: 'Scripture slides',
      cueUsher: 'Sanctuary seating support',
    },
    {
      id: '35000000-0000-4000-8000-000000000006',
      serviceId: '60000000-0000-4000-8000-000000000001',
      sortOrder: 6,
      itemType: 'segment',
      title: 'Benediction & Dismissal',
      durationSeconds: 300,
      songId: null,
      songKeyOverride: null,
      assigneeLabel: 'Pastor Daniel Reyes',
      cueMusic: 'Uplifting outro pad',
      cueTech: 'House lights 100%',
      cuePresentor: 'Closing slide',
      cueUsher: 'Open exit doors',
    },
  ];
}

function createInitialNotifications(): DemoNotificationRecord[] {
  return [
    {
      id: '91000000-0000-4000-8000-000000000001',
      profileId: '20000000-0000-4000-8000-000000000001', // Admin
      type: 'member_pending_approval',
      title: '2 volunteers awaiting approval',
      body: 'Mia Dela Cruz and Lukas Tan are waiting in the onboarding queue.',
      linkUrl: '/team',
      metadata: { pendingCount: 2 },
      readAt: null,
      createdAt: SEED_TIMESTAMP,
    },
    {
      id: '91000000-0000-4000-8000-000000000002',
      profileId: '20000000-0000-4000-8000-000000000002', // Music Lead
      type: 'service_reminder',
      title: 'Sunday 1st Service rehearsal coming up',
      body: 'Soundcheck starts 30 mins early. Review keys & Capo notes in Run-of-Show.',
      linkUrl: '/services/60000000-0000-4000-8000-000000000001',
      metadata: { serviceId: '60000000-0000-4000-8000-000000000001' },
      readAt: null,
      createdAt: SEED_TIMESTAMP,
    },
    {
      id: '91000000-0000-4000-8000-000000000003',
      profileId: '20000000-0000-4000-8000-000000000003', // Production Lead
      type: 'swap_requested',
      title: 'Incoming swap request from Toby Aquino',
      body: 'Toby requested coverage for Lights during Sunday 2nd Service.',
      linkUrl: '/availability',
      metadata: { swapId: '90000000-0000-4000-8000-000000000001' },
      readAt: null,
      createdAt: SEED_TIMESTAMP,
    },
    {
      id: '91000000-0000-4000-8000-000000000004',
      profileId: '20000000-0000-4000-8000-000000000005', // Member (Caleb)
      type: 'assignment_created',
      title: 'You were scheduled: Acoustic Guitar',
      body: 'Sunday 1st Service (2027-01-03 09:00). Please confirm your availability.',
      linkUrl: '/services/60000000-0000-4000-8000-000000000001',
      metadata: { assignmentId: '70000000-0000-4000-8000-000000000002' },
      readAt: null,
      createdAt: SEED_TIMESTAMP,
    },
  ];
}

function createInitialState(): DemoStoreState {
  return {
    teams: createInitialTeams(),
    positions: createInitialPositions(),
    members: createInitialMembers(),
    personaToMemberId: {
      admin: '20000000-0000-4000-8000-000000000001',
      music_lead: '20000000-0000-4000-8000-000000000002',
      production_lead: '20000000-0000-4000-8000-000000000003',
      ushering_lead: '20000000-0000-4000-8000-000000000004',
      member: '20000000-0000-4000-8000-000000000005',
      pending: '20000000-0000-4000-8000-000000000006',
    },
    invites: createInitialInvites(),
    services: createInitialServices(),
    assignments: createInitialAssignments(),
    blockouts: createInitialBlockouts(),
    swaps: createInitialSwaps(),
    songs: createInitialSongs(),
    songMediaLinks: createInitialSongMedia(),
    templates: createInitialTemplates(),
    runOfShowItems: createInitialRunOfShow(),
    notifications: createInitialNotifications(),
    pushSubscriptions: [],
  };
}

const globalForDemo = globalThis as typeof globalThis & {
  __pawDemoStore?: DemoStoreState;
};

function getStore(): DemoStoreState {
  if (!globalForDemo.__pawDemoStore) {
    globalForDemo.__pawDemoStore = createInitialState();
  }
  return globalForDemo.__pawDemoStore;
}

export function getInternalDemoStore(): DemoStoreState {
  return getStore();
}

export function resetDemoStore(): void {
  globalForDemo.__pawDemoStore = createInitialState();
  resetRateLimits();
}

function buildMemberItem(
  positionsById: Map<string, Position>,
  teamsById: Map<string, DemoTeamRecord>,
  record: DemoMemberRecord,
): MemberDirectoryItem {
  const ledTeamSlugs = record.ledTeamIds
    .map((teamId) => teamsById.get(teamId)?.slug)
    .filter((slug): slug is TeamSlug => Boolean(slug));

  const positions: MemberPositionSummary[] = record.positions
    .map((entry) => {
      const pos = positionsById.get(entry.positionId);
      if (!pos) return null;
      const team = teamsById.get(pos.teamId);
      if (!team) return null;
      return {
        positionId: pos.id,
        teamId: team.id,
        teamSlug: team.slug,
        teamName: team.name,
        category: pos.category,
        positionName: pos.name,
        isPrimary: entry.isPrimary,
      };
    })
    .filter((item): item is MemberPositionSummary => item !== null);

  return {
    profile: { ...record.profile },
    ledTeamIds: [...record.ledTeamIds],
    ledTeamSlugs,
    positions,
  };
}

function buildMemberItemFromStore(
  store: DemoStoreState,
  record: DemoMemberRecord,
): MemberDirectoryItem {
  return buildMemberItem(
    new Map(store.positions.map((p) => [p.id, p])),
    new Map(store.teams.map((t) => [t.id, t])),
    record,
  );
}

function computeInviteStatus(record: DemoInviteRecord): InviteStatus {
  if (record.usedAt) return 'used';
  if (new Date(record.expiresAt).getTime() <= Date.now()) return 'expired';
  return 'active';
}

function buildInviteDto(
  store: DemoStoreState,
  record: DemoInviteRecord,
): Invite {
  const creator = store.members.find((m) => m.profile.id === record.createdBy);
  return {
    id: record.id,
    token: record.token,
    email: record.email,
    assignedRole: record.assignedRole,
    ledTeamIds: [...record.ledTeamIds],
    notes: record.notes,
    status: computeInviteStatus(record),
    inviteUrl: `/invite/${record.token}`,
    createdBy: record.createdBy,
    createdByName: creator?.profile.fullName ?? 'Ministry Admin',
    expiresAt: record.expiresAt,
    usedBy: record.usedBy,
    usedAt: record.usedAt,
    createdAt: record.createdAt,
  };
}

export function getDemoTeams(): DemoTeamRecord[] {
  return getStore().teams.map((t) => ({ ...t }));
}

export function getDemoPositions(): Position[] {
  return getStore().positions.map((p) => ({ ...p }));
}

export function getDemoPersonaMe(persona: DemoPersona): MeData {
  const store = getStore();
  const memberId = store.personaToMemberId[persona];
  const record = store.members.find((m) => m.profile.id === memberId);
  if (!record) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Demo persona not found.');
  }
  const item = buildMemberItemFromStore(store, record);
  return {
    ...item,
    mode: 'demo',
    demoPersona: persona,
  };
}

export function updateDemoPreferences(
  persona: DemoPersona,
  patch: UpdatePreferencesRequest,
): Profile {
  const store = getStore();
  const memberId = store.personaToMemberId[persona];
  const record = store.members.find((m) => m.profile.id === memberId);
  if (!record) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Demo persona not found.');
  }

  record.profile = {
    ...record.profile,
    ...(patch.preferredTheme !== undefined
      ? { preferredTheme: patch.preferredTheme }
      : {}),
    ...(patch.emailAlerts !== undefined
      ? { emailAlerts: patch.emailAlerts }
      : {}),
    ...(patch.pushAlerts !== undefined ? { pushAlerts: patch.pushAlerts } : {}),
    ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
    updatedAt: new Date().toISOString(),
  };

  return { ...record.profile };
}

export function listDemoTeams(includeArchived = false): TeamWithPositions[] {
  const store = getStore();
  const leadsByTeamId = new Map<
    string,
    Array<{ id: string; fullName: string; email: string }>
  >();
  for (const m of store.members) {
    if (m.profile.status !== 'active' || m.profile.role !== 'team_lead') {
      continue;
    }
    const leadSummary = {
      id: m.profile.id,
      fullName: m.profile.fullName,
      email: m.profile.email,
    };
    for (const tid of m.ledTeamIds) {
      const bucket = leadsByTeamId.get(tid);
      if (bucket) {
        bucket.push(leadSummary);
      } else {
        leadsByTeamId.set(tid, [leadSummary]);
      }
    }
  }

  const positionsByTeamId = new Map<string, Position[]>();
  for (const p of store.positions) {
    if (!includeArchived && !p.isActive) continue;
    const bucket = positionsByTeamId.get(p.teamId);
    if (bucket) {
      bucket.push({ ...p });
    } else {
      positionsByTeamId.set(p.teamId, [{ ...p }]);
    }
  }

  return [...store.teams]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((team) => ({
      ...team,
      leads: leadsByTeamId.get(team.id) ?? [],
      positions: [...(positionsByTeamId.get(team.id) ?? [])].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
      ),
    }));
}

export function createDemoPosition(input: CreatePositionRequest): Position {
  const store = getStore();
  const team = store.teams.find((t) => t.id === input.teamId);
  if (!team) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Team not found.');
  }

  const duplicate = store.positions.find(
    (p) =>
      p.teamId === input.teamId &&
      p.category.toLowerCase() === input.category.toLowerCase() &&
      p.name.toLowerCase() === input.name.toLowerCase(),
  );
  if (duplicate) {
    throw new ApiHttpError(
      409,
      'CONFLICT_DUPLICATE',
      `Position "${input.name}" already exists under ${input.category}.`,
    );
  }

  const nextSort =
    input.sortOrder ??
    store.positions
      .filter((p) => p.teamId === input.teamId)
      .reduce((max, p) => (p.sortOrder > max ? p.sortOrder : max), 0) + 1;

  const created: Position = {
    id: crypto.randomUUID(),
    teamId: input.teamId,
    category: input.category,
    name: input.name,
    sortOrder: nextSort,
    isActive: true,
  };
  store.positions.push(created);
  return { ...created };
}

export function updateDemoPosition(
  id: string,
  input: UpdatePositionRequest,
): Position {
  const store = getStore();
  const position = store.positions.find((p) => p.id === id);
  if (!position) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Position not found.');
  }

  const nextCategory = input.category ?? position.category;
  const nextName = input.name ?? position.name;

  const duplicate = store.positions.find(
    (p) =>
      p.id !== id &&
      p.teamId === position.teamId &&
      p.category.toLowerCase() === nextCategory.toLowerCase() &&
      p.name.toLowerCase() === nextName.toLowerCase(),
  );
  if (duplicate) {
    throw new ApiHttpError(
      409,
      'CONFLICT_DUPLICATE',
      `Position "${nextName}" already exists under ${nextCategory}.`,
    );
  }

  position.category = nextCategory;
  position.name = nextName;
  if (input.sortOrder !== undefined) position.sortOrder = input.sortOrder;
  if (input.isActive !== undefined) position.isActive = input.isActive;

  return { ...position };
}

export function archiveDemoPosition(id: string): { id: string; isActive: false } {
  const store = getStore();
  const position = store.positions.find((p) => p.id === id);
  if (!position) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Position not found.');
  }
  position.isActive = false;
  return { id: position.id, isActive: false };
}

export function listDemoMembers(
  filters: MembersQuery,
  canSeeNonActive: boolean,
  viewer?: { id: string; canViewPhones: boolean },
): { items: MemberDirectoryItem[]; total: number } {
  const store = getStore();
  const positionsById = new Map(store.positions.map((p) => [p.id, p]));
  const teamsById = new Map(store.teams.map((t) => [t.id, t]));
  const q = filters.q?.toLowerCase();

  const filtered = store.members
    .map((m) => buildMemberItem(positionsById, teamsById, m))
    .filter((item) => {
      if (!canSeeNonActive && item.profile.status !== 'active') {
        return false;
      }
      if (filters.status && item.profile.status !== filters.status) {
        return false;
      }
      if (
        filters.teamId &&
        !item.positions.some((p) => p.teamId === filters.teamId) &&
        !item.ledTeamIds.includes(filters.teamId)
      ) {
        return false;
      }
      if (
        filters.positionId &&
        !item.positions.some((p) => p.positionId === filters.positionId)
      ) {
        return false;
      }
      if (q) {
        const haystack = `${item.profile.fullName} ${item.profile.email}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => a.profile.fullName.localeCompare(b.profile.fullName));

  const start = (filters.page - 1) * filters.pageSize;
  const pageItems = filtered.slice(start, start + filters.pageSize);
  const redacted =
    viewer && !viewer.canViewPhones
      ? pageItems.map((item) =>
          item.profile.id === viewer.id
            ? item
            : { ...item, profile: { ...item.profile, phone: null } },
        )
      : pageItems;
  return {
    items: redacted,
    total: filtered.length,
  };
}

export function approveDemoMember(
  id: string,
  actorId: string,
  positionIds?: string[],
): MemberDirectoryItem {
  const store = getStore();
  const record = store.members.find((m) => m.profile.id === id);
  if (!record) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Member not found.');
  }
  if (record.profile.status === 'active') {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'Member is already active.',
    );
  }

  if (positionIds && positionIds.length > 0) {
    const validIds = Array.from(new Set(positionIds));
    for (const pid of validIds) {
      if (!store.positions.some((p) => p.id === pid && p.isActive)) {
        throw new ApiHttpError(
          400,
          'VALIDATION_ERROR',
          `Unknown or inactive position ID: ${pid}`,
        );
      }
    }
    record.positions = validIds.map((pid, idx) => ({
      positionId: pid,
      isPrimary: idx === 0,
    }));
  }

  const now = new Date().toISOString();
  record.profile = {
    ...record.profile,
    status: 'active',
    approvedBy: actorId,
    approvedAt: now,
    suspensionReason: null,
    updatedAt: now,
  };

  return buildMemberItemFromStore(store, record);
}

export function rejectDemoMember(
  id: string,
  actorId: string,
  reason?: string,
): MemberDirectoryItem {
  const store = getStore();
  if (id === actorId) {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'You cannot suspend your own account.',
    );
  }
  const record = store.members.find((m) => m.profile.id === id);
  if (!record) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Member not found.');
  }
  if (record.profile.status === 'suspended') {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'Member account is already suspended.',
    );
  }

  record.profile = {
    ...record.profile,
    status: 'suspended',
    suspensionReason: reason?.trim() || null,
    updatedAt: new Date().toISOString(),
  };

  return buildMemberItemFromStore(store, record);
}

export function updateDemoMemberRoles(
  id: string,
  role: MinistryRole,
  ledTeamIds?: string[],
): MemberDirectoryItem {
  const store = getStore();
  const record = store.members.find((m) => m.profile.id === id);
  if (!record) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Member not found.');
  }

  if (
    record.profile.role === 'ministry_admin' &&
    record.profile.status === 'active' &&
    role !== 'ministry_admin'
  ) {
    const activeAdmins = store.members.filter(
      (m) =>
        m.profile.role === 'ministry_admin' && m.profile.status === 'active',
    );
    if (activeAdmins.length <= 1) {
      throw new ApiHttpError(
        409,
        'INVALID_STATE_TRANSITION',
        'Cannot demote the last active Ministry Admin.',
      );
    }
  }

  let nextLedTeamIds: string[] = [];
  if (role === 'team_lead') {
    const uniqueTeamIds = Array.from(new Set(ledTeamIds ?? []));
    if (uniqueTeamIds.length === 0) {
      throw new ApiHttpError(
        400,
        'VALIDATION_ERROR',
        'Team Lead role requires at least one assigned team.',
      );
    }
    for (const tid of uniqueTeamIds) {
      if (!store.teams.some((t) => t.id === tid)) {
        throw new ApiHttpError(404, 'NOT_FOUND', `Team not found: ${tid}`);
      }
    }
    nextLedTeamIds = uniqueTeamIds;
  }

  record.profile = {
    ...record.profile,
    role,
    updatedAt: new Date().toISOString(),
  };
  record.ledTeamIds = nextLedTeamIds;

  return buildMemberItemFromStore(store, record);
}

export function updateDemoMemberPositions(
  id: string,
  actor: RbacActor,
  input: UpdateMemberPositionsRequest,
): MemberDirectoryItem {
  if (actor.role !== 'ministry_admin' && actor.role !== 'team_lead') {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_ROLE',
      'Only Ministry Admins and Team Leads can edit member positions.',
    );
  }
  const store = getStore();
  const record = store.members.find((m) => m.profile.id === id);
  if (!record) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Member not found.');
  }
  if (record.profile.status !== 'active') {
    if (actor.role !== 'ministry_admin') {
      throw new ApiHttpError(404, 'NOT_FOUND', 'Member not found.');
    }
    if (record.profile.status === 'suspended') {
      throw new ApiHttpError(
        409,
        'INVALID_STATE_TRANSITION',
        'Cannot modify positions of a suspended account.',
      );
    }
  }

  const uniqueRequested = Array.from(new Set(input.positionIds));
  const posById = new Map(store.positions.map((p) => [p.id, p]));

  for (const pid of uniqueRequested) {
    const pos = posById.get(pid);
    if (!pos) {
      throw new ApiHttpError(
        400,
        'VALIDATION_ERROR',
        `Unknown position ID: ${pid}`,
      );
    }
    if (!pos.isActive) {
      throw new ApiHttpError(
        400,
        'VALIDATION_ERROR',
        `Position "${pos.name}" is archived and cannot be assigned.`,
      );
    }
  }

  let finalPositionIds: string[];

  if (input.teamId) {
    if (!store.teams.some((t) => t.id === input.teamId)) {
      throw new ApiHttpError(404, 'NOT_FOUND', 'Team not found.');
    }
    if (!can(actor, 'member_position:manage', { teamId: input.teamId })) {
      throw new ApiHttpError(
        403,
        actor.role === 'team_lead' ? 'FORBIDDEN_TEAM_SCOPE' : 'FORBIDDEN_ROLE',
        'You do not have permission to edit positions for this team.',
      );
    }
    for (const pid of uniqueRequested) {
      const pos = posById.get(pid);
      if (pos && pos.teamId !== input.teamId) {
        throw new ApiHttpError(
          actor.role === 'team_lead' ? 403 : 400,
          actor.role === 'team_lead'
            ? 'FORBIDDEN_TEAM_SCOPE'
            : 'VALIDATION_ERROR',
          `Position "${pos.name}" does not belong to the specified team.`,
        );
      }
    }
    const preserved = record.positions
      .filter((entry) => posById.get(entry.positionId)?.teamId !== input.teamId)
      .map((entry) => entry.positionId);
    finalPositionIds = [...preserved, ...uniqueRequested];
  } else if (actor.role === 'ministry_admin') {
    finalPositionIds = uniqueRequested;
  } else if (actor.role === 'team_lead') {
    const currentSet = new Set(record.positions.map((entry) => entry.positionId));
    const requestedSet = new Set(uniqueRequested);
    const touchedIds = new Set([...currentSet, ...requestedSet]);

    for (const pid of touchedIds) {
      if (currentSet.has(pid) !== requestedSet.has(pid)) {
        const pos = posById.get(pid);
        if (!pos || !actor.ledTeamIds.includes(pos.teamId)) {
          throw new ApiHttpError(
            403,
            'FORBIDDEN_TEAM_SCOPE',
            `Cannot modify position outside your led team(s).`,
          );
        }
      }
    }
    finalPositionIds = uniqueRequested;
  } else {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_ROLE',
      'Only Ministry Admins and Team Leads can edit member positions.',
    );
  }

  const prevPrimary = record.positions.find((p) => p.isPrimary)?.positionId;
  if (actor.role === 'team_lead' && input.primaryPositionId) {
    const requestedPrimary = posById.get(input.primaryPositionId);
    if (
      !requestedPrimary ||
      !actor.ledTeamIds.includes(requestedPrimary.teamId)
    ) {
      throw new ApiHttpError(
        403,
        'FORBIDDEN_TEAM_SCOPE',
        'Team Leads can only set a primary position belonging to their own team.',
      );
    }
    const prevPrimaryPos = prevPrimary ? posById.get(prevPrimary) : undefined;
    if (
      prevPrimaryPos &&
      prevPrimary !== input.primaryPositionId &&
      !actor.ledTeamIds.includes(prevPrimaryPos.teamId)
    ) {
      throw new ApiHttpError(
        403,
        'FORBIDDEN_TEAM_SCOPE',
        'Only Ministry Admins can replace a primary position belonging to another team.',
      );
    }
  }

  const primaryId =
    input.primaryPositionId && finalPositionIds.includes(input.primaryPositionId)
      ? input.primaryPositionId
      : prevPrimary && finalPositionIds.includes(prevPrimary)
        ? prevPrimary
        : finalPositionIds[0] ?? null;

  record.positions = finalPositionIds.map((pid) => ({
    positionId: pid,
    isPrimary: pid === primaryId,
  }));
  record.profile = {
    ...record.profile,
    updatedAt: new Date().toISOString(),
  };

  return buildMemberItemFromStore(store, record);
}

export function listDemoInvites(): Invite[] {
  const store = getStore();
  return [...store.invites]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((inv) => buildInviteDto(store, inv));
}

export function createDemoInvite(
  actorId: string,
  input: CreateInviteRequest,
): Invite {
  const store = getStore();
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + input.expiresInDays * 24 * 60 * 60 * 1000,
  );
  let ledTeamIds: string[] = [];
  if (input.assignedRole === 'team_lead') {
    const uniqueTeamIds = Array.from(new Set(input.ledTeamIds ?? []));
    if (uniqueTeamIds.length === 0) {
      throw new ApiHttpError(
        400,
        'VALIDATION_ERROR',
        'Team Lead invites require at least one assigned team.',
      );
    }
    for (const tid of uniqueTeamIds) {
      if (!store.teams.some((t) => t.id === tid)) {
        throw new ApiHttpError(404, 'NOT_FOUND', `Team not found: ${tid}`);
      }
    }
    ledTeamIds = uniqueTeamIds;
  }

  const token = `paw_${crypto.randomBytes(24).toString('base64url')}`;

  const created: DemoInviteRecord = {
    id: crypto.randomUUID(),
    token,
    email: input.email ?? null,
    assignedRole: input.assignedRole,
    ledTeamIds,
    notes: input.notes ?? null,
    createdBy: actorId,
    expiresAt: expiresAt.toISOString(),
    usedBy: null,
    usedAt: null,
    createdAt: now.toISOString(),
  };

  store.invites.unshift(created);
  return buildInviteDto(store, created);
}

export function deleteDemoInvite(id: string): { deleted: true; id: string } {
  const store = getStore();
  const idx = store.invites.findIndex((i) => i.id === id);
  if (idx === -1) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Invite not found.');
  }
  const invite = store.invites[idx];
  if (invite?.usedAt) {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'Cannot delete an invite that has already been redeemed.',
    );
  }
  store.invites.splice(idx, 1);
  return { deleted: true, id };
}

function maskEmail(email: string | null): string | null {
  if (!email) return null;
  const [local, domain] = email.split('@');
  if (!local || !domain) return null;
  const visible = local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export function previewDemoInvite(token: string): InvitePreview {
  const store = getStore();
  const record = store.invites.find((i) => i.token === token);
  if (!record) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Invite link not found.');
  }

  return {
    token: record.token,
    assignedRole: record.assignedRole,
    emailHint: maskEmail(record.email),
    notes: record.notes,
    status: computeInviteStatus(record),
    expiresAt: record.expiresAt,
  };
}

export function acceptDemoInvite(
  token: string,
  memberId: string,
): MemberDirectoryItem {
  const store = getStore();
  const invite = store.invites.find((i) => i.token === token);
  if (!invite) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Invite link not found.');
  }

  const status = computeInviteStatus(invite);
  if (status === 'used') {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'This invite link has already been used.',
    );
  }
  if (status === 'expired') {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'This invite link has expired.',
    );
  }

  const member = store.members.find((m) => m.profile.id === memberId);
  if (!member) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Account not found.');
  }
  if (
    invite.email &&
    invite.email.toLowerCase() !== member.profile.email.toLowerCase()
  ) {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'This invite link is restricted to a different email address.',
    );
  }

  const now = new Date().toISOString();
  const nextRole =
    ROLE_RANK[invite.assignedRole] > ROLE_RANK[member.profile.role]
      ? invite.assignedRole
      : member.profile.role;

  member.profile = {
    ...member.profile,
    role: nextRole,
    status: 'active',
    updatedAt: now,
  };

  if (nextRole === 'team_lead' && invite.ledTeamIds.length > 0) {
    member.ledTeamIds = Array.from(
      new Set([...member.ledTeamIds, ...invite.ledTeamIds]),
    );
  }

  invite.usedBy = member.profile.id;
  invite.usedAt = now;

  return buildMemberItemFromStore(store, member);
}
