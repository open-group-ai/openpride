import { changedFields } from './inbox-alert';
import { fmtDateTime } from './format';
import type { Notification } from './types';

const NOTIF_KINDS = ['rsvp.promoted', 'plan.invited', 'group.join_request', 'group.approved', 'group.invited', 'org.added', 'org.claim_approved', 'org.claim_rejected',
  'report.resolved', 'moderation.action', 'appeal.decided', 'event.cancelled', 'event.rescheduled', 'event.details_changed', 'event.announcement', 'event.reminder', 'digest.ready', 'volunteer.message', 'volunteer.shift_changed', 'source.changes_pending', 'org.invited', 'org.invite_accepted', 'moderation.overdue', 'plan.event_changed', 'plan.decision_confirmed', 'saved_search.match', 'event.series_update', 'event.access_asked', 'event.access_answered'];

const CHANGE_FIELDS = ['venue', 'accessibility', 'alcohol_free'];

export function notificationText(n: Notification, t: (k: string, v?: Record<string, string | number>) => string, locale: string) {
  if (n.kind === 'inbox.changed') return [t('nav.inbox'), t('inbox.changed'), ...changedFields(n.payload?.fields).map(key => t(key))].join(' · ');
  const p = n.payload ?? {};
  const vars: Record<string, string | number> = {
    title: p.title ?? '', group: p.group ?? '', from: p.from ?? '', role: p.role ? t(`me.orgRoles.${p.role}`) : '',
    outcome: p.outcome ? t(`me.outcome.${p.outcome}`) : '', decision: p.decision ? t(`me.decision.${p.decision}`) : '',
    changes: Array.isArray(p.fields) ? p.fields.filter((f: unknown) => CHANGE_FIELDS.includes(f as string)).map((f: string) => t(`me.changeField.${f}`)).join(', ') : '',
    reason: p.reason ?? '', body: p.body ?? '', n: typeof p.count === 'number' ? p.count : 0, startsAt: p.startsAt ? fmtDateTime(p.startsAt, locale) : '',
  };
  const key = NOTIF_KINDS.includes(n.kind) ? `me.notif.${n.kind.replace(/\./g, '_')}` : 'me.notif.generic';
  return t(key, vars);
}
