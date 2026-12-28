const TEAMS = [
  {
    name: 'Music Team',
    roles: 'Musician · Singer · Dancer',
    accent: 'border-[#E52521]/40',
  },
  {
    name: 'Production Team',
    roles: 'Tech · Presentors',
    accent: 'border-[#F15A24]/40',
  },
  {
    name: 'Ushering Team',
    roles: 'Head Usher · Greeter · Sanctuary · Offering',
    accent: 'border-[#FBB03B]/40',
  },
] as const;

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-6 py-16">
      <div className="mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-[#2B2B31] bg-[#1A1A1E] px-3 py-1 text-xs font-semibold tracking-wider text-[#FBB03B] uppercase">
        <span
          className="h-2 w-2 rounded-full"
          style={{ background: 'var(--tacc-gradient-flame)' }}
        />
        PAW · Skeleton Ready
      </div>

      <h1 className="text-4xl font-bold tracking-tight text-[#F4F4F6] sm:text-5xl">
        TACC Worship &amp; Services
      </h1>
      <p className="mt-4 max-w-2xl text-base text-[#F4F4F6]/70">
        Monorepo skeleton initialized with shared Zod API contracts,
        migration-first database scaffolding, linting, and Vitest integration
        tests.
      </p>

      <section className="mt-10 grid gap-4 sm:grid-cols-3">
        {TEAMS.map((team) => (
          <div
            key={team.name}
            className={`rounded-xl border ${team.accent} bg-[#1A1A1E] p-5`}
          >
            <h2 className="text-lg font-semibold text-[#F4F4F6]">{team.name}</h2>
            <p className="mt-1 text-sm text-[#F4F4F6]/65">{team.roles}</p>
          </div>
        ))}
      </section>

      <footer className="mt-10 flex flex-wrap items-center gap-4 text-sm">
        <a
          href="/health"
          className="rounded-lg bg-[#F15A24] px-4 py-2 font-medium text-[#121214] transition hover:bg-[#FBB03B]"
        >
          Check /health
        </a>
        <a
          href="/api/v1/health"
          className="rounded-lg border border-[#2B2B31] bg-[#1A1A1E] px-4 py-2 font-medium text-[#F4F4F6] transition hover:border-[#F15A24]"
        >
          Check /api/v1/health
        </a>
      </footer>
    </main>
  );
}
