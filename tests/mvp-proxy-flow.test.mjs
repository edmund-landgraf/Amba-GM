import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { postgresCampaignApi } from '../server/routes/postgres-campaign-api.mjs';
import { openCampaignRepository, CampaignConflict } from '../server/storage/campaign-repository.mjs';

// Exercises the real GM proxy without network access. The simulated AMBA
// authority uses disposable SQLite; this does not verify PostgreSQL or auth.
test('MVP proxy flow preserves campaign state across upstream reopen and isolates owners', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'gm-mvp-proxy-'));
  const db = join(dir, 'fixture.sqlite');
  let repository = openCampaignRepository(db);
  t.after(() => { repository.close(); rmSync(dir, { recursive: true, force: true }); });
  const grants = new Map();
  const origin = 'https://gm.example';
  const endpoint = 'https://amba.example/api/v1/gm-runtime/execute';
  let unavailable = false;
  const handler = postgresCampaignApi({ endpoint, audience: origin, fetchImpl: async (url, options) => {
    assert.equal(url, endpoint);
    assert.deepEqual(Object.keys(options.headers).sort(), ['Accept', 'Content-Type', 'Origin']);
    assert.equal(options.headers.Origin, origin);
    assert.equal(options.redirect, 'error');
    if (unavailable) throw new Error('offline');
    const grant = grants.get(JSON.parse(options.body).token);
    if (!grant) return Response.json({ error: 'Invalid grant' }, { status: 401 });
    try { return Response.json({ result: repository.execute(grant) }); }
    catch (error) {
      if (error instanceof CampaignConflict) return Response.json({ error: error.message }, { status: 409 });
      throw error;
    }
  } });
  async function execute(owner, operation) {
    const token = 'fixture-' + grants.size;
    grants.set(token, { sub: owner, moduleId: 'module', operation });
    const request = Readable.from([Buffer.from(JSON.stringify({ token }))]);
    request.method = 'POST';
    request.headers = { origin, 'content-type': 'application/json', cookie: 'private=fixture' };
    let status, body;
    await handler(request, { writeHead(code) { status = code; }, end(value) { body = JSON.parse(value); } });
    return { status, ...body };
  }
  const revision = '2026-12-15T00:00:00Z';
  const created = await execute('a', { action: 'create', id: 'campaign', name: 'Fixture', revision });
  assert.equal(created.status, 200);
  let campaign = created.result;
  const change = command => ({ action: 'change', id: campaign.id, revision, expectedVersion: campaign.version, command });
  async function update(command) {
    const result = await execute('a', change(command));
    assert.equal(result.status, 200);
    campaign = result.result;
  }
  await update({ type: 'setParty', partyPcIds: ['pc'] });
  await update({ type: 'start', sessionId: 's1', pageId: 'act' });
  const table = { id: 'check', title: 'Shrine', degrees: { success: 'Found', failure: 'Hidden' } };
  const accept = change({ type: 'accept', sessionId: 's1', key: 'outcome', pageId: 'room', table, actor: 'PC', pcId: 'pc', degree: 'success' });
  const accepted = await execute('a', accept);
  assert.equal(accepted.status, 200);
  campaign = accepted.result;
  assert.equal((await execute('a', accept)).status, 409);
  repository.close();
  repository = openCampaignRepository(db);
  assert.deepEqual((await execute('a', { action: 'list' })).result, [campaign]);
  assert.deepEqual((await execute('b', { action: 'list' })).result, []);
  assert.equal((await execute('b', change({ type: 'setParty', partyPcIds: [] }))).status, 409);
  await update({ type: 'correct', key: 'outcome', pageId: 'room', table, degree: 'failure' });
  assert.equal(campaign.outcomes[0].outcomeText, 'Hidden');
  await update({ type: 'remove', key: 'outcome' });
  await update({ type: 'end', sessionId: 's1' });
  assert.deepEqual(campaign.outcomes, []);
  assert.deepEqual(campaign.partyPcIds, ['pc']);
  unavailable = true;
  assert.equal((await execute('a', { action: 'list' })).status, 502);
});
