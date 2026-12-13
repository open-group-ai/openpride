import { isProd } from '../config.ts';
import { liveRights } from './publicCalendar.ts';

// The event alias is e. Bind the viewer with the caller's SQL parameter.
export function calendarEventAllowed(viewer: '$1' | '$2') {
  return `e.status IN ('published','cancelled') AND e.visibility='public' AND e.stale_hidden_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM organizations o WHERE o.id=e.org_id AND (o.hidden_at IS NOT NULL ${isProd ? "OR o.is_demo" : ""})) ${isProd ? 'AND NOT e.is_demo' : ''}
  AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id=${viewer} AND b.blocked_id=e.created_by)
    OR (b.user_id=e.created_by AND b.blocked_id=${viewer} AND b.kind='block'))
  AND NOT EXISTS (SELECT 1 FROM graph_sources s WHERE s.id=e.graph_source_id AND s.rights_until IS NOT NULL
    AND (NOT s.enabled OR NOT ${liveRights}))`;
}
