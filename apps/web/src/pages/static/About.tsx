import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { catalogLocale } from '@openpride/shared/src/i18n/core.ts';
import { useApp } from '../../lib/app';
import { useDocumentTitle } from '../../lib/hooks';
import { MISSION } from '../../lib/missionCopy';
import './mission.css';

const STEP_ICONS = [
  // clock, tick, people
  <path key="p" d="M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z" />,
  <path key="h" d="m5 12.5 4.5 4.5L19 7.5" />,
  <path key="w" d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9a6 6 0 0 1 12 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.6a6 6 0 0 1 3 5.4" />,
];
const FLOW_ICONS = [
  // spark, book, leaf
  <path key="s" d="M12 3.5 14 10l6.5 2-6.5 2-2 6.5-2-6.5L3.5 12l6.5-2 2-6.5Z" />,
  <path key="b" d="M12 6.5C10 5 7 4.5 3.5 4.800V18c3.5-.3 6.5.2 8.5 1.700 2-1.5 5-2 8.5-1.700V4.800C17 4.5 14 5 12 6.5Zm0 0v13.200" />,
  <path key="l" d="M5 20c0-9 5-14.5 15-15.5C20 14 15.5 19 8 18.5M5 20c1.5-4.5 4-7.5 8-9.5" />,
];

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export default function About() {
  const { t, locale } = useApp();
  const m = MISSION[catalogLocale(locale)];
  useDocumentTitle(t('about.title'));
  return (
    <div className="container-op mi">
      <section className="mi-app" aria-labelledby="mi-app">
        <div className="mi-hero">
          <div>
            <h1 id="mi-app">{m.lead}</h1>
            <p className="mi-why">{m.why}</p>
            <div className="mi-actions">
              <Link to="/support" className="btn btn-primary">{t('landing.support')}</Link>
              <Link to="/safety" className="btn btn-outline">{t('about.ctaSafety')}</Link>
            </div>
          </div>
          <img src="/img/hero.webp" srcSet="/img/hero.webp 860w, /img/hero-1600.webp 1400w" sizes="(max-width: 760px) 92vw, 42vw" alt="" />
        </div>
        <ol className="mi-steps">
          {m.steps.map((text, i) => (
            <li key={text}>
              <span className="mi-glyph">
                <Glyph>{STEP_ICONS[i]}</Glyph>
              </span>
              <h2>{m.titles[i]}</h2>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mi-group" aria-labelledby="mi-group">
        <h2 id="mi-group">{m.group}</h2>
        <blockquote>{m.quote}</blockquote>
      </section>

      <section className="mi-corp" aria-labelledby="mi-corp">
        <h2 id="mi-corp">{m.title}</h2>
        <div className="mi-cols">
          <div>
            <p className="mi-tag">{m.scenario}</p>
            <p>{m.p[0]}</p>
            <p>{m.p[1]}</p>
          </div>
          <img src="/img/farm-harvest.webp" alt={m.a1} width="900" height="600" loading="lazy" decoding="async" />
        </div>
        <div className="mi-facts">
          <figure className="mi-half" role="img" aria-label={m.halfAlt}>
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle className="mi-ring" cx="60" cy="60" r="48" />
              <circle className="mi-ring mi-ring-on" cx="60" cy="60" r="48" pathLength="100" strokeDasharray="50 50" transform="rotate(-90 60 60)" />
              <text x="60" y="69" textAnchor="middle">
                50%
              </text>
            </svg>
            <figcaption>{m.half}</figcaption>
          </figure>
          <figure className="mi-flow" role="img" aria-label={m.flowAlt}>
            {m.flow.map((label, i) => (
              <div key={label}>
                <span className="mi-glyph">
                  <Glyph>{FLOW_ICONS[i]}</Glyph>
                </span>
                <span>{label}</span>
              </div>
            ))}
          </figure>
        </div>
        <div className="mi-cols mi-flip">
          <img src="/img/farm-community.webp" alt={m.a2} width="900" height="600" loading="lazy" decoding="async" />
          <div>
            <p>{m.p[2]}</p>
            <p>{m.p[3]}</p>
            <p className="mi-note">{m.note}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
