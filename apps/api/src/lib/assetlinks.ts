import { z } from 'zod';

const fingerprint = z.string().regex(/^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/i);
const links = z.array(z.object({
  relation: z.tuple([z.literal('delegate_permission/common.handle_all_urls')]),
  target: z.object({
    namespace: z.literal('android_app'),
    package_name: z.enum(['run.openpride.app', 'run.openpride.app.staging']),
    sha256_cert_fingerprints: z.array(fingerprint).min(1).max(4),
  }).strict(),
}).strict()).length(1);

/** Supply only verified distribution certificates for this environment. Never derive them from an upload key. */
export function assetLinksDocument(raw: string | undefined, production: boolean) {
  if (!raw) return null;
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return null; }
  const result = links.safeParse(value);
  const expected = production ? 'run.openpride.app' : 'run.openpride.app.staging';
  return result.success && result.data[0].target.package_name === expected ? result.data : null;
}
