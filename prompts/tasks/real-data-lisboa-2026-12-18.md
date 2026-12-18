# Real Lisboa supply: reviewed import of public community events

STATUS: blocked
OWNER: miguel
UPDATED: 2026-12-18T14:10:00Z
DONE: Researched and verified 38 upcoming Lisboa LGBTQ+ events, 14 organisations and 17 places from organisers' own public pages (2026-12-18). Packaged the 23 ILGA Portugal Centro LGBTI+ programme events below as a CSV ready for the admin source-import flow. Discover, the landing page and city hubs already render real events with covers, filters and "Today/This weekend/Free" chips as soon as rows exist.
NEXT: A human admin runs the 6 steps below on dev, then on prod. After commit, Lisboa needs 1 appointed steward to pass the launch gate and go public.
BLOCKER: Source creation, terms review and import commit call `requireHumanAdmin` (account_type real/internal). Demo admins get 403 `human_reviewer_required`, deploy/README forbids seeding live data, and prod ADMIN_EMAILS are Miguel's personal accounts, so an agent cannot commit this. Prod currently shows 0 organisations and 0 upcoming events, and Lisboa/Porto stay in `development`. Recovery tried 2026-12-18 14:00Z: the connected main Chrome has no openpride.run session (/admin redirects to sign-in), and signing in needs the owner's own credentials or SSO consent, which an agent must not enter. Retry trigger: a real admin session exists or the owner runs the 6 steps.
REF: https://ilga-portugal.pt/centro-lgbti/programacao/ https://openpride.run/admin https://dev.openpride.run/admin apps/api/src/routes/admin-graph.ts apps/api/src/lib/cityReadiness.ts

---

## Steps (about 3 minutes per environment)

1. Sign in as a real admin, open **Admin → Sources → New source**.
   - Name: `ILGA Portugal — Centro LGBTI+ programme`
   - Kind: `csv`, City: `lisboa`, Owner: `ILGA Portugal`
   - Canonical URL: `https://ilga-portugal.pt/centro-lgbti/programacao/`
   - Allowed fields: title, start, end, venue, url, price, description (no images)
   - Licence: `facts-with-attribution`, Attribution: `ILGA Portugal — ilga-portugal.pt`
2. **Terms review** with evidence: `robots.txt allows /; facts only (title, time, venue, link) with attribution and link back; no images or descriptions copied.`
3. **Import → CSV**, default category `community`, paste the CSV below, preview.
4. Check the preview (23 rows, Europe/Lisbon, no adult or age-restricted events), then **Commit** with reason `Public ILGA Centro LGBTI+ programme, verified 2026-12-18`.
5. **Cities → lisboa → Stewards**: appoint one steward (e.g. an ILGA contact who agreed).
6. **Cities → lisboa → Launch status**: set `pilot`, then `live` once the gate shows green (8 events in 30 days, 3 categories, 5 verified entities, 2 sources, 90% provenance).

Next sources (need organiser consent or an official API, not scraping):
- Aconchego House and Queer Lisbon list on Meetup (15 events). Ask the organisers to submit via `/organize` or a calendar feed.
- ILGA publishes an RSS feed ("Eventos do centro"). Converting it to a refreshing `ics`/`jsonld` source removes the manual re-import.
- Organisations to invite to claim profiles, with verified logo URLs: ILGA Portugal, rede ex aequo, Opus Diversidades, AMPLOS, Associação Plano i / Centro Gis, GAT / CheckpointLX, Queer Lisboa, Queer Porto, Variações, Aconchego House, Queer Lisbon, Porto Queer Network.

## CSV (verified on the linked pages 2026-12-18)

