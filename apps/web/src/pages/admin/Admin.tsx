import { useNavigate, useParams } from 'react-router';
import { ShieldOff } from 'lucide-react';
import { useApp } from '../../lib/app';
import { useDocumentTitle } from '../../lib/hooks';
import { Empty, PageHeader, RequireAuth } from '../../components/ui';
import { AiPanel, AppealsPanel, AuditPanel, CapturesPanel, FlagsPanel, IntegrationsPanel, JobsPanel, ModerationPanel, NewsPanel, OrgsPanel, OutboxPanel, OverviewPanel, UsersPanel } from './panels';
import { CapabilitiesPanel, CitiesAdminPanel, CorrectionsPanel, PlacesAdminPanel } from './graphPanels';
import { AnalyticsPanel } from './analyticsPanel';
import { PilotMetricsPanel } from './pilotMetricsPanel';
import { LaunchPanel } from './launchPanel';
import { PracticalPanel } from './practicalPanel';
import { UnservedPanel } from './unservedPanel';
import { OpsPanel } from './opsPanel';

const TABS = [
  { id: 'overview', roles: ['moderator', 'editor'], C: OverviewPanel },
  { id: 'users', roles: [], C: UsersPanel },
  { id: 'orgs', roles: [], C: OrgsPanel },
  { id: 'moderation', roles: ['moderator'], C: ModerationPanel },
  { id: 'appeals', roles: ['moderator'], C: AppealsPanel },
  { id: 'news', roles: ['editor'], C: NewsPanel },
  { id: 'corrections', roles: ['moderator'], C: CorrectionsPanel },
  { id: 'captures', roles: ['moderator'], C: CapturesPanel },
  { id: 'places', roles: ['moderator'], C: PlacesAdminPanel },
  { id: 'cities', roles: ['moderator'], C: CitiesAdminPanel },
  { id: 'launch', roles: ['moderator'], C: LaunchPanel },
  { id: 'practical', roles: ['moderator'], C: PracticalPanel },
  { id: 'integrations', roles: [], C: IntegrationsPanel },
  { id: 'capabilities', roles: [], C: CapabilitiesPanel },
  { id: 'analytics', roles: [], C: AnalyticsPanel },
  { id: 'metrics', roles: [], C: PilotMetricsPanel },
  { id: 'ops', roles: [], C: OpsPanel },
  { id: 'unserved', roles: [], C: UnservedPanel },
  { id: 'flags', roles: [], C: FlagsPanel },
  { id: 'ai', roles: [], C: AiPanel },
  { id: 'audit', roles: [], C: AuditPanel },
  { id: 'jobs', roles: [], C: JobsPanel },
  { id: 'outbox', roles: [], C: OutboxPanel },
] as const;

function AdminInner() {
  const { t, isStaff, hasRole } = useApp();
  const { tab } = useParams();
  const nav = useNavigate();
  useDocumentTitle(t('admin.title'));
  if (!isStaff) {
    return <div className="container-op py-10"><Empty icon={<ShieldOff size={32} />} title={t('admin.forbiddenTitle')} body={t('admin.forbiddenBody')} /></div>;
  }
  // An empty roles list means admin-only (hasRole always passes for admins).
  const visible = TABS.filter((x) => (x.roles.length === 0 ? hasRole('admin') : hasRole(...x.roles)));
  const current = visible.find((x) => x.id === tab) ?? visible[0];
  const Panel = current.C;
  return (
    <div className="container-op">
      <PageHeader title={t('admin.title')} subtitle={t('admin.subtitle')} />
      <nav aria-label={t('admin.sections')} className="tabbar mb-6">
        {visible.map((x) => (
          <button key={x.id} type="button" aria-current={x.id === current.id ? 'page' : undefined} className={`chip ${x.id === current.id ? 'is-active' : ''}`}
            onClick={() => nav(`/admin/${x.id}`)}>{t(`admin.tabs.${x.id}`)}</button>
        ))}
      </nav>
      <Panel />
    </div>
  );
}

export default function Admin() {
  return <RequireAuth><AdminInner /></RequireAuth>;
}
