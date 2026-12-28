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

export function buildServiceReminderEmailHtml(input: {
  serviceTitle: string;
  serviceDate: string;
  startTime: string;
  location: string;
  message?: string | null;
}): string {
  const safeMsg = input.message
    ? `<p style="color:#d4d4d8;font-size:14px;line-height:1.5;">${input.message}</p>`
    : '';
  return `<!doctype html>
<html>
  <body style="background:#121214;color:#f4f4f6;font-family:Inter,system-ui,sans-serif;padding:24px;">
    <div style="max-width:520px;margin:0 auto;background:#1a1a1e;border:1px solid #2b2b31;border-radius:12px;padding:24px;">
      <p style="color:#fbb03b;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;margin:0 0 8px;">
        TACC Worship &amp; Services (PAW)
      </p>
      <h1 style="margin:0 0 8px;font-size:20px;color:#f4f4f6;">${input.serviceTitle}</h1>
      <p style="margin:0 0 16px;font-size:13px;color:#a1a1aa;">
        ${input.serviceDate} &middot; ${input.startTime} &middot; ${input.location}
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

  // Live Resend email dispatch when API key is configured outside Demo Mode
  if (emailRecipients.length > 0) {
    const fromEmail = process.env.RESEND_FROM_EMAIL?.trim() || 'noreply@tacc.local';
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${resendKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: emailRecipients.map((r) => r.email),
        subject: input.title,
        html: input.emailHtml,
      }),
    }).catch(() => undefined);
  }

  return {
    pushQueued: pushRecipients.length,
    emailQueued: emailRecipients.length,
    demoSimulated: false,
  };
}
