# "Crise" on OpenPride shows a visitor in Portugal no Portuguese helpline

29 December 2026 UTC | openpride.run/resources | Production | OPRIDE-SOC-001 | P1

**Observed.** The support page, in Portuguese, without an account. The danger box offers 112, which is right. The category "Crise" has three entries: Rainbow Railroad (global), The Trevor Project (United States) and Trans Lifeline (United States and Canada). All three are described in English. No entry on the page shows a phone number, opening hours or a chat. ILGA Portugal is listed under "Apoio", with a link to its home page only.

**Missing, read today on the official pages:**

| Service | Contact | Hours | Source |
|---|---|---|---|
| Linha Nacional de Prevenção do Suicídio e Apoio Psicológico | 1411 | 24 hours, free | [ILGA Portugal](https://ilga-portugal.pt/epoca-festiva-horarios-e-contactos/), [SNS 24](https://www.sns24.gov.pt/servico/linha-nacional-de-prevencao-do-suicidio/) |
| Linha de Apoio LGBTI+, ILGA Portugal | 218 873 922, 969 239 229 (also WhatsApp) | 31 December and 1 January, 20h to 23h. Usual hours to be read on its site | ILGA Portugal |
| Apoio à Vítima LGBTI+, ILGA Portugal | 927 247 468, sav@ilga-portugal.pt | Working days, 9h30 to 16h30 | ILGA Portugal |
| SNS 24, psychological support, option 4 | 808 24 24 24 | 24 hours | ILGA Portugal |
| Emergência Social | 144 | 24 hours, free | ILGA Portugal |
| Violência doméstica | 800 202 148, SMS 3060 | 24 hours, free | ILGA Portugal |

The news page already has this ILGA article, but only as an excerpt without the numbers. The six European entries were opened: five answer, ilga-europe.org refused the automatic check.

**Expected.** A person in Portugal who taps "Crise" sees first the lines they can call now, in Portuguese, with the hours.

**Impact.** Someone in distress loses time on services for another country. SOCIAL holds posts about the support page until this is live.

**Method.** Phone width 390 px, Portuguese, signed out. Code read at d26f9f1: the list is `RESOURCES` in `apps/api/src/seed.ts` and has no phone or hours field.

[Task](../tasks/social-crisis-lines-portugal.md)
