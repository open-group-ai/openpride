import { config, isProd } from '../config.ts';
import { one, q, tx, type Q } from '../db.ts';
import { inQuietHours, prefsOf } from './activation.ts';

/** Call inside the transaction creating the in-app notification. A rollback releases the claim. */
export async function claimOccurrence(c: Q, user: string, event: string, revision: number) {
  return !!(await one(`INSERT INTO occurrence_inbox(user_id,event_id,revision)
    VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING 1`, [user, event, revision], c));
}

// Give a subscribed participant the actionable plan link, even if discovery jobs run first.
export function hasPlanAlert(user: string) {
  return `EXISTS (SELECT 1 FROM plan_items i JOIN plans p ON p.id=i.plan_id
    JOIN plan_alert_subs a ON a.plan_id=i.plan_id AND a.user_id=${user}
    WHERE i.kind='event' AND i.ref_id=e.id AND e.revision>coalesce(i.ack_revision,1)
    AND (p.owner_id=a.user_id OR EXISTS (SELECT 1 FROM plan_members m
      WHERE m.plan_id=p.id AND m.user_id=a.user_id AND m.status='accepted')))`;
}

export const allowedSeriesEvent = `e.visibility='public' AND e.stale_hidden_at IS NULL
  AND coalesce(e.ends_at,e.starts_at) >= now() ${isProd ? 'AND NOT e.is_demo' : ''}
  AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.user_id=f.user_id AND b.blocked_id=e.created_by)
  AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.user_id=e.created_by AND b.blocked_id=f.user_id AND b.kind='block')`;

const eligible = `${allowedSeriesEvent} AND e.status IN ('published','cancelled')
  AND e.published_at IS NOT NULL
  AND ((e.status='published' AND e.published_at >= f.created_at) OR EXISTS (
    SELECT 1 FROM event_revisions r WHERE r.event_id=e.id AND r.revision=e.revision AND r.changed_at>=f.created_at))
  AND NOT EXISTS (SELECT 1 FROM occurrence_inbox d WHERE d.user_id=f.user_id AND d.event_id=e.id AND d.revision=e.revision)
  AND NOT ${hasPlanAlert('f.user_id')}`;

/** Coalesce the next 50 eligible occurrences per follow. No title, date, event link or push. */
export async function deliverSeriesUpdates(now = new Date()) {
  if (config.pauseSeriesAlerts) return { notices: 0, dates: 0 };
  let notices = 0, dates = 0;
  let cursor: [string, string] | null = null;
  while (true) {
    const batch: { user_id: string; series_id: string }[] = await q(`SELECT f.user_id,f.series_id FROM series_follows f
      WHERE f.muted_at IS NULL AND f.alerts='in_app' AND ($1::uuid IS NULL OR (f.user_id,f.series_id)>($1::uuid,$2::uuid))
      AND EXISTS (SELECT 1 FROM events e WHERE e.series_id=f.series_id AND ${eligible})
      ORDER BY f.user_id,f.series_id LIMIT 100`, cursor ?? [null,null]);
    for (const item of batch) {
      cursor = [item.user_id,item.series_id];
      const count = await tx(async c => {
        const follow = await one(`SELECT s.public_id,u.notification_prefs,
          coalesce((SELECT timezone FROM cities WHERE lower(name)=lower(u.city) OR lower(slug)=lower(u.city) LIMIT 1),'Europe/Lisbon') AS zone
          FROM series_follows f JOIN users u ON u.id=f.user_id JOIN event_series s ON s.id=f.series_id
          WHERE f.user_id=$1 AND f.series_id=$2 AND f.alerts='in_app' AND f.muted_at IS NULL AND u.suspended_at IS NULL
          FOR SHARE OF u FOR UPDATE OF f SKIP LOCKED`, [item.user_id,item.series_id], c);
        if (!follow || inQuietHours(prefsOf(follow.notification_prefs), now, follow.zone)) return 0;
        const rows = await q(`SELECT e.id,e.revision FROM series_follows f JOIN events e ON e.series_id=f.series_id
          WHERE f.user_id=$1 AND f.series_id=$2 AND ${eligible}
          ORDER BY e.starts_at,e.id LIMIT 50 FOR SHARE OF e SKIP LOCKED`, [item.user_id,item.series_id], c);
        let n = 0;
        for (const row of rows) if (await claimOccurrence(c, item.user_id, row.id, row.revision)) n++;
        if (n) await c.query(`INSERT INTO notifications(user_id,kind,payload) VALUES($1,'event.series_update',$2)`,
          [item.user_id,{ seriesId: follow.public_id, count: n }]);
        return n;
      });
      if (count) notices++;
      dates += count;
    }
    if (batch.length < 100) break;
  }
  return { notices, dates };
}
