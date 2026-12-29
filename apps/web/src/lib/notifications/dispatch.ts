import type { NotificationChannel } from '@paw/shared';

export interface NotificationRecipient {
  id: string;
  email: string;
  fullName: string;
  emailAlerts: boolean;
  pushAlerts: boolean;
}

export interface PushSubInfo {
  profileId: string;
  endpoint: string;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildServiceReminderEmailHtml(input: {
  serviceTitle: string;
  serviceDate: string;
  startTime: string;
  location: string;
  message?: string | null;
}): string {
  const safeTitle = escapeHtml(input.serviceTitle);
  const safeDate = escapeHtml(input.serviceDate);
  const safeTime = escapeHtml(input.startTime);
  const safeLocation = escapeHtml(input.location);
  const safeMsg = input.message
    ? `<p style="color:#d4d4d8;font-size:14px;line-height:1.5;">${escapeHtml(input.message)}</p>`
    : '';
  return `<!doctype html>
<html>
  <body style="background:#121214;color:#f4f4f6;font-family:Inter,system-ui,sans-serif;padding:24px;">
    <div style="max-width:520px;margin:0 auto;background:#1a1a1e;border:1px solid #2b2b31;border-radius:12px;padding:24px;">
      <p style="color:#fbb03b;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;margin:0 0 8px;">
        TACC Worship &amp; Services (PAW)
      </p>
      <h1 style="margin:0 0 8px;font-size:20px;color:#f4f4f6;">${safeTitle}</h1>
      <p style="margin:0 0 16px;font-size:13px;color:#a1a1aa;">
        ${safeDate} &middot; ${safeTime} &middot; ${safeLocation}
      </p>
      ${safeMsg}
      <p style="margin:16px 0 0;font-size:12px;color:#a1a1aa;">
        Open TACC PAW to confirm your assignment, view cues, and check chord charts.
      </p>
    </div>
  </body>
</html>`;
}

export async function dispatchExternalChannels(input: {
  channels: NotificationChannel[];
  recipients: NotificationRecipient[];
  pushSubscriptions: PushSubInfo[];
  title: string;
  body: string;
  linkUrl: string;
  emailHtml: string;
}): Promise<{
  pushQueued: number;
  emailQueued: number;
  demoSimulated: boolean;
}> {
  const wantsPush = input.channels.includes('push');
  const wantsEmail = input.channels.includes('email');

  const pushRecipients = wantsPush
    ? input.pushSubscriptions.filter((sub) =>
        input.recipients.some((r) => r.id === sub.profileId && r.pushAlerts),
      )
    : [];

  const emailRecipients = wantsEmail
    ? input.recipients.filter((r) => r.emailAlerts)
    : [];

  const isDemo = process.env.NEXT_PUBLIC_DEMO_MODE !== 'false';
  const resendKey = process.env.RESEND_API_KEY?.trim();

  if (isDemo || !resendKey) {
    return {
      pushQueued: pushRecipients.length,
      emailQueued: emailRecipients.length,
      demoSimulated: true,
    };
  }

  // Live Resend batch email dispatch (individual `to:` per recipient so emails never leak across members)
  const RESEND_BATCH_LIMIT = 50;
  let emailQueued = 0;
  if (emailRecipients.length > 0) {
    const fromEmail =
      process.env.RESEND_FROM_EMAIL?.trim() || 'noreply@tacc.local';

    for (let i = 0; i < emailRecipients.length; i += RESEND_BATCH_LIMIT) {
      const chunk = emailRecipients.slice(i, i + RESEND_BATCH_LIMIT);
      try {
        const response = await fetch('https://api.resend.com/emails/batch', {
          method: 'POST',
          headers: {
            authorization: `Bearer ${resendKey}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify(
            chunk.map((recipient) => ({
              from: fromEmail,
              to: [recipient.email],
              subject: input.title,
              html: input.emailHtml,
            })),
          ),
          signal: AbortSignal.timeout(8_000),
        });

        if (response.ok) {
          emailQueued += chunk.length;
        } else {
          console.error(
            JSON.stringify({
              level: 'error',
              event: 'resend_dispatch_failed',
              status: response.status,
              batchSize: chunk.length,
            }),
          );
        }
      } catch (error) {
        console.error(
          JSON.stringify({
            level: 'error',
            event: 'resend_dispatch_error',
            message: error instanceof Error ? error.message : String(error),
            batchSize: chunk.length,
          }),
        );
      }
    }
  }

  // Web Push delivery (VAPID) is not wired for live dispatch yet; report honestly.
  if (pushRecipients.length > 0) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        event: 'web_push_dispatch_not_configured',
        skippedCount: pushRecipients.length,
      }),
    );
  }

  return {
    pushQueued: 0,
    emailQueued,
    demoSimulated: false,
  };
}
