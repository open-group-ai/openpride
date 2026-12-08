/**
 * Tiny first-party, privacy-safe analytics tracker. Sends only allowlisted `{event, surface}` pairs in small batches;
 * no ids, URLs, referrers or free text, no cookies of its own and no third-party scripts. Honours DNT and GPC locally
 * (the server also drops requests carrying them).
 */
import { ANALYTICS_MAX_BATCH, type AnalyticsEvent, type AnalyticsRouteGroup } from '@openpride/shared/src/core.ts';
import { getCsrf } from './api';

type Item = { event: AnalyticsEvent; surface: 'web' };
const ENDPOINT = '/api/v1/analytics/events';
const queue: Item[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

function optedOut(): boolean {
  if (typeof navigator === 'undefined') return true;
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  const w = window as Window & { doNotTrack?: string };
  return n.globalPrivacyControl === true || n.doNotTrack === '1' || w.doNotTrack === '1';
}

function send(batch: Item[], beacon: boolean) {
  const body = JSON.stringify({ events: batch });
  if (beacon && typeof navigator.sendBeacon === 'function') {
    if (navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }))) return;
  }
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  const csrf = getCsrf(); if (csrf) headers['x-csrf-token'] = csrf;
  fetch(ENDPOINT, { method: 'POST', headers, body, credentials: 'same-origin', keepalive: true }).catch(() => { /* analytics never surfaces errors */ });
}

function flush(beacon = false) {
  if (timer) { clearTimeout(timer); timer = null; }
  while (queue.length) send(queue.splice(0, ANALYTICS_MAX_BATCH), beacon);
}

/** Queue one allowlisted event. Flushed every few seconds, when the batch is full, or on pagehide. */
export function track(event: AnalyticsEvent) {
  if (optedOut()) return;
  queue.push({ event, surface: 'web' });
  if (queue.length >= ANALYTICS_MAX_BATCH) flush();
  else if (!timer) timer = setTimeout(() => flush(), 10_000);
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => flush(true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); });
}

/** Coarse route group for a path; null for private or account areas, which are not counted. */
export function routeGroup(p: string): AnalyticsRouteGroup | null {
  if (p === '/') return 'landing';
  if (p === '/discover') return 'discover';
  if (p.startsWith('/events/')) return 'event';
  if (p === '/cities') return 'cities';
  if (p.startsWith('/cities/')) return 'city_hub';
  if (p === '/places' || p.startsWith('/places/')) return 'place';
  if (p === '/community' || p.startsWith('/groups/')) return 'community';
  if (p === '/news' || p.startsWith('/news/')) return 'news';
  if (p === '/resources') return 'resources';
  if (p === '/concierge' || p.startsWith('/concierge/')) return 'concierge';
  if (p === '/me/passport' || p.startsWith('/passport/')) return 'passport';
  if (p === '/me/plans' || p.startsWith('/me/plans/') || p.startsWith('/plan-invites/')) return 'plans';
  if (p === '/organize' || p.startsWith('/organize/')) return 'organize';
  return null;
}
