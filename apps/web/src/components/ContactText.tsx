import { Fragment } from 'react';
import { useApp } from '../lib/app';

// QA-20261209-OP-WEB-010: phone numbers and emails in free-text contact fields become explicit links with readable labels.
// A tel: link only offers the call; nothing dials automatically.
const TOKEN = /([\w.+-]+@[\w-]+(?:\.[\w-]+)+)|(\+?(?:\(\d{1,4}\)\s?)?\d+(?:[ .-]\d+)*)/g;

export function telHref(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, '');
  const n = digits.replace(/\+/g, '').length;
  return n >= 9 && n <= 15 && !/\+/.test(digits.slice(1)) ? `tel:${digits}` : null;
}

export function ContactText({ text }: { text: string }) {
  const { t } = useApp();
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    const [tok, email, phone] = m; const at = m.index ?? 0;
    const href = email ? `mailto:${email}` : phone ? telHref(phone) : null;
    if (!href) continue;
    if (at > last) out.push(text.slice(last, at));
    const shown = tok.trim();
    out.push(<a key={at} href={href} className="link whitespace-nowrap" aria-label={email ? t('common.emailAddress', { n: shown }) : t('common.callNumber', { n: shown })}>{shown}</a>);
    last = at + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out.map((x, i) => <Fragment key={i}>{x}</Fragment>)}</>;
}
