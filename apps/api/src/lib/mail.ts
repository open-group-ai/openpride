import nodemailer from 'nodemailer';
import { config } from '../config.ts';
import { pool } from '../db.ts';

export const mailEnabled = () => !!config.mail.smtpUrl;
const transport = config.mail.smtpUrl ? nodemailer.createTransport(config.mail.smtpUrl) : null;

/** Queue mail through the transactional outbox; the worker delivers it with retries. */
export async function queueMail(to: string, subject: string, text: string) {
  await pool.query(`INSERT INTO outbox(topic, payload) VALUES ('mail.send', $1)`, [{ to, subject, text }]);
}
export async function deliverMail(p: { to: string; subject: string; text: string }) {
  if (!transport) throw new Error('mail_not_configured');
  await transport.sendMail({ from: config.mail.from, to: p.to, subject: p.subject, text: p.text });
}

const T = {
  join: {
    'pt-PT': ['Crie a sua conta OpenPride', 'Confirme o seu email e escolha um nome. A ligação é válida por 20 minutos e só pode ser usada uma vez.\n\n{url}\n\nSe não pediu este email, ignore-o.'],
    es: ['Crea tu cuenta de OpenPride', 'Confirma tu correo y elige un nombre. El enlace dura 20 minutos y solo se puede usar una vez.\n\n{url}\n\nSi no lo solicitaste, ignora este correo.'],
    en: ['Create your OpenPride account', 'Confirm your email and choose a name. This link works once and expires in 20 minutes.\n\n{url}\n\nIf you did not request this, ignore this email.'],
  },
  magic: {
    'pt-PT': ['O seu link de acesso ao OpenPride', 'Use este link para entrar no OpenPride. Expira em 20 minutos e só pode ser usado uma vez.\n\n{url}\n\nSe não pediu este email, pode ignorá-lo.'],
    es: ['Tu enlace de acceso a OpenPride', 'Usa este enlace para entrar en OpenPride. Caduca en 20 minutos y solo puede usarse una vez.\n\n{url}\n\nSi no lo solicitaste, ignora este correo.'],
    en: ['Your OpenPride sign-in link', 'Use this link to sign in to OpenPride. It expires in 20 minutes and can be used once.\n\n{url}\n\nIf you did not request it, you can ignore this email.'],
  },
  reset: {
    'pt-PT': ['Redefinir a palavra-passe do OpenPride', 'Use este link para definir uma nova palavra-passe. Expira em 30 minutos.\n\n{url}\n\nSe não pediu, ignore este email.'],
    es: ['Restablecer la contraseña de OpenPride', 'Usa este enlace para definir una nueva contraseña. Caduca en 30 minutos.\n\n{url}\n\nSi no lo solicitaste, ignora este correo.'],
    en: ['Reset your OpenPride password', 'Use this link to set a new password. It expires in 30 minutes.\n\n{url}\n\nIf you did not request it, ignore this email.'],
  },
} as const;
export function template(kind: keyof typeof T, locale: string, url: string) {
  const l = (locale?.startsWith('pt') ? 'pt-PT' : locale?.startsWith('es') ? 'es' : 'en') as 'pt-PT' | 'es' | 'en';
  const [subject, body] = T[kind][l];
  return { subject, text: body.replace('{url}', url) };
}
