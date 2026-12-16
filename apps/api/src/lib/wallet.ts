import { createPrivateKey, randomUUID, sign, X509Certificate } from 'node:crypto';
import { PKPass } from 'passkit-generator';
import { z } from 'zod';

const google = z.object({
  email: z.string().email().endsWith('.gserviceaccount.com'),
  classId: z.string().regex(/^\d+\.[\w.-]+$/),
  key: z.string().min(1),
});
const apple = z.object({
  passType: z.string().regex(/^pass\.[\w.-]+$/),
  team: z.string().regex(/^[A-Z0-9]{10}$/),
  signerCert: z.string(), signerKey: z.string(), wwdr: z.string(),
  icon: z.string(), icon2x: z.string(),
});
function configured<T>(raw: string | undefined, parse: (value: unknown) => T) {
  if (!raw) return;
  try { return parse(JSON.parse(raw)); } catch { return; }
}

export function walletIssuers(env: NodeJS.ProcessEnv) {
  return {
    google: configured(env.WALLET_GOOGLE_JSON, value => {
      const issuer = google.parse(value);
      const key = createPrivateKey(issuer.key);
      if (key.asymmetricKeyType !== 'rsa' || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) return;
      return { ...issuer, key };
    }),
    apple: configured(env.WALLET_APPLE_JSON, value => {
      const issuer = apple.parse(value);
      const cert = new X509Certificate(issuer.signerCert);
      const intermediate = new X509Certificate(issuer.wwdr);
      for (const c of [cert, intermediate]) {
        if (Date.parse(c.validTo) <= Date.now() || Date.parse(c.validFrom) > Date.now()) return;
      }
      if (!cert.checkPrivateKey(createPrivateKey(issuer.signerKey)) || !cert.verify(intermediate.publicKey)) return;
      const subject = cert.subject.split('\n');
      if (!subject.includes('UID=' + issuer.passType) || !subject.includes('OU=' + issuer.team)) return;
      for (const icon of [issuer.icon, issuer.icon2x]) {
        if (!icon.startsWith('iVBORw0KGgo')) return;
      }
      return issuer;
    }),
  };
}

type Issuers = ReturnType<typeof walletIssuers>;
type Listing = { title: string; slug: string; starts_at: Date; ends_at: Date | null; timezone: string };
const localized = (value: string) => ({ defaultValue: { language: 'en', value } });
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const details = (e: Listing, origin: string) => origin + '/events/' + encodeURIComponent(e.slug);

// Generic reminders only. No ticket, barcode, member identifier or attendance state.
export function googleSave(issuer: NonNullable<Issuers['google']>, e: Listing, origin: string) {
  const object = {
    id: issuer.classId.split('.')[0] + '.' + randomUUID(), classId: issuer.classId, state: 'ACTIVE',
    cardTitle: localized('OpenPride'), header: localized(e.title.slice(0, 100)),
    subheader: localized(e.starts_at.toLocaleString('en-GB', { timeZone: e.timezone }) + ' ' + e.timezone),
    linksModuleData: { uris: [{ uri: details(e, origin), description: 'OpenPride' }] },
    ...(e.ends_at && { validTimeInterval: { end: { date: e.ends_at.toISOString() } } }),
  };
  const payload = {
    iss: issuer.email, aud: 'google', typ: 'savetowallet', origins: [new URL(origin).host],
    iat: Math.floor(Date.now() / 1000), payload: { genericObjects: [object] },
  };
  const body = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + encode(payload);
  return 'https://pay.google.com/gp/v/save/' + body + '.' + sign('RSA-SHA256', Buffer.from(body), issuer.key).toString('base64url');
}

export function applePass(issuer: NonNullable<Issuers['apple']>, e: Listing, origin: string) {
  const pass = new PKPass({
    'icon.png': Buffer.from(issuer.icon, 'base64'),
    'icon@2x.png': Buffer.from(issuer.icon2x, 'base64'),
  }, { signerCert: issuer.signerCert, signerKey: issuer.signerKey, wwdr: issuer.wwdr }, {
    passTypeIdentifier: issuer.passType, teamIdentifier: issuer.team, serialNumber: randomUUID(),
    organizationName: 'OpenPride', description: e.title, logoText: 'OpenPride',
  });
  pass.type = 'generic';
  pass.primaryFields.push({ key: 'event', value: e.title });
  pass.secondaryFields.push({ key: 'start', value: e.starts_at.toISOString(), dateStyle: 'PKDateStyleMedium', timeStyle: 'PKDateStyleShort' });
  pass.backFields.push({ key: 'link', label: 'OpenPride', value: details(e, origin) });
  if (e.ends_at) pass.setExpirationDate(e.ends_at);
  return pass.getAsBuffer();
}
