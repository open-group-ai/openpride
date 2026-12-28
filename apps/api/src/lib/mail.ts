import nodemailer from 'nodemailer';
import { t } from '@openpride/shared';
import { config } from '../config.ts';
import { pool } from '../db.ts';
import { mailHtml, mailText, type MailPage } from './mailPage.ts';

export const mailEnabled = () => !!config.mail.smtpUrl;
const transport = config.mail.smtpUrl ? nodemailer.createTransport(config.mail.smtpUrl) : null;

/** `stop` is the address that ends a repeated email. Messages queued before the designed emails have no `html`. */
export interface Mail { subject: string; text: string; html?: string; stop?: string }

/** Queue mail through the transactional outbox; the worker delivers it with retries. */
export async function queueMail(to: string, { subject, text, html, stop }: Mail) {
  await pool.query(`INSERT INTO outbox(topic, payload) VALUES ('mail.send', $1)`, [{ to, subject, text, html, stop }]);
}
export function envelope(p: Mail & { to: string }) {
  return { from: config.mail.from, to: p.to, subject: p.subject, text: p.text, ...(p.html && { html: p.html }),
    // RFC 8058: the mail app shows its own unsubscribe button and sends the request itself.
    ...(p.stop && { headers: { 'List-Unsubscribe': `<${p.stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }) };
}
export async function deliverMail(p: Mail & { to: string }) {
  if (!transport) throw new Error('mail_not_configured');
  await transport.sendMail(envelope(p));
}

export const compose = (page: MailPage): Mail => ({ subject: page.subject, text: mailText(page), html: mailHtml(page) });

/** The emails with one button: `join`, `magic` and `reset`. The texts are under `mail` in the shared catalogues. */
export function template(kind: 'join' | 'magic' | 'reset', locale: string | null | undefined, url: string): Mail {
  const say = (key: string, vars?: Record<string, number>) => t(locale ?? '', `mail.${key}`, vars);
  const note = say('once', { n: kind === 'reset' ? 30 : 20 });
  return compose({
    lang: locale || 'pt-PT', subject: say(`${kind}.subject`), peek: note, title: say(`${kind}.title`), line: kind === 'join' ? say('join.line') : undefined,
    button: { label: say(`${kind}.button`), url }, note, foot: say(kind === 'reset' ? 'notYouReset' : 'notYou'),
  });
}
