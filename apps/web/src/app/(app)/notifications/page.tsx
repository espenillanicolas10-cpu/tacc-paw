export default function NotificationsPage() {
  return (
    <section className="rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6">
      <span className="text-xs font-semibold tracking-wider text-[#FBB03B] uppercase">
        Slice 6 · Alerts &amp; Offline Sync
      </span>
      <h1 className="mt-2 text-2xl font-bold">Notifications &amp; Web Push</h1>
      <p className="mt-2 text-sm text-[var(--tacc-text-muted)]">
        In-app alert feed, VAPID Web Push subscription toggle, Resend email
        dispatch, and offline Sunday cache controls activate here in Slice 6.
      </p>
    </section>
  );
}
