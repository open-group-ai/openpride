# Real Lisboa supply: reviewed import of public community events

STATUS: pending
OWNER: codex
UPDATED: 2026-12-27T14:56:03Z
DONE: ILGA Portugal's programme now imports straight from its site: 20 future dates read correctly on 2026-12-27, one contradictory post held. Admin, Sources, Add source fills in ILGA or Agenda Cultural de Lisboa with one press, then refreshes daily. New dates always wait for a person. The pasted CSV below is no longer needed.
NEXT: Codex runs the source review: sign in at openpride.run/admin, add both sources, review their terms, preview and commit. Then appoint one Lisboa steward who agreed and check the launch gate.
BLOCKER: Approval needs a signed-in admin account that passes `requireHumanAdmin`; the check stays in place. The owner gave this review to Codex on 2026-12-27. No admin had signed in to production by the last check. Agenda Cultural de Lisboa answered HTTP 520 on 2026-12-27; retry when its site recovers.
REF: https://ilga-portugal.pt/centro-lgbti/programacao/ https://openpride.run/admin https://dev.openpride.run/admin apps/api/src/routes/admin-graph.ts apps/api/src/lib/cityReadiness.ts

---

## Steps (about 2 minutes)

1. Open **Admin, Launch, Lisboa, Add source** and press **ILGA Portugal, Centro LGBTI+**. Save.
2. **Review terms**: check the site's rules and record what you found. Only the title, time, place and link are kept.
3. **Import, Preview**. Check the dates, then approve with a reason.
4. Repeat for **Agenda Cultural de Lisboa**.
5. Appoint one steward who agreed, then set the city to `pilot` when the gate is green.

Next sources (need organiser consent or an official API, not scraping):
- Aconchego House and Queer Lisbon list on Meetup (15 events). Ask the organisers to submit via `/organize` or a calendar feed.
- Organisations to invite to claim profiles, with verified logo URLs: ILGA Portugal, rede ex aequo, Opus Diversidades, AMPLOS, Associação Plano i / Centro Gis, GAT / CheckpointLX, Queer Lisboa, Queer Porto, Variações, Aconchego House, Queer Lisbon, Porto Queer Network.
