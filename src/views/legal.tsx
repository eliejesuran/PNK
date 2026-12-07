// SPDX-License-Identifier: AGPL-3.0-or-later
// Page des conditions générales d’utilisation et de vente (/cgu), dans les trois langues.

import type { FC } from 'hono/jsx';
import { t } from '../i18n';
import type { ResolvedCgu } from '../legal';
import { Page } from './layout';
import type { Ctx } from './public';

const Row: FC<{ label: string; value: string; missing: string }> = ({ label, value, missing }) => (
  <>
    <dt>{label}</dt>
    <dd>{value || missing}</dd>
  </>
);

export const LegalView: FC<Ctx & { doc: ResolvedCgu }> = ({ lang, org, url, doc }) => (
  <Page lang={lang} title={`${doc.title} — ${org.name}`} description={doc.summary[0]} org={org} url={url} pixel={{ kind: 'cgu', ref: '' }}>
    <article class="legal">
      <header class="legal-head">
        <p class="kicker">{t(lang, 'cgu.updated', { date: doc.updatedLabel })}</p>
        <h1>{doc.title}</h1>
        {doc.intro.map((p) => (
          <p class="lead">{p}</p>
        ))}
      </header>

      <section class="win" aria-labelledby="cgu-summary">
        <header class="win-head">
          <span class="win-no">★</span>
          <h2 id="cgu-summary">{doc.summaryTitle}</h2>
          <span class="win-x" aria-hidden="true">×</span>
        </header>
        <div class="win-body">
          <ul class="info-list">
            {doc.summary.map((s) => (
              <li>{s}</li>
            ))}
          </ul>
        </div>
      </section>

      <section class="win" aria-labelledby="cgu-identity">
        <header class="win-head">
          <span class="win-no">ID</span>
          <h2 id="cgu-identity">{doc.identityTitle}</h2>
          <span class="win-x" aria-hidden="true">×</span>
        </header>
        <div class="win-body">
          <dl class="identity">
            <Row label={t(lang, 'cgu.legal_name')} value={doc.identity.legalName} missing={doc.missing} />
            <Row label={t(lang, 'cgu.address')} value={doc.identity.address} missing={doc.missing} />
            <Row label={t(lang, 'cgu.company')} value={doc.identity.companyNumber} missing={doc.missing} />
            {doc.identity.vatNumber ? <Row label={t(lang, 'cgu.vat')} value={doc.identity.vatNumber} missing={doc.missing} /> : null}
            <Row label={t(lang, 'cgu.contact')} value={doc.identity.email} missing={doc.missing} />
            {doc.identity.phone ? <Row label={t(lang, 'cgu.phone')} value={doc.identity.phone} missing={doc.missing} /> : null}
            {doc.identity.website ? <Row label={t(lang, 'cgu.website')} value={doc.identity.website} missing={doc.missing} /> : null}
          </dl>
        </div>
      </section>

      <nav class="toc" aria-label={t(lang, 'cgu.toc')}>
        <h2>{t(lang, 'cgu.toc')}</h2>
        <ol>
          {doc.sections.map((sec, i) => (
            <li>
              <a href={`#art-${i + 1}`}>{sec.title}</a>
            </li>
          ))}
        </ol>
      </nav>

      {doc.sections.map((sec, i) => (
        <section class="legal-sec" id={`art-${i + 1}`}>
          <h2>{sec.title}</h2>
          {sec.blocks.map((block) =>
            block.list ? (
              <ul>
                {block.items.map((item) => (
                  <li>{item}</li>
                ))}
              </ul>
            ) : (
              block.items.map((item) => <p>{item}</p>)
            ),
          )}
        </section>
      ))}
    </article>
  </Page>
);
