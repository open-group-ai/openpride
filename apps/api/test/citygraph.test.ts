import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeQualityScore, completenessOf, freshnessOf, MIN_LISTINGS_FOR_LAUNCH } from '../src/lib/cityGraph.ts';
import { hashLinkToken, inviteExpiry, inviteState, isLinkToken, newLinkToken } from '../src/lib/linkTokens.ts';
import { TOOLS, TOOL_REGISTRY, extractDraftFallback } from '../src/ai/tools.ts';
import { TRANSITIONS, canTransition, resolveRefs, backoffMs, legacyStatus } from '../src/ai/workflows.ts';
import { WORKFLOWS, buildItinerary, weekendWindow } from '../src/ai/workflowDefs.ts';
import { openMediaCapabilities, openPartyCapabilities, probeOpenParty } from '../src/lib/integrations.ts';
import { icsForPlan } from '../src/lib/ics.ts';
import { WORKFLOW_NAMES, WORKFLOW_STATES, passportEntryInputSchema, planItemInputSchema, workflowInputSchemas, correctionInputSchema } from '@openpride/shared';

const NOW = new Date('2026-12-05T12:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86400_000);

test('freshness follows per-kind policy windows', () => {
  assert.equal(freshnessOf('event', daysAgo(3), NOW), 'fresh');
  assert.equal(freshnessOf('event', daysAgo(20), NOW), 'aging');
  assert.equal(freshnessOf('event', daysAgo(40), NOW), 'stale');
  assert.equal(freshnessOf('place', daysAgo(100), NOW), 'fresh');
  assert.equal(freshnessOf('resource', null, NOW), 'unknown');
});

test('quality score uses completeness, freshness and source confidence only', () => {
  assert.equal(computeQualityScore([], NOW).score, 0);
  const perfect = Array.from({ length: MIN_LISTINGS_FOR_LAUNCH }, () => ({ kind: 'place' as const, completeness: 1, checkedAt: daysAgo(1), trust: 'source_verified' }));
  const q1 = computeQualityScore(perfect, NOW);
  assert.equal(q1.score, 100); assert.equal(q1.meetsMinimumDensity, true); assert.equal(q1.basis, 'data_completeness_freshness_source_confidence');
  const weak = computeQualityScore([{ kind: 'event', completeness: 0.5, checkedAt: daysAgo(60), trust: 'unverified' }], NOW);
  assert.equal(weak.freshness, 0); assert.equal(weak.sourceConfidence, 0.1); assert.equal(weak.score, Math.round(100 * (0.35 * 0.5 + 0.3 * 0.1)));
  assert.equal(weak.meetsMinimumDensity, false);
  // Inputs carry no member data at all: the function signature has no place for it.
  assert.deepEqual(Object.keys(perfect[0]).sort(), ['checkedAt', 'completeness', 'kind', 'trust']);
  assert.equal(completenessOf({ a: 'x', b: '', c: [], d: {}, e: 0 }, ['a', 'b', 'c', 'd', 'e']), 0.4);
});

test('invite tokens: only hashes stored, expiry, revocation and use limits', () => {
  const t = newLinkToken();
  assert.ok(isLinkToken(t.raw)); assert.equal(t.hash, hashLinkToken(t.raw)); assert.notEqual(t.hash, t.raw); assert.match(t.hash, /^[0-9a-f]{64}$/);
  assert.notEqual(newLinkToken().raw, t.raw);
  assert.equal(isLinkToken('../etc/passwd'), false); assert.equal(isLinkToken('short'), false);
  const base = { expires_at: new Date(NOW.getTime() + 3600_000), revoked_at: null, max_uses: 2, uses: 0 };
  assert.equal(inviteState(base, NOW), 'ok');
  assert.equal(inviteState({ ...base, uses: 2 }, NOW), 'exhausted');
  assert.equal(inviteState({ ...base, expires_at: NOW }, NOW), 'expired');
  assert.equal(inviteState({ ...base, revoked_at: NOW }, NOW), 'revoked');
  assert.equal(inviteExpiry(5000, NOW).getTime() - NOW.getTime(), 720 * 3600_000); // clamped to 30 days
  assert.equal(inviteExpiry(0, NOW).getTime() - NOW.getTime(), 3600_000);
});

test('tool registry: typed schemas, scopes, providers; every write requires confirmation', () => {
  assert.equal(Object.keys(TOOL_REGISTRY).length, TOOLS.length);
  for (const t of TOOLS) {
    assert.ok(t.input && t.output && t.provider && t.scope, t.name);
    assert.ok(t.timeoutMs > 0 && t.maxAttempts >= 1 && t.maxAttempts <= 3, t.name);
    if (t.write) assert.equal(t.requiresConfirmation, true, `${t.name} must require confirmation`);
  }
  assert.equal(TOOL_REGISTRY['openmedia.publish_campaign'].write, true);
  assert.deepEqual(TOOL_REGISTRY['openmedia.publish_campaign'].capability, { app: 'openmedia', capability: 'publishing' });
  assert.ok(TOOL_REGISTRY['plans.create_invite_link'].secretOutputKeys?.includes('token'));
  const plan = TOOL_REGISTRY['plans.create_private'].input;
  assert.equal(plan.safeParse({ title: 'x', startsOn: '2026-12-11', endsOn: null, cityId: null, items: [{ kind: 'event', refId: 'not-a-uuid' }] }).success, false);
  assert.equal(plan.safeParse({ title: 'x', startsOn: null, endsOn: null, cityId: null, items: [{ kind: 'note', note: 'hi' }] }).success, true);
  // Every workflow only proposes registered write tools.
  for (const name of WORKFLOW_NAMES) for (const w of WORKFLOWS[name].writes) assert.equal(TOOL_REGISTRY[w]?.write, true, `${name} → ${w}`);
});

test('workflow state machine transitions', () => {
  assert.deepEqual(Object.keys(TRANSITIONS).sort(), [...WORKFLOW_STATES].sort());
  assert.ok(canTransition('planning', 'awaiting_confirmation'));
  assert.ok(canTransition('awaiting_confirmation', 'executing'));
  assert.ok(canTransition('executing', 'verifying'));
  assert.ok(canTransition('verifying', 'completed'));
  assert.ok(canTransition('failed', 'executing')); // resume
  assert.ok(canTransition('executing', 'cancelled')); // cooperative cancel
  assert.ok(!canTransition('planning', 'executing')); // never execute without approval
  assert.ok(!canTransition('awaiting_confirmation', 'completed'));
  assert.ok(!canTransition('executing', 'completed')); // never complete without verification
  assert.ok(!canTransition('completed', 'executing'));
  assert.ok(!canTransition('cancelled', 'executing'));
  assert.equal(legacyStatus('verifying'), 'running');
  assert.deepEqual(resolveRefs({ planId: '$step:3.planId', n: 1 }, new Map([[3, { planId: 'p1' }]])), { planId: 'p1', n: 1 });
  assert.throws(() => resolveRefs({ planId: '$step:4.planId' }, new Map()), /dependency_not_completed/);
  assert.ok(backoffMs(1) < backoffMs(2) && backoffMs(10) <= 2000);
});

test('itinerary is chronological, non-overlapping and never guesses prices', () => {
  const ev = (id: string, s: string, e: string | null, cost: number | null, free = false) =>
    ({ id, title: id, starts_at: s, ends_at: e, is_free: free, cost_min: cost, currency: 'EUR', url: `u/${id}` });
  const it = buildItinerary([
    ev('b', '2026-12-11T20:00:00Z', '2026-12-11T23:00:00Z', 10),
    ev('a', '2026-12-11T17:00:00Z', null, null, true),
    ev('c', '2026-12-11T21:00:00Z', '2026-12-11T22:00:00Z', 5), // overlaps b
    ev('d', '2026-12-12T12:00:00Z', '2026-12-12T14:00:00Z', null),
  ]);
  assert.deepEqual(it.slots.map((s) => s.eventId), ['a', 'b', 'd']);
  assert.equal(it.slots[0].endEstimated, true);
  assert.deepEqual(it.dropped, [{ eventId: 'c', reason: 'overlap' }]);
  assert.equal(it.estimatedMinCost, 10); assert.equal(it.unknownPrices, 1);
  const w = weekendWindow(new Date('2026-12-09T10:00:00Z')); // Wednesday
  assert.deepEqual(w, { from: '2026-12-11', to: '2026-12-13' });
  assert.deepEqual(weekendWindow(new Date('2026-12-12T10:00:00Z')), { from: '2026-12-12', to: '2026-12-13' }); // Saturday
});

test('deterministic draft extraction marks uncertainty and never invents', () => {
  const r = extractDraftFallback('Drag Bingo Night\nFun evening in Lisboa\n2027-01-15 21:00\nEntrada livre', null);
  assert.equal(r.draft.title, 'Drag Bingo Night'); assert.equal(r.draft.city, 'Lisboa'); assert.equal(r.draft.country, 'PT');
  assert.equal(r.draft.starts_at, '2027-01-15T21:00:00.000Z'); assert.equal(r.draft.is_free, true);
  assert.ok(r.missing.includes('category')); assert.equal(r.draft.venue_name, null);
});

test('integration capabilities are reported truthfully', () => {
  const ok = openPartyCapabilities({ ok: true, status: 200 }, { ok: true, status: 200 });
  const cap = Object.fromEntries(ok.rows.map((r) => [r.capability, r.status]));
  assert.equal(cap.event_discovery, 'available');
  for (const c of ['rsvp', 'tickets', 'waitlist', 'webhooks']) assert.equal(cap[c], 'unavailable');
  assert.equal(openPartyCapabilities({ ok: true, status: 200 }, { ok: false, status: 503 }).rows[0].status, 'degraded');
  assert.equal(openPartyCapabilities({ ok: false, status: 0 }, { ok: false, status: 0 }).status, 'unavailable');
  const om = Object.fromEntries(openMediaCapabilities({ ok: true, status: 200 }).rows.map((r) => [r.capability, r.status]));
  assert.equal(om.health, 'available');
  for (const c of ['account_linking', 'profiles', 'campaigns']) assert.equal(om[c], 'not_configured');
});

test('shared schemas: passport, plan items, workflows, corrections', () => {
  assert.equal(passportEntryInputSchema.safeParse({ kind: 'checkin_self', title: 'x', refKind: 'place' }).success, false); // ref pair
  assert.equal(passportEntryInputSchema.safeParse({ kind: 'note', title: 'x' }).success, true);
  assert.equal(planItemInputSchema.safeParse({ kind: 'event' }).success, false);
  assert.equal(planItemInputSchema.safeParse({ kind: 'note', startsAt: '2026-12-11T20:00:00Z', endsAt: '2026-12-11T19:00:00Z' }).success, false);
  assert.equal(workflowInputSchemas.organize_event.safeParse({}).success, false);
  assert.equal(workflowInputSchemas.plan_weekend.safeParse({ city: 'Lisboa', categories: ['pride'] }).success, true);
  assert.equal(correctionInputSchema.safeParse({ entityKind: 'user', entityId: '00000000-0000-0000-0000-000000000000', kind: 'stale', body: 'hello' }).success, false);
});

test('plan ICS includes only timed items', () => {
  const ics = icsForPlan({ id: 'p', title: 'Weekend' }, [
    { id: 'a', title: 'Picnic', starts_at: '2026-12-11T12:00:00Z', ends_at: null, location: 'Park, Lisboa', url: 'https://x/e', note: null },
    { id: 'b', title: 'Untimed place', starts_at: null, ends_at: null },
  ]);
  assert.match(ics, /UID:plan-p-a@openpride.run/); assert.doesNotMatch(ics, /Untimed/); assert.match(ics, /DTEND:20261211T140000Z/);
});

test('OpenParty hand-off needs a published sample and its canonical HTML page', async () => {
  const health = { ok: true, status: 200, body: { status: 'ok' } };
  const event = { id: '1', title: 'Market', slug: 'market', status: 'published', is_demo: 0 };
  const list = (items: unknown[]) => ({ ok: true, status: 200, body: { items } });
  const noRead = async () => assert.fail('unexpected event fetch');
  for (const response of [health, list([null]), list([{ ...event, slug: '../' }]), list([{ ...event, is_demo: 1 }])]) {
    assert.equal((await probeOpenParty(health, response, noRead)).rows[0].status, 'degraded');
  }
  assert.equal((await probeOpenParty({ ...health, body: null }, list([event]), noRead)).status, 'unavailable');
  const empty = await probeOpenParty(health, list([]), noRead);
  assert.equal(empty.rows[0].status, 'available');
  assert.equal(empty.rows[1].status, 'degraded');
  for (const page of [null, { status: 200, contentType: 'text/html', body: '<link rel="canonical" href="https://example.org/">' }]) {
    const result = await probeOpenParty(health, list([event]), async () => page);
    assert.equal(result.rows[1].status, 'degraded');
    assert.equal(result.status, 'degraded');
  }
  const result = await probeOpenParty(health, list([event]), async (url, opts) => {
    assert.equal(opts?.maxRedirects, 0);
    assert.ok(url.endsWith('/events/market'));
    return { status: 200, contentType: 'text/html; charset=utf-8', body: `<link rel="canonical" href="${url}">` };
  });
  assert.equal(result.rows[1].status, 'available');
  assert.equal(result.status, 'partial');
});
