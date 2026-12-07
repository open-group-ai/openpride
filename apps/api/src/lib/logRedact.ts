/** Request URLs as written to logs: path only (query strings can carry shared event links, reset or unsubscribe
 * tokens), with capability tokens in known path positions replaced by `[redacted]`. Keep in sync with
 * deploy/nginx/20-openpride-log-format.conf. */
const TOKEN_PATHS = [
  /^(\/api\/v1\/calendar\/)[^/]+/,
  /^(\/api\/v1\/captures\/resume\/)[^/]+/,
  /^(\/api\/v1\/plan-invites\/)[^/]+/,
  /^(\/api\/v1\/passport\/shared\/)[^/]+/,
  /^((?:\/(?:en|pt|es))?\/capture\/r\/)[^/]+/,
  /^((?:\/(?:en|pt|es))?\/plan-invites\/)[^/]+/,
  /^((?:\/(?:en|pt|es))?\/plans\/join\/)[^/]+/,
  /^((?:\/(?:en|pt|es))?\/passport\/shared\/)[^/]+/,
];
export function logUrl(raw: unknown): string {
  let path = String(raw ?? '');
  const cut = path.search(/[?#]/);
  const hadQuery = cut >= 0;
  if (hadQuery) path = path.slice(0, cut);
  for (const re of TOKEN_PATHS) path = path.replace(re, '$1[redacted]');
  return hadQuery ? `${path}?[omitted]` : path;
}
