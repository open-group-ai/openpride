import { Link } from 'react-router';
import { CheckCircle2 } from 'lucide-react';
import { useApp } from '../../lib/app';
import { useAction, useQuery } from '../../lib/hooks';
import { post } from '../../lib/api';
import { fmtDateTime } from '../../lib/format';
import { CopyButton } from '../../components/ui';

/** Lets owners and admins show that they run the website on their page, so the team can verify them sooner. */
export function WebsiteProof({ orgId }: { orgId: string }) {
  const { t, locale } = useApp();
  const root = `/orgs/${orgId}/website-proof`;
  const q = useQuery<{ website: string | null; tag: string; provedAt: string | null }>(root);
  const { pending, run } = useAction();
  if (!q.data) return null;
  const { website, tag, provedAt } = q.data;
  return (
    <section className="card p-5 w-full grid gap-3" aria-labelledby="proof-h">
      <h2 id="proof-h" className="font-bold text-[18px]">{t('partner.proof.title')}</h2>
      <div role="status">
        {provedAt && <p className="flex items-start gap-2"><CheckCircle2 size={18} aria-hidden className="text-ok mt-0.5 shrink-0" /><span>{t('partner.proof.done', { date: fmtDateTime(provedAt, locale) })}</span></p>}
      </div>
      {!provedAt && !website && <>
        <p>{t('partner.proof.noWebsite')}</p>
        <Link to={`/organize/orgs/${orgId}`} className="btn btn-outline justify-self-start">{t('partner.proof.addWebsite')}</Link>
      </>}
      {!provedAt && website && <>
        <p className="break-words">{t('partner.proof.how', { site: website })}</p>
        <code className="block break-all rounded-[12px] bg-bg2 p-3 text-[13px]">{tag}</code>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={tag} className="btn btn-outline" />
          <button type="button" className="btn btn-primary" disabled={!!pending}
            onClick={async () => { if (await run('proof', () => post(root, {}))) q.reload(); }}>{t(pending ? 'partner.proof.checking' : 'partner.proof.check')}</button>
        </div>
      </>}
    </section>
  );
}
