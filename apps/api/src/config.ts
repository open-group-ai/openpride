import { readFileSync } from 'node:fs';

function readToken(path: string | undefined): string | null {
  if (!path) return null;
  try { return readFileSync(path, 'utf8').trim() || null; } catch { return null; }
}

const env = process.env;
export const config = {
  pauseMetro: env.PAUSE_METRO === '1',
  pauseExpansion: env.PAUSE_CALENDAR_EXPANSION === '1',
  pauseImports: env.PAUSE_SOURCE_IMPORTS === '1',
  pauseSeriesAlerts: env.PAUSE_SERIES_ALERTS === '1',
  env: (env.OPENPRIDE_ENV ?? 'development') as 'development' | 'production' | 'test',
  port: Number(env.PORT ?? 29911),
  host: env.HOST ?? '127.0.0.1',
  databaseUrl: env.DATABASE_URL ?? 'postgresql:///openpride_dev',
  publicUrl: (env.PUBLIC_URL ?? 'http://localhost:29911').replace(/\/$/, ''),
  webDist: env.WEB_DIST ?? new URL('../../web/dist', import.meta.url).pathname,
  revision: env.REVISION ?? 'dev',
  builtAt: env.BUILT_AT ?? null,
  inference: {
    url: env.INFERENCE_URL ?? 'http://127.0.0.1:8600/internal/inference/route',
    app: env.INFERENCE_APP ?? 'openpride-dev',
    token: readToken(env.INFERENCE_TOKEN_FILE),
    timeoutMs: Number(env.INFERENCE_TIMEOUT_MS ?? 15000),
    /** Member-initiated gateway calls per user per rolling 24 h; above it, features fall back to deterministic behaviour. */
    userMonthlyCalls: Number(env.INFERENCE_USER_MONTHLY_CALLS ?? 1800),
    userDailyCalls: Number(env.INFERENCE_USER_DAILY_CALLS ?? 60),
  },
  openparty: {
    baseUrl: env.OPENPARTY_BASE_URL ?? 'https://app.openparty.run/api/v1',
    webUrl: env.OPENPARTY_WEB_URL ?? 'https://app.openparty.run',
  },
  /** Organization-authorized, read-only Eventbrite token for this environment (server-side only; never logged). */
  ticketmasterKey: env.TICKETMASTER_API_KEY ?? '',
  eventbrite: { token: env.EVENTBRITE_TOKEN ?? '' },
  // Organizer-authorized, read-only (calendar.events.readonly) grant held server-side; empty = not configured.
  googleCalendar: { clientId: env.GOOGLE_CALENDAR_CLIENT_ID ?? '', clientSecret: env.GOOGLE_CALENDAR_CLIENT_SECRET ?? '', refreshToken: env.GOOGLE_CALENDAR_REFRESH_TOKEN ?? '' },
  openmedia: {
    baseUrl: env.OPENMEDIA_BASE_URL ?? 'https://app.openmedia.run/api/v1',
    webUrl: env.OPENMEDIA_WEB_URL ?? 'https://openmedia.run',
  },
  mail: {
    // Mail delivery is only enabled when an approved SMTP relay is configured.
    smtpUrl: env.SMTP_URL ?? null,
    from: env.MAIL_FROM ?? 'OpenPride <no-reply@openpride.run>',
  },
  // Web Push (VAPID). Optional: when any value is missing, push is reported as not_configured and the UI hides it.
  vapid: {
    publicKey: env.VAPID_PUBLIC_KEY?.trim() || null,
    privateKey: env.VAPID_PRIVATE_KEY?.trim() || null,
    subject: env.VAPID_SUBJECT?.trim() || null,
  },
  cookieSecure: env.COOKIE_SECURE !== 'false',
  /** Independent release flags per slice; 'off' is the operational kill switch. */
  features: {
    capture: env.FEATURE_CAPTURE !== 'off',
    captureFetch: env.FEATURE_CAPTURE_FETCH !== 'off',
    /** Off by default: add /capture/* to the AASA only once an iOS build with the capture screen is distributed. */
    aasaCapture: env.FEATURE_AASA_CAPTURE === 'on',
  },
};
export const isProd = config.env === 'production';
