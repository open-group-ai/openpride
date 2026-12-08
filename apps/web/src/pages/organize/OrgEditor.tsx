import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ORG_KINDS, orgInputSchema } from '@openpride/shared';
import { ApiError, del, get, patch, post } from '../../lib/api';
import { useApp } from '../../lib/app';
import { useAction, useDocumentTitle, useQuery } from '../../lib/hooks';
import { Async, ErrorState, Field, Loading, PageHeader, RequireAuth, Section } from '../../components/ui';
import { ORG_ROLES_ASSIGNABLE } from './shared';
import { fmtDate } from '../../lib/format';

type Form = { name: string; kind: string; description: string; website: string; city: string; country: string; contactPublic: string; queerOwned: boolean };
const EMPTY: Form = { name: '', kind: 'community', description: '', website: '', city: '', country: '', contactPublic: '', queerOwned: false };
const nul = (s: string) => (s.trim() ? s.trim() : null);

type Invite = { id: string; email: string; role: string; created_at: string; expires_at: string };
function Members({ orgId }: { orgId: string }) {
  const { t, user, toast, locale } = useApp();
  const q = useQuery<{ members: { id: string; display_name: string; role: string }[] }>(`/orgs/${orgId}/members`);
  const myRole = q.data?.members.find((m) => m.id === user?.id)?.role;
  const canManage = myRole === 'owner' || myRole === 'admin';
  const inv = useQuery<{ invites: Invite[] }>(canManage ? `/orgs/${orgId}/invites` : null);
  const { pending, run } = useAction();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<string>('editor');
  const roles = ORG_ROLES_ASSIGNABLE.filter((r) => r !== 'admin' || myRole === 'owner');
  // Only the owner manages admins (least privilege); anyone may leave a team they are on.
  const canRemove = (m: { id: string; role: string }) => m.role !== 'owner' && (m.id === user?.id || (canManage && (m.role !== 'admin' || myRole === 'owner')));
  return (
    <Section title={t('organize.org.members')}>
      <Async q={q}>
        {(d) => (
          <ul className="card divide-y divide-line" role="list">
            {d.members.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="flex-1 min-w-0 font-medium break-words">{m.display_name}{m.id === user?.id ? ` (${t('common.you')})` : ''}</span>
                <span className="badge">{t(`organize.roles.${m.role}`)}</span>
                {canRemove(m) && (
                  <button type="button" className="btn btn-sm btn-danger-outline" disabled={pending === m.id}
                    onClick={async () => { if (await run(m.id, () => del(`/orgs/${orgId}/members/${m.id}`), t('organize.org.memberRemoved'))) q.reload(); }}>
                    {m.id === user?.id ? t('organize.org.leave') : t('common.remove')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Async>
      {canManage && (inv.data?.invites.length ?? 0) > 0 && (
        <div className="mt-4">
          <h3 className="font-semibold mb-2">{t('organize.org.pendingInvites')}</h3>
          <ul className="card divide-y divide-line" role="list">
            {inv.data!.invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="basis-full sm:basis-0 flex-1 min-w-0 break-all">{i.email}</span>
                <span className="badge">{t(`organize.roles.${i.role}`)}</span>
                <span className="text-sub text-[13px]">{t('organize.org.inviteExpires', { date: fmtDate(i.expires_at, locale) })}</span>
                {(i.role !== 'admin' || myRole === 'owner') && (
                  <button type="button" className="btn btn-sm btn-ghost" disabled={pending === i.id}
                    onClick={async () => { if (await run(i.id, () => del(`/orgs/${orgId}/invites/${i.id}`), t('organize.org.inviteRevoked'))) inv.reload(); }}>
                    {t('organize.org.revokeInvite')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {canManage && (
        <form className="card p-4 mt-4 grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end" onSubmit={async (e) => {
          e.preventDefault();
          const r = await run('add', () => post<{ updated?: boolean; invited?: boolean }>(`/orgs/${orgId}/members`, { email, role }));
          if (r) { toast(r.updated ? t('organize.org.roleUpdated') : t('organize.org.inviteSent'), 'ok'); setEmail(''); q.reload(); inv.reload(); }
        }}>
          <Field label={t('organize.org.addMemberEmail')} hint={t('organize.org.inviteHint')}>
            {(p) => <input {...p} type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} />}
          </Field>
          <Field label={t('organize.org.role')}>
            {(p) => <select {...p} className="input" value={role} onChange={(e) => setRole(e.target.value)}>
              {roles.map((r) => <option key={r} value={r}>{t(`organize.roles.${r}`)}</option>)}
            </select>}
          </Field>
          <button type="submit" className="btn btn-primary" disabled={pending === 'add'}>{t('organize.org.invite')}</button>
        </form>
      )}
    </Section>
  );
}

function OrgEditorInner() {
  const { id } = useParams();
  const isNew = !id;
  const { t, errorText, toast } = useApp();
  const nav = useNavigate();
  useDocumentTitle(isNew ? t('organize.org.newTitle') : t('organize.org.editTitle'));
  const [form, setForm] = useState<Form>(EMPTY);
  const [slug, setSlug] = useState<string | null>(null);
  const [loading, setLoading] = useState(!isNew);
  const [loadErr, setLoadErr] = useState<unknown>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  useEffect(() => {
    if (isNew) return;
    let alive = true;
    (async () => {
      try {
        const mine = await get<{ orgs: { id: string; slug: string; role: string }[] }>('/me/orgs');
        const m = mine.orgs.find((o) => o.id === id);
        if (!m) throw new ApiError(404, 'not_found');
        if (!['owner', 'admin'].includes(m.role)) throw new ApiError(403, 'forbidden');
        const r = await get<{ organization: any }>(`/organizations/${m.slug}`);
        const o = r.organization;
        if (!alive) return;
        setSlug(o.slug);
        setForm({ name: o.name ?? '', kind: o.kind ?? 'community', description: o.description ?? '', website: o.website ?? '', city: o.city ?? '',
          country: o.country ?? '', contactPublic: o.contact_public ?? '', queerOwned: !!o.queer_owned });
      } catch (e) { if (alive) setLoadErr(e); }
      finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [id, isNew]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormErr(null);
    // Always send the full object (the API's partial schema re-applies defaults to omitted fields).
    const body = { name: form.name.trim(), kind: form.kind, description: form.description.trim(), website: nul(form.website), city: nul(form.city),
      country: form.country.trim() ? form.country.trim().toUpperCase() : null, contactPublic: nul(form.contactPublic), queerOwned: form.queerOwned };
    const p = orgInputSchema.safeParse(body);
    if (!p.success) {
      const errs: Record<string, string> = {};
      for (const i of p.error.issues) errs[String(i.path[0])] = t(`organize.org.errors.${String(i.path[0])}`);
      setErrors(errs); return;
    }
    setErrors({}); setBusy(true);
    try {
      if (isNew) {
        await post<{ id: string; slug: string }>('/orgs', body);
        toast(t('organize.org.created'));
        nav('/organize');
      } else {
        await patch(`/orgs/${id}`, body);
        toast(t('organize.org.saved'));
      }
    } catch (ex) {
      if (ex instanceof ApiError && Array.isArray(ex.body.issues)) {
        const errs: Record<string, string> = {};
        for (const f of ex.body.issues as string[]) errs[f.split('.')[0]] = t(`organize.org.errors.${f.split('.')[0]}`);
        setErrors(errs);
      }
      setFormErr(errorText(ex));
    } finally { setBusy(false); }
  }

  if (loading) return <div className="container-op py-10"><Loading /></div>;
  if (loadErr) return <div className="container-op py-10"><ErrorState error={loadErr} /></div>;

  return (
    <div className="container-op max-w-3xl">
      <PageHeader eyebrow={<Link to="/organize" className="hover:underline">← {t('organize.title')}</Link>}
        title={isNew ? t('organize.org.newTitle') : form.name || t('organize.org.editTitle')}
        subtitle={isNew ? t('organize.org.newSubtitle') : undefined}
        actions={slug ? <Link to={`/organizations/${slug}`} className="btn btn-outline">{t('organize.publicPage')}</Link> : undefined} />
      <form onSubmit={submit} className="card p-5 grid gap-4" noValidate>
        <Field label={t('organize.org.name')} required error={errors.name}>
          {(p) => <input {...p} className="input" maxLength={120} value={form.name} onChange={(e) => set('name', e.target.value)} />}
        </Field>
        <Field label={t('organize.org.kind')} required error={errors.kind}>
          {(p) => <select {...p} className="input" value={form.kind} onChange={(e) => set('kind', e.target.value)}>
            {ORG_KINDS.map((k) => <option key={k} value={k}>{t(`organize.kinds.${k}`)}</option>)}
          </select>}
        </Field>
        <Field label={t('common.description')} error={errors.description}>
          {(p) => <textarea {...p} className="input" maxLength={2000} value={form.description} onChange={(e) => set('description', e.target.value)} />}
        </Field>
        <Field label={t('organize.org.website')} hint="https://…" error={errors.website}>
          {(p) => <input {...p} type="url" className="input" value={form.website} onChange={(e) => set('website', e.target.value)} />}
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t('common.city')} error={errors.city}>
            {(p) => <input {...p} className="input" maxLength={80} value={form.city} onChange={(e) => set('city', e.target.value)} />}
          </Field>
          <Field label={t('common.country')} hint={t('organize.countryHint')} error={errors.country}>
            {(p) => <input {...p} className="input uppercase" maxLength={2} value={form.country} onChange={(e) => set('country', e.target.value)} />}
          </Field>
        </div>
        <Field label={t('organize.org.contactPublic')} hint={t('organize.org.contactPublicHint')} error={errors.contactPublic}>
          {(p) => <input {...p} className="input" maxLength={200} value={form.contactPublic} onChange={(e) => set('contactPublic', e.target.value)} />}
        </Field>
        <label className="check"><input type="checkbox" checked={form.queerOwned} onChange={(e) => set('queerOwned', e.target.checked)} />{t('organize.org.queerOwned')}</label>
        {formErr && <p className="err" role="alert">{formErr}</p>}
        <div className="flex gap-2 justify-end">
          <Link to="/organize" className="btn btn-ghost">{t('common.cancel')}</Link>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? t('common.saving') : isNew ? t('common.create') : t('common.save')}</button>
        </div>
      </form>
      {!isNew && id && <Members orgId={id} />}
    </div>
  );
}

export default function OrgEditor() {
  return <RequireAuth><OrgEditorInner /></RequireAuth>;
}
