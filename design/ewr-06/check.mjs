// Review examples only. Run: node --test design/ewr-06/check.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyExample, projectExample, validateExampleCatalog } from './reference-model.mjs';

const catalog = [{ revision: 'r1', sourceId: 'hollow', id: 'terms', title: 'Terms', kind: 'decision', scope: 'campaign', options: [
  { id: 'yes', label: 'Accept', disposition: 'choice' }, { id: 'no', label: 'Decline', disposition: 'choice' },
  { id: 'skip', label: 'Skipped', disposition: 'skipped' }, { id: 'na', label: 'Not applicable', disposition: 'notApplicable' },
] }, { revision: 'r1', sourceId: 'hollow', id: 'search', title: 'Search', kind: 'checklistItem', scope: 'session', options: [
  { id: 'done', label: 'Completed', disposition: 'choice' },
] }];
const sessions = [{ id: 's1', revision: 'r1', active: true }, { id: 's2', revision: 'r1', active: false }];
const initial = () => ({ version: 0, events: [], receipts: new Map() });
const cmd = (overrides = {}) => ({ mutationId: 'm1', expectedVersion: 0, sessionId: 's1', revision: 'r1',
  sourceId: 'hollow', definitionId: 'terms', type: 'record', optionId: 'yes', ...overrides });
const apply = (state, command, ss = sessions) => applyExample(state, catalog, ss, command);

test('campaign choices carry across sessions; session choices stay separate', () => {
  let state = apply(initial(), cmd());
  const nextSession = [{ ...sessions[0], active: false }, { ...sessions[1], active: true }];
  assert.throws(() => apply(state, cmd({ mutationId: 'm2', expectedVersion: 1, sessionId: 's2' }), nextSession), /correction/);
  state = apply(state, cmd({ mutationId: 'm3', expectedVersion: 1, definitionId: 'search', optionId: 'done' }));
  state = apply(state, cmd({ mutationId: 'm4', expectedVersion: 2, sessionId: 's2', definitionId: 'search', optionId: 'done' }), nextSession);
  assert.equal(projectExample(state.events).size, 3);
});

test('a revised publication does not inherit campaign choices automatically', () => {
  const first = apply(initial(), cmd());
  const revised = [...catalog, { ...catalog[0], revision: 'r2' }];
  const nextSession = [{ ...sessions[0], active: false }, { id: 's2', revision: 'r2', active: true }];
  const next = applyExample(first, revised, nextSession, cmd({ mutationId: 'm2', expectedVersion: 1, sessionId: 's2', revision: 'r2', optionId: 'no' }));
  assert.equal(projectExample(next.events).size, 2);
});

test('replay, correction after close and removal retain evidence', () => {
  const first = apply(initial(), cmd());
  assert.equal(apply(first, cmd()), first);
  assert.throws(() => apply(first, cmd({ optionId: 'no' })), /conflicting replay/);
  assert.throws(() => apply(first, cmd({ mutationId: 'other' })), /stale version/);
  const closed = [{ ...sessions[0], active: false }];
  assert.throws(() => apply(initial(), cmd(), closed), /session closed/);
  const corrected = apply(first, cmd({ mutationId: 'm2', expectedVersion: 1, type: 'correct', corrects: 'm1', optionId: 'no' }), closed);
  assert.equal([...projectExample(corrected.events).values()][0].label, 'Decline');
  const removal = cmd({ mutationId: 'm3', expectedVersion: 2, type: 'remove', corrects: 'm2', optionId: undefined });
  const removed = apply(corrected, removal, closed);
  assert.equal(projectExample(removed.events).size, 0);
  assert.equal(removed.events.length, 3);
  assert.equal(removed.events[0].label, 'Accept');
  assert.throws(() => apply(removed, { ...removal, mutationId: 'm4', expectedVersion: 3 }, closed), /stale target/);
});

test('negative choices, dispositions and unrecorded are distinct', () => {
  assert.equal(projectExample(initial().events).size, 0);
  for (const [optionId, disposition] of [['no', 'choice'], ['skip', 'skipped'], ['na', 'notApplicable']]) {
    const event = [...projectExample(apply(initial(), cmd({ optionId })).events).values()][0];
    assert.equal(event.optionId, optionId);
    assert.equal(event.disposition, disposition);
  }
});

test('reject mismatched revisions, forged options and duplicate definitions', () => {
  assert.throws(() => apply(initial(), cmd({ revision: 'r2' })), /revision/);
  assert.throws(() => apply(initial(), cmd({ optionId: 'forged' })), /option/);
  assert.throws(() => apply(initial(), cmd({ text: 'invented' })), /unexpected field/);
  assert.throws(() => validateExampleCatalog([...catalog, catalog[0]]), /duplicate/);
  assert.throws(() => validateExampleCatalog([{ ...catalog[0], options: [catalog[0].options[0], catalog[0].options[0]] }]), /options/);
});
