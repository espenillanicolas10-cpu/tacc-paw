import type {
  DemoPersona,
  MeData,
  MemberPositionSummary,
  Profile,
  TeamSlug,
  UpdatePreferencesRequest,
} from '@paw/shared';

export interface DemoTeamRecord {
  id: string;
  slug: TeamSlug;
  name: string;
  description: string;
  sortOrder: number;
}

export interface DemoPositionRecord {
  id: string;
  teamId: string;
  category: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

interface DemoPersonaRecord {
  profile: Profile;
  ledTeamIds: string[];
  ledTeamSlugs: TeamSlug[];
  positions: { positionId: string; isPrimary: boolean }[];
}

interface DemoStoreState {
  teams: DemoTeamRecord[];
  positions: DemoPositionRecord[];
  personas: Record<DemoPersona, DemoPersonaRecord>;
}

const TEAM_IDS = {
  music: '10000000-0000-4000-8000-000000000001',
  production: '10000000-0000-4000-8000-000000000002',
  ushering: '10000000-0000-4000-8000-000000000003',
} as const;

const SEED_TIMESTAMP = '2026-12-01T08:00:00.000Z';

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

function createInitialPositions(): DemoPositionRecord[] {
  return [
    {
      id: '11000000-0000-4000-8000-000000000001',
      teamId: TEAM_IDS.music,
      category: 'Musician',
      name: 'Keys',
      sortOrder: 1,
      isActive: true,
    },
    {
      id: '11000000-0000-4000-8000-000000000002',
      teamId: TEAM_IDS.music,
      category: 'Musician',
      name: 'Drums',
      sortOrder: 2,
      isActive: true,
    },
    {
      id: '11000000-0000-4000-8000-000000000003',
      teamId: TEAM_IDS.music,
      category: 'Musician',
      name: 'Acoustic Guitar',
      sortOrder: 3,
      isActive: true,
    },
    {
      id: '11000000-0000-4000-8000-000000000004',
      teamId: TEAM_IDS.music,
      category: 'Musician',
      name: 'Electric Guitar',
      sortOrder: 4,
      isActive: true,
    },
    {
      id: '11000000-0000-4000-8000-000000000005',
      teamId: TEAM_IDS.music,
      category: 'Musician',
      name: 'Bass',
      sortOrder: 5,
      isActive: true,
    },
    {
      id: '11000000-0000-4000-8000-000000000006',
      teamId: TEAM_IDS.music,
      category: 'Singer',
      name: 'Worship Leader',
      sortOrder: 6,
      isActive: true,
    },
    {
      id: '11000000-0000-4000-8000-000000000007',
      teamId: TEAM_IDS.music,
      category: 'Singer',
      name: 'Backup Vocalist',
      sortOrder: 7,
      isActive: true,
    },
    {
      id: '11000000-0000-4000-8000-000000000008',
      teamId: TEAM_IDS.music,
      category: 'Dancer',
      name: 'Choreo Lead',
      sortOrder: 8,
      isActive: true,
    },
    {
      id: '11000000-0000-4000-8000-000000000009',
      teamId: TEAM_IDS.music,
      category: 'Dancer',
      name: 'Dancer',
      sortOrder: 9,
      isActive: true,
    },
    {
      id: '12000000-0000-4000-8000-000000000001',
      teamId: TEAM_IDS.production,
      category: 'Tech',
      name: 'FOH Sound',
      sortOrder: 1,
      isActive: true,
    },
    {
      id: '12000000-0000-4000-8000-000000000002',
      teamId: TEAM_IDS.production,
      category: 'Tech',
      name: 'Lights',
      sortOrder: 2,
      isActive: true,
    },
    {
      id: '12000000-0000-4000-8000-000000000003',
      teamId: TEAM_IDS.production,
      category: 'Tech',
      name: 'Camera & Livestream',
      sortOrder: 3,
      isActive: true,
    },
    {
      id: '12000000-0000-4000-8000-000000000004',
      teamId: TEAM_IDS.production,
      category: 'Presentors',
      name: 'Slides & Lyrics Operator',
      sortOrder: 4,
      isActive: true,
    },
    {
      id: '13000000-0000-4000-8000-000000000001',
      teamId: TEAM_IDS.ushering,
      category: 'Ushering',
      name: 'Head Usher',
      sortOrder: 1,
      isActive: true,
    },
    {
      id: '13000000-0000-4000-8000-000000000002',
      teamId: TEAM_IDS.ushering,
      category: 'Ushering',
      name: 'Entrance & Greeter',
      sortOrder: 2,
      isActive: true,
    },
    {
      id: '13000000-0000-4000-8000-000000000003',
      teamId: TEAM_IDS.ushering,
      category: 'Ushering',
      name: 'Sanctuary & Seating',
      sortOrder: 3,
      isActive: true,
    },
    {
      id: '13000000-0000-4000-8000-000000000004',
      teamId: TEAM_IDS.ushering,
      category: 'Ushering',
      name: 'Offering & Communion',
      sortOrder: 4,
      isActive: true,
    },
  ];
}

function createInitialPersonas(): Record<DemoPersona, DemoPersonaRecord> {
  return {
    admin: {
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
      ledTeamSlugs: [],
      positions: [
        { positionId: '11000000-0000-4000-8000-000000000006', isPrimary: true },
      ],
    },
    music_lead: {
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
      ledTeamSlugs: ['music'],
      positions: [
        { positionId: '11000000-0000-4000-8000-000000000001', isPrimary: true },
        { positionId: '11000000-0000-4000-8000-000000000006', isPrimary: false },
      ],
    },
    production_lead: {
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
      ledTeamSlugs: ['production'],
      positions: [
        { positionId: '12000000-0000-4000-8000-000000000001', isPrimary: true },
        { positionId: '12000000-0000-4000-8000-000000000004', isPrimary: false },
      ],
    },
    ushering_lead: {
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
      ledTeamSlugs: ['ushering'],
      positions: [
        { positionId: '13000000-0000-4000-8000-000000000001', isPrimary: true },
      ],
    },
    member: {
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
      ledTeamSlugs: [],
      positions: [
        { positionId: '11000000-0000-4000-8000-000000000003', isPrimary: true },
        { positionId: '13000000-0000-4000-8000-000000000002', isPrimary: false },
      ],
    },
    pending: {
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
      ledTeamSlugs: [],
      positions: [],
    },
  };
}

function createInitialState(): DemoStoreState {
  return {
    teams: createInitialTeams(),
    positions: createInitialPositions(),
    personas: createInitialPersonas(),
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

export function resetDemoStore(): void {
  globalForDemo.__pawDemoStore = createInitialState();
}

export function getDemoTeams(): DemoTeamRecord[] {
  return getStore().teams.map((t) => ({ ...t }));
}

export function getDemoPositions(): DemoPositionRecord[] {
  return getStore().positions.map((p) => ({ ...p }));
}

export function getDemoPersonaMe(persona: DemoPersona): MeData {
  const store = getStore();
  const record = store.personas[persona];

  const positions: MemberPositionSummary[] = record.positions
    .map((entry) => {
      const pos = store.positions.find((p) => p.id === entry.positionId);
      if (!pos) return null;
      const team = store.teams.find((t) => t.id === pos.teamId);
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
    ledTeamSlugs: [...record.ledTeamSlugs],
    positions,
    mode: 'demo',
    demoPersona: persona,
  };
}

export function updateDemoPreferences(
  persona: DemoPersona,
  patch: UpdatePreferencesRequest,
): Profile {
  const store = getStore();
  const current = store.personas[persona].profile;

  const updated: Profile = {
    ...current,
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

  store.personas[persona].profile = updated;
  return { ...updated };
}
