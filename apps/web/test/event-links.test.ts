import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directions, eventLinks } from '../src/lib/eventLinks.ts';

test('shares only the public event path with no session or invitation details', () => {
  const { url, whatsapp } = eventLinks('https://openpride.run/invite?token=secret#private', 'são & festa');
  assert.equal(url, 'https://openpride.run/events/s%C3%A3o%20%26%20festa');
  assert.equal(new URL(whatsapp).searchParams.get('text'), url);
});

test('each provider receives a destination and no origin', () => {
  const links = directions(38.7, -9.1);
  for (const [href, key] of [[links.apple, 'daddr'], [links.google, 'destination'], [links.citymapper, 'endcoord']]) {
    const params = new URL(href!).searchParams;
    params.delete('api');
    assert.deepEqual([...params], [[key, '38.7,-9.1']]);
  }
});
