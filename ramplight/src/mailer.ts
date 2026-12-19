import { config } from './config.ts';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

/** Messages "sent" without a provider configured (development and tests). */
export const outbox: Mail[] = [];

export async function sendMail(mail: Mail): Promise<void> {
  if (!config.resendApiKey) {
    outbox.push(mail);
    if (outbox.length > 200) outbox.shift();
    if (config.env !== 'test') console.log(`[mail:dev] to=${mail.to} subject=${JSON.stringify(mail.subject)}\n${mail.text}\n`);
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${config.resendApiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: config.mailFrom, to: [mail.to], subject: mail.subject, text: mail.text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Email provider answered ${res.status}`);
}
