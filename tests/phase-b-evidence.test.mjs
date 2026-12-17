import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { inspectProcess, inspectRevision, parseSettings, probeStatus } from '../tools/phase-b-evidence.mjs';

test('checkout revision evidence uses read-only git commands and reports tracked changes', () => {
  const checkout = resolve('fixture-checkout'), sha = 'a'.repeat(40), calls = [];
  const result = inspectRevision(checkout, (command, args, options) => {
    calls.push({ command, args, options });
    return args.includes('rev-parse') ? sha + '\n' : ' M tracked.js\n';
  });
  assert.deepEqual(result, { sha, trackedDirty: true });
  assert.equal(calls.length, 2);
  assert.ok(calls.every(c => c.command === 'git' && c.options.env.GIT_OPTIONAL_LOCKS === '0'));
  assert.ok(calls[1].args.includes('--untracked-files=no'));
});

test('unavailable or invalid revision evidence is unknown, never clean', () => {
  const checkout = resolve('fixture-checkout');
  assert.deepEqual(inspectRevision(checkout, () => { throw new Error('git unavailable'); }), { sha: null, trackedDirty: null });
  assert.deepEqual(inspectRevision(checkout, () => 'unexpected output'), { sha: null, trackedDirty: null });
  assert.throws(() => inspectRevision('relative'), /absolute checkout/);
});

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'phase-b-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const checkout = join(root, 'checkout'), proc = join(root, 'proc'), pid = join(proc, '123'), data = join(root, 'legacy');
  for (const path of [checkout, join(pid, 'fd'), data]) mkdirSync(path, { recursive: true });
  symlinkSync(checkout, join(pid, 'cwd'));
  writeFileSync(join(pid, 'stat'), '123 (node) S ' + Array(18).fill('0').join(' ') + ' 12345 0');
  writeFileSync(join(pid, 'environ'), 'HOME=' + root + '\0AMBA_GM_RUNTIME_BACKEND=postgres\0AMBA_GM_RUNTIME_SECRET=' + 'a'.repeat(64) + '\0');
  writeFileSync(join(checkout, '.env'), 'AMBA_GM_RUNTIME_BACKEND=sqlite\nAMBA_GM_DATA_DIR=' + data + '\n');
  return { root, checkout, proc, pid, data };
}

test('launch precedence, redaction and no legacy artifact', t => {
  const f = fixture(t), result = inspectProcess(123, f.checkout, f.proc);
  assert.equal(result.backendCandidate, 'postgres');
  assert.equal(result.signingSecretConfigured, true);
  assert.equal(JSON.stringify(result).includes('a'.repeat(64)), false);
  assert.equal(result.sqliteInventory.artifacts.length, 0);
  assert.equal(result.sqliteInventory.fdScanComplete, true);
});
test('shadowed directory, WAL, deleted open descriptor detected without database writes', t => {
  const f = fixture(t), wal = join(f.data, 'campaigns.sqlite-wal');
  writeFileSync(wal, 'fixture');
  symlinkSync(join(f.data, 'campaigns.sqlite (deleted)'), join(f.pid, 'fd', '4'));
  const result = inspectProcess(123, f.checkout, f.proc);
  assert.deepEqual(result.sqliteInventory.artifacts, [wal]);
  assert.equal(result.sqliteInventory.sqliteFdCount, 1);
});
test('missing permissions or process and unsafe paths do not report clean evidence', t => {
  const f = fixture(t);
  assert.throws(() => inspectProcess(999, f.checkout, f.proc));
  assert.throws(() => inspectProcess('../123', f.checkout, f.proc));
  assert.throws(() => inspectProcess(123, 'relative', f.proc));
});
test('parser ignores unrelated values, retains duplicate historical directories', () => {
  const values = parseSettings('PASSWORD=secret\nAMBA_GM_DATA_DIR=/first\nAMBA_GM_DATA_DIR=/second');
  assert.deepEqual([...values], [['AMBA_GM_DATA_DIR', ['/first', '/second']]]);
});
test('status accepts only recognized persistence and handles failure', async () => {
  assert.equal(await probeStatus('https://fixture.invalid', async () => ({ ok: true, json: async () => ({ persistence: 'postgres' }) })), 'postgres');
  assert.equal(await probeStatus('https://fixture.invalid', async () => ({ ok: true, json: async () => ({ persistence: 'wrong' }) })), 'invalid');
  assert.equal(await probeStatus('https://fixture.invalid', async () => { throw new Error('DNS'); }), 'unavailable');
});
