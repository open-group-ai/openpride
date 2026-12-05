import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useT } from '../../lib/app';
import { useDocumentTitle } from '../../lib/hooks';
import { PageHeader } from '../../components/ui';

export type DocSection = { id: string; parts: string[]; link?: string; extra?: ReactNode };

/** Renders an i18n-backed document: parts "p*"/"intro" are paragraphs, consecutive "i*" become a list. */
export function StaticDoc({ ns, sections, before, after, updated }: { ns: string; sections: DocSection[]; before?: ReactNode; after?: ReactNode; updated?: boolean }) {
  const t = useT();
  useDocumentTitle(t(`${ns}.title`));
  return (
    <div className="container-op">
      <div className="max-w-3xl">
        <PageHeader title={t(`${ns}.title`)} subtitle={t(`${ns}.subtitle`)} eyebrow={updated ? t(`${ns}.updated`) : undefined} />
        {before}
        <div className="prose-op">
          {sections.map((s) => {
            const out: ReactNode[] = [];
            let list: string[] = [];
            const flush = () => {
              if (list.length) out.push(<ul key={`l${out.length}`}>{list.map((k) => <li key={k}>{t(`${ns}.${s.id}.${k}`)}</li>)}</ul>);
              list = [];
            };
            for (const p of s.parts) {
              if (/^i\d+$/.test(p)) list.push(p);
              else { flush(); out.push(<p key={p}>{t(`${ns}.${s.id}.${p}`)}</p>); }
            }
            flush();
            return (
              <section key={s.id} aria-labelledby={`${ns}-${s.id}`}>
                <h2 id={`${ns}-${s.id}`}>{t(`${ns}.${s.id}.title`)}</h2>
                {out}
                {s.extra}
                {s.link && <p><Link to={s.link} className="link">{t(`${ns}.${s.id}.link`)}</Link></p>}
              </section>
            );
          })}
        </div>
        {after}
      </div>
    </div>
  );
}
