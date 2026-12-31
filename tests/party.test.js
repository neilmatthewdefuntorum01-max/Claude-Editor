import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newYear, PARTY, partyAsked } from '../docs/js/party.js';
import { route } from '../docs/js/office.js';
import { parseCommand } from '../docs/js/brain.js';

test('the New Year season', () => {
  assert.deepEqual([[2026, 11, 25], [2026, 11, 26], [2026, 11, 31], [2027, 0, 1], [2027, 0, 6], [2027, 0, 7], [2027, 5, 1]].map((d) => newYear(new Date(...d))), [0, 2027, 2027, 2027, 2027, 0, 0]);
});
test('a request for fireworks, and video topics that are not one', () => {
  for (const t of ['Fireworks!', 'light the fireworks', 'Sachi, magsindi kayo ng paputok', 'new year show', 'Happy New Year!', 'Manigong Bagong Taon']) assert.equal(partyAsked(t), 'on', t);
  for (const t of ['stop the fireworks', 'tama na ang paputok']) assert.equal(partyAsked(t), 'off', t);
  for (const t of ['make a video about fireworks', 'history of fireworks', 'paputok sa Bocaue video', 'new year']) assert.equal(partyAsked(t), '', t);
});
test('twelve different spots, all reachable on foot', () => {
  assert.equal(Object.keys(PARTY).length, 12); assert.equal(new Set(Object.values(PARTY).map((s) => s.at.join())).size, 12);
  for (const id of Object.keys(PARTY)) assert.equal(route('fluppy', id).at(-1), id);
});
test('asking for voices, and videos that only mention them', () => {
  assert.equal(parseCommand('Give each character a different voice').action, 'voices'); assert.equal(parseCommand('lagyan ng boses').action, 'voices');
  assert.notEqual(parseCommand('make a video about famous voices').action, 'voices'); assert.notEqual(parseCommand('gawan mo ng video ang boses ng masa').action, 'voices');
});
