# Show the helplines of Portugal first on the support page

STATUS: pending
OWNER: none
UPDATED: 2026-12-29T18:46:58Z
DONE: OPENGROUP-SOCIAL-3 checked the live page and the official sources on 29 December 2026. No product change made.
NEXT: Add phone, hours, source and check date to resources, then add the six Portuguese lines.
BLOCKER: none
REF: OPRIDE-SOC-001, [finding](../findings/social-crisis-lines-portugal.md), apps/api/src/seed.ts, apps/web/src/pages/Resources.tsx

## Request

1. **Contacts.** Resources can hold a phone number, a WhatsApp or SMS number, hours, the source address and the date it was checked. The number is a call link of full touch size.
2. **Portugal.** Add the six lines in the finding. Read each source again on the day of the release and copy the hours as written. Put the first three in "Crise".
3. **Order.** Show the visitor's country first, then Europe and global services. Lines for the United States appear last for a visitor in Portugal, with their country in the title line. Use the page language and a country choice. Do not ask for location.
4. **Language.** Descriptions follow the page language.
5. **Holiday hours.** An entry can carry a dated note, which disappears after its last day.
6. **Spain and the United Kingdom.** Add their national lines the same way, only after reading an official source.

Do not record who opens this page or taps a number.

## Acceptance

- In Portuguese, "Crise" shows 1411 first, with "24 horas" and a working call link.
- Each phone number has a source address and a check date.
- No English description shows on the Portuguese or Spanish page.
- The danger box with 112 stays above everything.
- Apps that use the same list still open it.

## After release

Tell SOCIAL the deployed revision. SOCIAL compares every number with its source before any post.
