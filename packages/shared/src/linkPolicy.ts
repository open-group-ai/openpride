/**
 * Meeting-link policy v1 (OP-EVO-2026-12-09-03 §2.1). Shared by the API, web, native apps and the MV3 extension
 * (native and MV3 port the same rules and run the same vectors from `linkPolicy.vectors.json`).
 *
 * OpenPride links to the public page about an event. It never accepts, fetches, stores or shares the link that opens
 * a private room (a Meet/Zoom/Teams join link, an invitation, a passcode). Classification is purely lexical: no
 * request is ever made to the meeting host, and ambiguous conference URLs are refused rather than guessed.
 */
export const LINK_POLICY_VERSION = 2;

export type LinkClass =
  /** An ordinary public page (organizer site, listing, ticketing page). */
  | 'public_listing'
  /** A conference provider's public registration page (e.g. a Zoom webinar registration form). */
  | 'public_registration'
  /** Opens a private room or carries a credential: refused everywhere. */
  | 'private_access'
  /** A conference or shortener URL we cannot prove is public: refused with a local correction. */
  | 'ambiguous'
  | 'invalid';

export type LinkVerdict = { class: LinkClass; reason: LinkReason | null };
export type LinkReason =
  | 'meeting_link' | 'meeting_passcode' | 'credential' | 'userinfo' | 'alternate_port' | 'shortener' | 'conference_host'
  | 'nested_meeting_link' | 'not_https' | 'invalid_url'
  /** v2: IP literal, loopback/private/link-local/reserved name, single-label host, or an OpenPride non-production host. */
  | 'non_public_host';

/** Stable user-facing hint returned with every refusal. */
export const MEETING_LINK_HINT = 'Use the public event page';

const SECRET_PARAM = /^(token|access_token|id_token|refresh_token|auth|authorization|key|api_key|apikey|password|passwd|pwd|pass|passcode|secret|client_secret|sig|signature|x-amz-signature|x-amz-credential|x-goog-signature|session|sessionid|session_id|sid|jwt|code|otp|magic|invite|invite_token|invitecode|login_token|reset_token|tk|uname)$/i;

