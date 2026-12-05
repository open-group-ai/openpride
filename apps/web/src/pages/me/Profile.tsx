import { useState } from 'react';
import { PROFILE_FIELDS, VISIBILITY } from '@openpride/shared';
import { ApiError, patch } from '../../lib/api';
import { useApp } from '../../lib/app';
import type { Me } from '../../lib/types';
import { Field } from '../../components/ui';

type ProfileField = (typeof PROFILE_FIELDS)[number];
type Vis = (typeof VISIBILITY)[number];

const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
const nul = (s: string) => (s.trim() ? s.trim() : null);

export function ProfileTab() {
  const { t, user, setUser, toast, errorText } = useApp();
  const u = user as Me;
  const [f, setF] = useState({
    displayName: u.display_name, chosenName: u.chosen_name ?? '', pronouns: u.pronouns ?? '', bio: u.bio ?? '',
    interests: (u.interests ?? []).join(', '), languages: (u.languages ?? []).join(', '), city: u.city ?? '',
  });
  const [vis, setVis] = useState<Record<ProfileField, Vis>>(() =>
    Object.fromEntries(PROFILE_FIELDS.map((k) => [k, (u.visibility?.[k] as Vis) ?? 'private'])) as Record<ProfileField, Vis>);
  const [prefs, setPrefs] = useState({
    quietStart: u.notification_prefs?.quietStart ?? '', quietEnd: u.notification_prefs?.quietEnd ?? '', digest: u.notification_prefs?.digest ?? 'off',
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fieldErrs, setFieldErrs] = useState<string[]>([]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!f.displayName.trim()) { setFieldErrs(['displayName']); setErr(t('me.profile.displayNameRequired')); return; }
    setBusy(true); setErr(null); setFieldErrs([]);
    try {
      const r = await patch<{ user: Me }>('/me', {
        displayName: f.displayName.trim(), chosenName: nul(f.chosenName), pronouns: nul(f.pronouns), bio: nul(f.bio),
        interests: list(f.interests).slice(0, 20), languages: list(f.languages).slice(0, 10), city: nul(f.city), visibility: vis,
        notificationPrefs: { quietStart: prefs.quietStart || null, quietEnd: prefs.quietEnd || null, digest: prefs.digest },
      });
      setUser(r.user);
      toast(t('me.profile.saved'));
    } catch (ex) {
      const issues = ex instanceof ApiError && Array.isArray(ex.body.issues) ? (ex.body.issues as string[]) : [];
      setFieldErrs(issues.map((i) => i.split('.')[0]));
      setErr(issues.length ? t('errors.issues', { fields: issues.join(', ') }) : errorText(ex));
    } finally { setBusy(false); }
  }

  const fieldKey: Record<ProfileField, keyof typeof f> = { chosen_name: 'chosenName', pronouns: 'pronouns', bio: 'bio', interests: 'interests', languages: 'languages', city: 'city' };
  const hints: Partial<Record<ProfileField, string>> = { interests: t('me.profile.listHint'), languages: t('me.profile.languagesHint'), pronouns: t('me.profile.pronounsHint') };

  return (
    <form onSubmit={submit} className="flex flex-col gap-6 max-w-3xl" noValidate>
      <p className="notice notice-accent">{t('me.profile.identityNote')}</p>
      <section className="card p-5 flex flex-col gap-4">
        <h2 className="text-[18px] font-bold">{t('me.profile.basics')}</h2>
        <Field label={t('me.profile.displayName')} hint={t('me.profile.displayNameHint')} required error={fieldErrs.includes('displayName') ? t('me.profile.displayNameRequired') : null}>
          {(p) => <input {...p} className="input" maxLength={60} value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} />}
        </Field>
        {PROFILE_FIELDS.map((k) => {
          const key = fieldKey[k];
          return (
            <div key={k} className="grid gap-3 sm:grid-cols-[1fr_180px] items-start">
              <Field label={t(`me.fields.${k}`)} hint={hints[k]} error={fieldErrs.includes(key) ? t('errors.invalid') : null}>
                {(p) => k === 'bio'
                  ? <textarea {...p} className="input" maxLength={600} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
                  : <input {...p} className="input" maxLength={k === 'pronouns' ? 40 : k === 'city' ? 80 : k === 'chosen_name' ? 60 : 400} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />}
              </Field>
              <Field label={t('me.profile.whoSees')}>
                {(p) => (
                  <select {...p} className="input" value={vis[k]} onChange={(e) => setVis({ ...vis, [k]: e.target.value as Vis })}
                    aria-label={t('me.profile.whoSeesField', { field: t(`me.fields.${k}`) })}>
                    {VISIBILITY.map((v) => <option key={v} value={v}>{t(`visibility.${v}`)}</option>)}
                  </select>
                )}
              </Field>
            </div>
          );
        })}
        <p className="hint">{t('me.profile.visibilityExplain')}</p>
      </section>

      <section className="card p-5 flex flex-col gap-4">
        <h2 className="text-[18px] font-bold">{t('me.profile.notifications')}</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('me.profile.quietStart')}>
            {(p) => <input {...p} type="time" className="input" value={prefs.quietStart} onChange={(e) => setPrefs({ ...prefs, quietStart: e.target.value })} />}
          </Field>
          <Field label={t('me.profile.quietEnd')}>
            {(p) => <input {...p} type="time" className="input" value={prefs.quietEnd} onChange={(e) => setPrefs({ ...prefs, quietEnd: e.target.value })} />}
          </Field>
          <Field label={t('me.profile.digest')}>
            {(p) => (
              <select {...p} className="input" value={prefs.digest} onChange={(e) => setPrefs({ ...prefs, digest: e.target.value as 'off' | 'daily' | 'weekly' })}>
                {(['off', 'daily', 'weekly'] as const).map((d) => <option key={d} value={d}>{t(`me.profile.digestOpt.${d}`)}</option>)}
              </select>
            )}
          </Field>
        </div>
        <p className="hint">{t('me.profile.quietHint')}</p>
      </section>

      {err && <p className="err" role="alert">{err}</p>}
      <div><button type="submit" className="btn btn-primary" disabled={busy}>{busy ? t('common.saving') : t('me.profile.save')}</button></div>
    </form>
  );
}
