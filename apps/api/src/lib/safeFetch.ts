import { lookup as dnsLookup } from 'node:dns';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';

/** True only for globally routable unicast addresses (blocks loopback, private, link-local, CGNAT, ULA, multicast, metadata). */
export function isPublicAddress(addr: string): boolean {
  const v = isIP(addr);
  if (v === 4) {
    const [a, b, c] = addr.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && (b === 168 || (b === 0))) return false;
    if ((a === 192 && b === 88 && c === 99) || (a === 203 && b === 0 && c === 113)) return false;
    if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
    return true;
  }
  if (v === 6) {
    // Only global unicast, excluding special assignments, documentation and transition ranges.
    const [prefix, subnet] = addr.split(':').map(part => parseInt(part || '0', 16));
    return prefix >= 0x2000 && prefix < 0x4000 && prefix !== 0x2002 &&
      !(prefix === 0x2001 && (subnet < 0x200 || subnet === 0xdb8)) &&
      !(prefix === 0x3fff && subnet < 0x1000);
  }
  return false;
}

/** DNS lookup that refuses non-public addresses at connect time (also defeats DNS rebinding). */
export function guardedLookup(hostname: string, options: any, cb: any) {
  dnsLookup(hostname, { ...options, all: true }, (err, addrs: any) => {
    if (err) return cb(err);
    const list = (Array.isArray(addrs) ? addrs : [{ address: addrs, family: options?.family ?? 4 }]) as { address: string; family: number }[];
    const ok = list.filter((a) => isPublicAddress(a.address));
    if (!ok.length || ok.length !== list.length) return cb(Object.assign(new Error('blocked_address'), { code: 'EBLOCKED' }));
    if (options?.all) return cb(null, ok);
    cb(null, ok[0].address, ok[0].family);
  });
}

/** GET a public http(s) URL as text with SSRF protection, size/time limits and validated redirects. */
export async function safeGetText(raw: string, opts: { timeoutMs?: number; maxBytes?: number; maxRedirects?: number; accept?: string; httpsOnly?: boolean; allowUrl?: (url: string) => boolean; onBlocked?: () => never;
  /** Bearer credential for an authorized provider API. Sent only to the first URL's host and never across a redirect. */
  ifNoneMatch?: string; bearer?: string } = {}): Promise<{ status: number; contentType: string; body: string; etag?: string; retryAfter?: string | null } | null> {
  const { timeoutMs = 8000, maxBytes = 400_000, maxRedirects = 3 } = opts;
  let current = raw;
  const origin = (() => { try { return new URL(raw).host; } catch { return null; } })();
  for (let hop = 0; hop <= maxRedirects; hop++) {
    let u: URL;
    try { u = new URL(current); } catch { return null; }
    if (opts.allowUrl && !opts.allowUrl(u.toString())) return opts.onBlocked?.() ?? null;
    if (u.protocol !== 'https:' && (opts.httpsOnly || u.protocol !== 'http:')) return null;
    // Policy hook (e.g. the meeting-link policy) re-checked on the first URL and on EVERY redirect target, before the request.
    if (u.username || u.password) return null;
    if (isIP(u.hostname.replace(/^\[|\]$/g, '')) && !isPublicAddress(u.hostname.replace(/^\[|\]$/g, ''))) return null;
    const auth = opts.bearer && hop === 0 && u.host === origin ? { authorization: `Bearer ${opts.bearer}` } : {};
    const conditional = hop === 0 && opts.ifNoneMatch && /^(?:W\/)?"[!#-~]{1,200}"$/.test(opts.ifNoneMatch)
      ? { 'if-none-match': opts.ifNoneMatch } : {};
    const res = await new Promise<{ status: number; location?: string; contentType: string; body: string; etag?: string; retryAfter?: string | null } | null>((resolve, reject) => {
      const req = (u.protocol === 'https:' ? httpsRequest : httpRequest)(u, {
        method: 'GET', lookup: guardedLookup as any, timeout: timeoutMs,
        headers: { 'user-agent': 'OpenPrideBot/1.0 (+https://openpride.run)', accept: opts.accept ?? 'text/html,text/plain;q=0.9,*/*;q=0.1', ...auth, ...conditional },
      }, (r) => {
        const status = r.statusCode ?? 0;
        if (status >= 300 && status < 400 && r.headers.location) { r.resume(); return resolve({ status, location: r.headers.location, contentType: '', body: '' }); }
        let size = 0; let truncated = false; const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => { size += c.length; if (size > maxBytes) { truncated = true; r.destroy(); return; } chunks.push(c); });
        // A partial body (over the size limit, aborted or timed out mid-stream) is rejected, never parsed.
        r.on('close', () => resolve(truncated || !r.complete ? null : { status, contentType: String(r.headers['content-type'] ?? ''), body: Buffer.concat(chunks).toString('utf8'),
          etag: r.headers.etag, retryAfter: typeof r.headers['retry-after'] === 'string' ? r.headers['retry-after'] : null }));
        r.on('error', () => resolve(null));
      });
      req.on('timeout', () => req.destroy());
      req.on('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'EBLOCKED' && opts.onBlocked) {
          try { opts.onBlocked(); } catch (e) { reject(e); return; }
        }
        resolve(null);
      });
      req.end();
    });
    if (!res) return null;
    if (res.location) { current = new URL(res.location, u).toString(); continue; }
    return { status: res.status, contentType: res.contentType, body: res.body, etag: hop === 0 ? res.etag : undefined, retryAfter: res.retryAfter ?? null };
  }
  return null;
}

/** Remove script/style blocks and tags to get plain text (output is text only, never rendered as HTML). */
export function htmlToText(html: string): string {
  let out = '';
  let i = 0;
  const lower = html.toLowerCase();
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt === -1) { out += html.slice(i); break; }
    out += html.slice(i, lt) + ' ';
    for (const tag of ['script', 'style']) {
      if (lower.startsWith('<' + tag, lt)) {
        const end = lower.indexOf('</' + tag, lt);
        i = end === -1 ? html.length : end;
        break;
      }
    }
    if (i > lt) { const gt = html.indexOf('>', i); i = gt === -1 ? html.length : gt + 1; continue; }
    const gt = html.indexOf('>', lt);
    i = gt === -1 ? html.length : gt + 1;
  }
  return out.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}