```csv
title,start,end,timezone,venue,url,category,price,description
Aro / Ace Chill,2026-12-19T15:00:00+00:00,2026-12-19T18:00:00+00:00,Europe/Lisbon,"Centro LGBTI+ (ILGA Portugal), Rua dos Fanqueiros 40, 1100-231 Lisboa",https://ilga-portugal.pt/centro-lgbti/programacao/aro-ace-chill-21/,community,0,Organised by ILGA Portugal – Grupo Aro/Ace. Source: ILGA Portugal Centro LGBTI+ programme.
rede ex aequo: Christmas dinner + social (Jantar de natal + convívio),2026-12-19T19:00:00+00:00,,Europe/Lisbon,"Centro LGBTI+ (ILGA Portugal), Rua dos Fanqueiros 40, 1100-231 Lisboa",https://ilga-portugal.pt/centro-lgbti/programacao/rede-ex-aequo-jantar-de-natal-convivio/,community,Bring-and-share food; for ages 16–30,Organised by rede ex aequo. Source: ILGA Portugal Centro LGBTI+ programme.
"Caminhadas com Histórias (walk): Santana, Torel e São José",2026-12-20T10:00:00+00:00,2026-12-20T14:00:00+00:00,Europe/Lisbon,"Memorial Dr. Sousa Martins (Campo Mártires da Pátria), None",https://ilga-portugal.pt/centro-lgbti/programacao/caminhadas-com-historias-santana-torel-e-sao-jose/,community,0,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
Natal Comunitário 2026 – Christmas Eve dinner,2026-12-24T18:00:00+00:00,,Europe/Lisbon,"Centro LGBTI+ (ILGA Portugal), Rua dos Fanqueiros 40, 1100-231 Lisboa",https://ilga-portugal.pt/centro-lgbti/programacao/natal-comunitario-2026-2/,community,Registration requested for meals,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
Natal Comunitário 2026 – Christmas Day lunch,2026-12-25T12:00:00+00:00,,Europe/Lisbon,"Centro LGBTI+ (ILGA Portugal), Rua dos Fanqueiros 40, 1100-231 Lisboa",https://ilga-portugal.pt/centro-lgbti/programacao/natal-comunitario-2026/,community,Registration requested for meals,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
ILGA-te à Leitura – reading group,2027-01-07T19:30:00+00:00,,Europe/Lisbon,"Centro LGBTI+ (ILGA Portugal) and online, Rua dos Fanqueiros 40, 1100-231 Lisboa",https://ilga-portugal.pt/centro-lgbti/programacao/grupo-de-leitura-62/,culture,,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
"Cores da Morte – LGBTI+ community group on death, grief and loss",2027-01-15T17:00:00+00:00,2027-01-15T19:00:00+00:00,Europe/Lisbon,"Centro LGBTI+ (ILGA Portugal), Rua dos Fanqueiros 40, 1100-231 Lisboa",https://ilga-portugal.pt/centro-lgbti/programacao/cores-da-morte-3/,wellbeing,0,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
"Caminhadas com Histórias (walk): Castelo, São Tiago e Santo André",2027-01-17T10:00:00+00:00,2027-01-17T14:00:00+00:00,Europe/Lisbon,"Largo das Portas do Sol (by the São Vicente statue), None",https://ilga-portugal.pt/centro-lgbti/programacao/caminhadas-com-historias-castelo-sao-tiago-e-santo-andre/,community,0,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
ILGA-te à Leitura – reading group,2027-02-04T19:30:00+00:00,,Europe/Lisbon,"Centro LGBTI+ (ILGA Portugal) and online, Rua dos Fanqueiros 40, 1100-231 Lisboa",https://ilga-portugal.pt/centro-lgbti/programacao/grupo-de-leitura-63/,culture,,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
"Caminhadas com Histórias (walk): Alameda, Praça de Londres e Alvalade",2027-02-14T10:00:00+00:00,2027-02-14T14:00:00+00:00,Europe/Lisbon,"Alameda metro station exit, None",https://ilga-portugal.pt/centro-lgbti/programacao/caminhadas-com-historias-alameda-praca-de-londres-e-alvalade/,community,0,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
ILGA-te à Leitura – reading group,2027-03-04T19:30:00+00:00,,Europe/Lisbon,"Centro LGBTI+ (ILGA Portugal) and online, Rua dos Fanqueiros 40, 1100-231 Lisboa",https://ilga-portugal.pt/centro-lgbti/programacao/grupo-de-leitura-64/,culture,,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
"Cores da Morte – LGBTI+ community group on death, grief and loss",2027-03-13T11:00:00+00:00,2027-03-13T13:00:00+00:00,Europe/Lisbon,"Centro LGBTI+ (ILGA Portugal), Rua dos Fanqueiros 40, 1100-231 Lisboa",https://ilga-portugal.pt/centro-lgbti/programacao/cores-da-morte-4/,wellbeing,0,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
Caminhadas com Histórias (walk): Belém,2027-03-21T10:00:00+00:00,2027-03-21T14:00:00+00:00,Europe/Lisbon,"Main entrance of Pastéis de Belém, None",https://ilga-portugal.pt/centro-lgbti/programacao/caminhadas-com-historias-belem/,community,0,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
ILGA-te à Leitura – reading group,2027-04-01T19:30:00+01:00,,Europe/Lisbon,"Centro LGBTI+ (ILGA Portugal) and online, Rua dos Fanqueiros 40, 1100-231 Lisboa",https://ilga-portugal.pt/centro-lgbti/programacao/grupo-de-leitura-65/,culture,,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
Caminhadas com Histórias (walk): Santa Apolónia e Xabregas,2027-04-18T10:00:00+01:00,2027-04-18T14:00:00+01:00,Europe/Lisbon,"Santa Apolónia railway station (river-side side door), None",https://ilga-portugal.pt/centro-lgbti/programacao/caminhadas-com-historias-santa-apolonia-e-xabregas/,community,0,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
"Cores da Morte – LGBTI+ community group on death, grief and loss",2027-04-23T17:00:00+01:00,2027-04-23T19:00:00+01:00,Europe/Lisbon,"Centro LGBTI+ (ILGA Portugal), Rua dos Fanqueiros 40, 1100-231 Lisboa",https://ilga-portugal.pt/centro-lgbti/programacao/cores-da-morte-5/,wellbeing,0,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
ILGA-te à Leitura – reading group,2027-05-06T19:30:00+01:00,,Europe/Lisbon,"Centro LGBTI+ (ILGA Portugal) and online, Rua dos Fanqueiros 40, 1100-231 Lisboa",https://ilga-portugal.pt/centro-lgbti/programacao/grupo-de-leitura-66/,culture,,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
Caminhadas com Histórias (walk): Paço do Lumiar e Lumiar,2027-05-23T10:00:00+01:00,2027-05-23T14:00:00+01:00,Europe/Lisbon,"Lumiar metro station exit, None",https://ilga-portugal.pt/centro-lgbti/programacao/caminhadas-com-historias-paco-do-lumiar-e-lumiar/,community,0,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
ILGA-te à Leitura – reading group,2027-06-03T19:30:00+01:00,,Europe/Lisbon,"Centro LGBTI+ (ILGA Portugal) and online, Rua dos Fanqueiros 40, 1100-231 Lisboa",https://ilga-portugal.pt/centro-lgbti/programacao/grupo-de-leitura-67/,culture,,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
"Cores da Morte – LGBTI+ community group on death, grief and loss",2027-06-05T11:00:00+01:00,2027-06-05T13:00:00+01:00,Europe/Lisbon,"Centro LGBTI+ (ILGA Portugal), Rua dos Fanqueiros 40, 1100-231 Lisboa",https://ilga-portugal.pt/centro-lgbti/programacao/cores-da-morte-6/,wellbeing,0,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
Caminhadas com Histórias (walk): Príncipe Real e São Bento,2027-06-13T10:00:00+01:00,2027-06-13T14:00:00+01:00,Europe/Lisbon,"Jardim do Príncipe Real (LGBTIphobia victims memorial), None",https://ilga-portugal.pt/centro-lgbti/programacao/caminhadas-com-historias-principe-real-e-sao-bento/,community,0,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
ILGA-te à Leitura – reading group,2027-07-01T19:30:00+01:00,,Europe/Lisbon,"Centro LGBTI+ (ILGA Portugal) and online, Rua dos Fanqueiros 40, 1100-231 Lisboa",https://ilga-portugal.pt/centro-lgbti/programacao/grupo-de-leitura-68/,culture,,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
"Cores da Morte – LGBTI+ community group on death, grief and loss",2027-07-16T17:00:00+01:00,2027-07-16T19:00:00+01:00,Europe/Lisbon,"Centro LGBTI+ (ILGA Portugal), Rua dos Fanqueiros 40, 1100-231 Lisboa",https://ilga-portugal.pt/centro-lgbti/programacao/cores-da-morte-7/,wellbeing,0,Organised by ILGA Portugal. Source: ILGA Portugal Centro LGBTI+ programme.
```
