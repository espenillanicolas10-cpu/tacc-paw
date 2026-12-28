export default function AvailabilityPage() {
  return (
    <section className="rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6">
      <span className="text-xs font-semibold tracking-wider text-[#FBB03B] uppercase">
        Slices 2 &amp; 3 · Blockouts &amp; Swaps
      </span>
      <h1 className="mt-2 text-2xl font-bold">Availability &amp; Swaps</h1>
      <p className="mt-2 text-sm text-[var(--tacc-text-muted)]">
        Personal blockout dates, incoming peer swap requests, and Team Lead
        swap approval queues activate here in Slices 2 and 3.
      </p>
    </section>
  );
}
