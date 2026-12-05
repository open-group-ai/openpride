import { sha256, token } from './security.ts';

/** Expiring, revocable link tokens (plan invites, passport shares). Only the sha256 hash is stored. */
export function newLinkToken(): { raw: string; hash: string } {
  const raw = token(24);
  return { raw, hash: sha256(raw) };
}
export const hashLinkToken = (raw: string) => sha256(raw);
/** Accept only tokens with the shape we issue, so arbitrary input never reaches the DB. */
export const isLinkToken = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{20,64}$/.test(s);

export type InviteState = 'ok' | 'revoked' | 'expired' | 'exhausted';
export function inviteState(i: { expires_at: Date | string; revoked_at: Date | string | null; max_uses: number; uses: number }, now = new Date()): InviteState {
  if (i.revoked_at) return 'revoked';
  if (new Date(i.expires_at).getTime() <= now.getTime()) return 'expired';
  if (i.uses >= i.max_uses) return 'exhausted';
  return 'ok';
}
export function inviteExpiry(hours: number, now = new Date()): Date {
  const h = Math.max(1, Math.min(720, Math.floor(hours)));
  return new Date(now.getTime() + h * 3600_000);
}