/** Host suffixes (matched on label boundaries) and the paths that open a room or a public registration form. */
type Provider = { hosts: string[]; join: RegExp; register?: RegExp };
const PROVIDERS: Provider[] = [
  { hosts: ['meet.google.com'], join: /^\/(?!$)/ },
  { hosts: ['zoom.us', 'zoom.com', 'zoomgov.com', 'zoom.com.cn'], join: /^\/(j|w|s|wc|my|join|launch|meeting\/(?!register)|webinar\/(?!register))/i,
    register: /^\/(meeting|webinar)\/register\/[\w-]+\/?$/i },
  { hosts: ['teams.microsoft.com', 'teams.live.com', 'teams.microsoft.us', 'gov.teams.microsoft.us'], join: /^\/(l\/meetup-join|meet|_#?\/l\/meetup-join|v2\/\?meetingjoin|dl\/launcher)/i },
  { hosts: ['webex.com', 'webex.com.cn'], join: /^\/(meet|join|wbxmjs|webappng\/sites\/[^/]+\/meeting|[^/]+\/j\.php|[^/]+\/k2\/j\.php)/i,
    register: /^\/[^/]+\/(onstage\/)?g\.php$|^\/weblink\/register\//i },
  { hosts: ['meet.jit.si', '8x8.vc'], join: /^\/(?!$)/ },
  { hosts: ['whereby.com'], join: /^\/(?!$|information|pricing|blog|user|login)[\w-]+/i },
  { hosts: ['gotomeeting.com', 'gotomeet.me', 'goto.com', 'gotowebinar.com'], join: /^\/(join|meet|[\w-]+$)/i, register: /^\/register\/\d+/i },
  { hosts: ['bluejeans.com'], join: /^\/(?!$)\d|^\/(m|s)\//i },
  { hosts: ['chime.aws'], join: /^\/\d/ },
  { hosts: ['join.skype.com'], join: /^\/(?!$)/ },
  { hosts: ['discord.gg'], join: /^\/(?!$)/ },
  { hosts: ['discord.com', 'discordapp.com'], join: /^\/invite\//i },
  { hosts: ['meet.lync.com'], join: /^\/(?!$)/ },
  { hosts: ['facetime.apple.com'], join: /^\/join/i },
  { hosts: ['signal.group'], join: /^\/(?!$)/ },
  { hosts: ['chat.whatsapp.com', 'call.whatsapp.com'], join: /^\/(?!$)/ },
  { hosts: ['t.me', 'telegram.me'], join: /^\/(\+|joinchat)/i },
  { hosts: ['livestorm.co'], join: /^\/p\/[^/]+\/live/i, register: /^\/p\/[^/]+\/?(form)?$/i },
  { hosts: ['hopin.com', 'app.hopin.com'], join: /^\/events\/[^/]+\/(reception|stage|sessions|expo)/i },
  { hosts: ['meeting.zoho.com', 'meeting.zoho.eu', 'meeting.zoho.in'], join: /^\/(?!$)/ },
];
/** URL shorteners hide the destination; we never resolve them, so they are refused. */
const SHORTENERS = ['bit.ly', 'bitly.com', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'buff.ly', 'rebrand.ly', 'is.gd', 'v.gd', 'cutt.ly', 'shorturl.at',
  'tiny.cc', 'lnkd.in', 'aka.ms', 's.id', 'rb.gy', 'bl.ink', 'short.io', 'shorte.st', 'trib.al', 'dlvr.it', 'fb.me', 'g.co', 'zoom.link', 'msteams.link'];
/** Hosts whose paths are all ambiguous conference surfaces unless listed above as register/join. */
const CONFERENCE_ROOTS = ['zoom.us', 'zoom.com', 'zoomgov.com', 'teams.microsoft.com', 'teams.live.com', 'webex.com', 'gotomeeting.com', 'goto.com', 'bluejeans.com', 'whereby.com', 'chime.aws'];

const onHost = (host: string, suffix: string) => host === suffix || host.endsWith('.' + suffix);
const providerFor = (host: string) => PROVIDERS.find((p) => p.hosts.some((h) => onHost(host, h)));

/** Markers of a pasted invitation or an embedded passcode in free text (titles, descriptions, locations). */
const PASSCODE_TEXT = /\b(pass ?code|passwor[dt]|pwd|meeting ?id|webinar ?id|access ?code|join ?code|dial[- ]?in|PIN|c[oó]digo de (acesso|acceso|reuni[aã]o|reuni[oó]n)|senha|contrase[ñn]a|id d[ae] reuni[aãoó]n?|kenncode|kennwort|mot de passe|code secret)(\s*[:#=]\s*[\w-]{3,}|\s+\d{4,})/i;
const MEETING_ID_TEXT = /\b(zoom|meet|teams|webex)\b[^.\n]{0,40}\b\d{3}[ -]?\d{3,4}[ -]?\d{3,5}\b/i;

/** Drop trailing sentence punctuation without a backtracking regex. */
function trimPunct(s: string): string { let e = s.length; while (e > 0 && '.,;:!?'.includes(s[e - 1])) e--; return s.slice(0, e); }

function decodeDeep(s: string): string {
  let cur = s;
  for (let i = 0; i < 3; i++) { let next: string; try { next = decodeURIComponent(cur); } catch { break; } if (next === cur) break; cur = next; }
  return cur;
}

/** Special-use and internal names (RFC 6761/6762/8375/7686 and common internal suffixes) never host a public event page. */
const RESERVED_SUFFIXES = ['localhost', 'localdomain', 'local', 'internal', 'intranet', 'lan', 'home', 'corp', 'home.arpa', 'test', 'invalid', 'example', 'onion', 'arpa'];
/** OpenPride's own non-production hosts: a staging link must never be stored, handed off or shown as a public page. */
const NON_PRODUCTION_HOSTS = ['dev.openpride.run', 'staging.openpride.run', 'qa.openpride.run'];

/** v2: true for hosts that cannot be a public web destination. WHATWG URL parsing has already normalised IPv4 spellings
 * (2130706433, 0x7f000001, 127.1 → 127.0.0.1), so any IP literal is caught here; event pages are never served from bare IPs. */
export function isNonPublicHost(hostname: string): boolean {
  const h = hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (!h || h.startsWith('localhost.') || h.split('.').some(label => !label || label.length > 63)) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(':')) return true; // IPv4 / IPv6 literal
  if (!h.includes('.')) return true; // single-label (intranet) host
  if (RESERVED_SUFFIXES.some((s) => onHost(h, s))) return true;
  if (NON_PRODUCTION_HOSTS.some((s) => onHost(h, s))) return true;
  return false;
}

/** Classify one URL string. Lexical only: nothing is fetched. */
export function classifyLink(input: unknown, depth = 0): LinkVerdict {
  if (typeof input !== 'string') return { class: 'invalid', reason: 'invalid_url' };
  const raw = input.trim();
  if (!raw || raw.length > 2048 || /\s/.test(raw)) return { class: 'invalid', reason: 'invalid_url' };
  let u: URL;
  try { u = new URL(raw); } catch { return { class: 'invalid', reason: 'invalid_url' }; }
  const scheme = u.protocol.toLowerCase();
  // App schemes that open a room directly (zoommtg:, msteams:, …) are private access links.
  if (/^(zoommtg|zoomus|msteams|webex|ciscowebex|facetime|skype|discord|bjn):$/.test(scheme)) return { class: 'private_access', reason: 'meeting_link' };
  if (scheme !== 'https:' && scheme !== 'http:') return { class: 'invalid', reason: 'invalid_url' };
  if (u.username || u.password) return { class: 'private_access', reason: 'userinfo' };
  const host = u.hostname.replace(/\.$/, '').toLowerCase();
  const path = decodeDeep(u.pathname);
  const provider = providerFor(host);
  if (provider) {
    if (!provider.register?.test(path) && (provider.join.test(path) || provider.join.test(decodeDeep(u.pathname + u.hash.replace(/^#/, ''))))) return { class: 'private_access', reason: 'meeting_link' };
  }
  if (hasSecret(u)) return { class: 'private_access', reason: 'credential' };
  if (u.port) return { class: 'private_access', reason: 'alternate_port' };
  // Nested links (redirect wrappers such as ?url= / ?q= / ?u=, encoded paths): classify what they point to.
  if (depth < 2) {
    const candidates: string[] = [];
    for (const v of u.searchParams.values()) candidates.push(v);
    if (u.hash) candidates.push(u.hash.slice(1));
    const decodedPath = decodeDeep(u.pathname + u.search + u.hash);
    for (const m of decodedPath.matchAll(/(https?:\/\/[^\s"'<>]+|(?:zoommtg|msteams):[^\s"'<>]+)/gi)) candidates.push(m[1]);
    for (const c of candidates) {
      const d = decodeDeep(c);
      if (/^(https?|zoommtg|msteams):/i.test(d)) {
        const v = classifyLink(d, depth + 1);
        if (v.class === 'invalid') return v;
        if (v.class === 'private_access' || v.class === 'ambiguous') return { class: v.class, reason: 'nested_meeting_link' };
      }
      if (PASSCODE_TEXT.test(d) && /\b(zoom|meet|teams|webex|reuni|meeting)/i.test(d)) return { class: 'private_access', reason: 'meeting_passcode' };
    }
  }
  if (provider?.register?.test(path) && scheme === 'https:') return { class: 'public_registration', reason: null };
  if (SHORTENERS.some((h) => onHost(host, h))) return { class: 'ambiguous', reason: 'shortener' };
  if (provider || CONFERENCE_ROOTS.some((h) => onHost(host, h))) {
    // A provider's marketing root is harmless but never an event page; anything else on a conference host is unproven.
    return { class: 'ambiguous', reason: 'conference_host' };
  }
  if (isNonPublicHost(host)) return { class: 'invalid', reason: 'non_public_host' };
  if (scheme !== 'https:') return { class: 'invalid', reason: 'not_https' };
  return { class: 'public_listing', reason: null };
}

function hasSecret(u: URL): boolean {
  for (const k of u.searchParams.keys()) if (SECRET_PARAM.test(k)) return true;
  if (u.hash) {
    const frag = u.hash.slice(1);
    for (const part of frag.split(/[&;?#]/)) { const k = part.split('=')[0]; if (part.includes('=') && SECRET_PARAM.test(k)) return true; }
  }
  return false;
}

/** True when a URL may be used as a public listing or public registration action. */
export function containsUnsafeLink(text: string): boolean {
  for (const [url] of text.matchAll(/https?:\/\/[^\s"'<>)]+/gi)) {
    if (!isPublicLink(trimPunct(url))) return true;
  }
  return false;
}

export const isPublicLink = (url: unknown) => { const c = classifyLink(url).class; return c === 'public_listing' || c === 'public_registration'; };

/**
 * Scan free text (a pasted invitation, an ICS DESCRIPTION/LOCATION, a title) for private-access material.
 * Returns the reason, never the offending value, so callers can hold the record without echoing it.
 */
export function findPrivateAccess(text: unknown): LinkReason | null {
  if (typeof text !== 'string' || !text) return null;
  const s = text.slice(0, 20_000);
  for (const m of s.matchAll(/((?:https?|zoommtg|zoomus|msteams|webex|facetime|discord):\/\/?[^\s"'<>)\]]+)/gi)) {
    const v = classifyLink(trimPunct(m[1]));
    if (v.class === 'private_access' || v.class === 'ambiguous') return v.reason ?? 'meeting_link';
  }
  // Bare provider room paths without a scheme ("meet.google.com/abc-defg-hij", "zoom.us/j/123").
  for (const m of s.matchAll(/(?:^|[\s(<"'])((?:[a-z0-9-]+\.)*(?:meet\.google\.com|zoom\.us|zoom\.com|teams\.microsoft\.com|teams\.live\.com|webex\.com|meet\.jit\.si|whereby\.com|discord\.gg)\/[^\s"'<>)\]]+)/gi)) {
    const v = classifyLink('https://' + trimPunct(m[1]));
    if (v.class === 'private_access' || v.class === 'ambiguous') return 'meeting_link';
  }
  if (PASSCODE_TEXT.test(s)) return 'meeting_passcode';
  if (MEETING_ID_TEXT.test(s)) return 'meeting_passcode';
  return null;
}

/** Remove private-access URLs and passcode lines from free text. Returns the cleaned text and whether anything was removed. */
export function scrubPrivateAccess(text: string): { text: string; removed: boolean } {
  let removed = false;
  let out = text.replace(/((?:https?|zoommtg|zoomus|msteams|webex|facetime|discord):\/\/?[^\s"'<>)\]]+)/gi, (m) => {
    const v = classifyLink(trimPunct(m));
    if (v.class === 'private_access' || v.class === 'ambiguous') { removed = true; return ''; }
    return m;
  });
  out = out.replace(/(?:^|(?<=[\s(<"']))(?:[a-z0-9-]+\.)*(?:meet\.google\.com|zoom\.us|zoom\.com|teams\.microsoft\.com|teams\.live\.com|webex\.com|meet\.jit\.si|whereby\.com|discord\.gg)\/[^\s"'<>)\]]+/gi, () => { removed = true; return ''; });
  out = out.split(/\r?\n/).filter((line) => { if (PASSCODE_TEXT.test(line) || MEETING_ID_TEXT.test(line)) { removed = true; return false; } return true; }).join('\n');
  return { text: out.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim(), removed };
}
