import { config } from '../config.ts';

/**
 * How an OpenPride email looks: the logo, one title, one button. Tables and inline styles, because mail apps drop the rest.
 * The only picture is our own logo. An event photo would come from the organiser's site and tell it who opened the email.
 */

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const FONT = `font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;`;
// The dark colours of the website. Mail apps without dark mode never see them.
const STYLE = `:root{color-scheme:light dark;supported-color-schemes:light dark}
@media (prefers-color-scheme:dark){.bg{background:#0e0f12!important}.card{background:#15171c!important;border-color:#2a2e36!important}.ink{color:#f4f5f7!important}.sub{color:#a3acb6!important}.main{background:#c4b5fd!important;color:#1a0b3d!important}.tile{background:#221a3a!important}.tint{color:#c4b5fd!important}.row{border-color:#2a2e36!important}}`;
const FLAG = ['#e40303', '#ff8c00', '#ffed00', '#008026', '#24408e', '#732982'];

export interface MailEvent { day: string; weekday: string; month: string; title: string; line: string; url: string }
export interface MailPage {
  lang: string; subject: string;
  /** Shown beside the subject in the inbox, also on a locked phone. Never put a name or an event title here. */
  peek: string;
  title: string; line?: string;
  events?: MailEvent[];
  button: { label: string; url: string };
  note?: string; foot?: string;
  links?: { label: string; url: string }[];
}

const eventRow = (e: MailEvent, first: boolean) => `<tr><td class="row" style="padding:14px 0;${first ? '' : 'border-top:1px solid #e8ebee;'}"><a href="${esc(e.url)}" style="text-decoration:none;display:block"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="tile" width="60" align="center" valign="middle" bgcolor="#f3efff" style="width:60px;padding:9px 0;border-radius:14px;background:#f3efff;${FONT}"><div class="tint" style="font-size:12px;line-height:15px;font-weight:600;color:#5b21b6">${esc(e.weekday)}</div><div class="ink" style="font-size:22px;line-height:26px;font-weight:800;color:#0a0a0a">${esc(e.day)}</div><div class="sub" style="font-size:12px;line-height:15px;color:#56616c">${esc(e.month)}</div></td>
<td valign="middle" style="padding-left:16px;${FONT}"><div class="ink" style="font-size:17px;line-height:23px;font-weight:700;color:#0a0a0a">${esc(e.title)}</div>${e.line ? `<div class="sub" style="padding-top:3px;font-size:15px;line-height:21px;color:#56616c">${esc(e.line)}</div>` : ''}</td>
</tr></table></a></td></tr>`;

export function mailHtml(m: MailPage) {
  return `<!doctype html>
<html lang="${esc(m.lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(m.subject)}</title><style>${STYLE}</style></head>
<body class="bg" style="margin:0;padding:0;background:#f6f6f6;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${esc(m.peek)}${'&#8199;&#847; '.repeat(60)}</div>
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f6f6" style="background:#f6f6f6"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px">
<tr><td class="card" bgcolor="#ffffff" style="padding:28px;background:#ffffff;border:1px solid #e8ebee;border-radius:24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="40"><img src="${esc(config.publicUrl)}/icon-192.png" width="40" height="40" alt="" style="display:block;border:0;border-radius:10px"></td><td class="ink" style="padding-left:12px;font-size:18px;font-weight:800;color:#0a0a0a;${FONT}">OpenPride</td></tr></table></td></tr>
<tr><td style="padding-top:22px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${FLAG.map((c) => `<td height="4" bgcolor="${c}" style="height:4px;line-height:4px;font-size:0;background:${c}">&nbsp;</td>`).join('')}</tr></table></td></tr>
<tr><td style="padding-top:26px;${FONT}"><h1 class="ink" style="margin:0;font-size:27px;line-height:33px;font-weight:800;letter-spacing:-0.4px;color:#0a0a0a">${esc(m.title)}</h1>${m.line ? `<p class="sub" style="margin:10px 0 0;font-size:17px;line-height:25px;color:#56616c">${esc(m.line)}</p>` : ''}</td></tr>
${m.events?.length ? `<tr><td style="padding-top:12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${m.events.map((e, i) => eventRow(e, !i)).join('')}</table></td></tr>` : ''}
<tr><td style="padding-top:${m.events?.length ? 14 : 24}px"><a class="main" href="${esc(m.button.url)}" style="display:block;padding:15px 20px;border-radius:14px;background:#5b21b6;color:#ffffff;font-size:17px;line-height:22px;font-weight:700;text-align:center;text-decoration:none;${FONT}">${esc(m.button.label)}</a></td></tr>
${m.note ? `<tr><td class="sub" align="center" style="padding-top:14px;font-size:15px;line-height:21px;color:#56616c;${FONT}">${esc(m.note)}</td></tr>` : ''}
</table></td></tr>
${m.foot || m.links ? `<tr><td class="sub" align="center" style="padding:20px 16px 0;font-size:14px;line-height:22px;color:#56616c;${FONT}">${m.foot ? esc(m.foot) : ''}${m.links ? m.links.map((l) => `<a class="sub" href="${esc(l.url)}" style="display:inline-block;padding:8px 10px;color:#56616c;text-decoration:underline">${esc(l.label)}</a>`).join(' ') : ''}</td></tr>` : ''}
</table></td></tr></table></body></html>`;
}

/** The same email for apps and readers that show text only. */
export function mailText(m: MailPage) {
  return [
    m.title, m.line,
    ...(m.events ?? []).map((e) => `${e.title}\n${e.weekday} ${e.day} ${e.month}${e.line ? ` · ${e.line}` : ''}\n${e.url}`),
    `${m.button.label}:\n${m.button.url}`, m.note, m.foot,
    ...(m.links ?? []).map((l) => `${l.label}: ${l.url}`),
  ].filter(Boolean).join('\n\n');
}
