import { useApp } from '../../lib/app';

export function StatusBadge({ status }: { status: string }) {
  const { t } = useApp();
  const cls = status === 'published' ? 'badge-ok' : status === 'cancelled' ? 'badge-danger' : status === 'draft' ? 'badge-warn' : '';
  return <span className={`badge ${cls}`}>{t(`organize.status.${status}`)}</span>;
}

export const ORG_ROLES_ASSIGNABLE = ['admin', 'editor', 'volunteer_lead'] as const;
