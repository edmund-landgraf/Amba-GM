// Read-only Linux evidence collector. This cannot approve the cutover.
import { readFileSync, readlinkSync, readdirSync, lstatSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, isAbsolute, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const origin = 'https://amba-gm.unwhelm.online';
const api = 'https://amba.unwhelm.online/api/v1';
const sqliteNames = ['campaigns.sqlite', 'campaigns.sqlite-wal', 'campaigns.sqlite-shm', 'campaigns.sqlite-journal'];
const fields = new Set(['AMBA_GM_RUNTIME_BACKEND', 'AMBA_GM_RUNTIME_ORIGIN', 'AMBA_GM_API_BASE', 'AMBA_GM_DATA_DIR', 'AMBA_GM_RUNTIME_SECRET', 'HOME', 'PORT']);

// Checkout state is evidence only. It cannot prove which code a running
// process loaded before a checkout changed. Never fetch or modify Git state.
export function inspectRevision(checkout, run = execFileSync) {
  if (!isAbsolute(checkout)) throw new Error('absolute checkout required');
  const git = args => run('git', ['-c', 'core.fsmonitor=false', '-C', checkout, ...args], {
    encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
  }).trim();
  try {
    const sha = git(['rev-parse', '--verify', 'HEAD']);
    if (!/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(sha)) throw new Error('invalid revision');
    const trackedDirty = Boolean(git(['status', '--porcelain=v1', '--untracked-files=no']));
    return { sha, trackedDirty };
  } catch { return { sha: null, trackedDirty: null }; }
}

export function parseSettings(text, separator = /\r?\n/) {
  const values = new Map();
  for (const line of text.split(separator)) {
    const i = line.indexOf('=');
    const key = line.slice(0, i).trim();
    if (i < 1 || !fields.has(key)) continue;
    const entries = values.get(key) || [];
    entries.push(line.slice(i + 1).trim());
    values.set(key, entries);
  }
  return values;
}

function optionalFile(path) {
  try {
    if (!lstatSync(path).isFile()) throw new Error('not a regular file');
    return readFileSync(path, 'utf8');
  } catch (e) { if (e.code === 'ENOENT') return ''; throw e; }
}

export function inspectProcess(pid, checkout, procRoot = '/proc') {
  if (!/^[1-9]\d*$/.test(String(pid)) || !isAbsolute(checkout)) throw new Error('PID and absolute checkout required');
  const dir = resolve(procRoot, String(pid));
  const start = () => readFileSync(resolve(dir, 'stat'), 'utf8').split(') ').at(-1).split(' ')[19];
  const before = start();
  const cwd = readlinkSync(resolve(dir, 'cwd'));
  if (!isAbsolute(cwd) || cwd.endsWith(' (deleted)')) throw new Error('unknown process cwd');
  const env = parseSettings(readFileSync(resolve(dir, 'environ'), 'utf8'), /\0/);
  const configs = [...new Set([resolve(checkout, '.env'), resolve(cwd, '.env')])].map(path => parseSettings(optionalFile(path)));
  // /proc/environ is the launch environment, NOT a proof of live process.env.
  const candidate = key => env.get(key)?.[0] ?? configs[0].get(key)?.[0];
  const dirs = new Set([resolve(checkout, '.data'), resolve(cwd, '.data')]);
  const addDir = raw => {
    if (!raw) return;
    for (const value of /^(['"]).*\1$/.test(raw) ? [raw, raw.slice(1, -1)] : [raw]) {
      for (const base of [checkout, cwd]) dirs.add(resolve(base, value));
    }
  };
  const homes = env.get('HOME') || [];
  for (const home of homes) if (isAbsolute(home)) dirs.add(resolve(home, 'amba-gm-data'));
  for (const config of [env, ...configs]) for (const value of config.get('AMBA_GM_DATA_DIR') || []) addDir(value);
  const artifacts = [];
  for (const path of dirs) {
    try { if (!statSync(path).isDirectory()) throw new Error('invalid data directory'); }
    catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    for (const name of sqliteNames) {
      try { lstatSync(resolve(path, name)); artifacts.push(resolve(path, name)); }
      catch (e) { if (e.code !== 'ENOENT') throw e; }
    }
  }
  let fdScanComplete = true, sqliteFdCount = 0;
  for (const fd of readdirSync(resolve(dir, 'fd'))) {
    try {
      const target = readlinkSync(resolve(dir, 'fd', fd)).replace(/ \(deleted\)$/, '');
      if (sqliteNames.includes(basename(target))) sqliteFdCount++;
    } catch { fdScanComplete = false; }
  }
  if (!before || start() !== before) throw new Error('process identity changed');
  const backend = candidate('AMBA_GM_RUNTIME_BACKEND');
  return {
    pid: Number(pid), cwd, checkout,
    checkoutRevision: inspectRevision(checkout),
    cwdRevision: cwd === resolve(checkout) ? null : inspectRevision(cwd),
    configurationSource: 'launch environment plus current .env; not effective runtime proof',
    backendCandidate: ['postgres', 'sqlite'].includes(backend) ? backend : 'unknown',
    expectedOrigin: candidate('AMBA_GM_RUNTIME_ORIGIN') === origin,
    expectedApiBase: candidate('AMBA_GM_API_BASE') === api,
    signingSecretConfigured: /^[a-f0-9]{64}$/i.test(candidate('AMBA_GM_RUNTIME_SECRET') || ''),
    sqliteInventory: { knownPathsChecked: dirs.size, serviceHomeKnown: homes.some(isAbsolute), artifacts, fdScanComplete, sqliteFdCount },
  };
}

export async function probeStatus(url, request = fetch) {
  try {
    const response = await request(url, { redirect: 'error', signal: AbortSignal.timeout(5000), headers: { Accept: 'application/json' } });
    if (!response.ok) return 'unavailable';
    const value = (await response.json())?.persistence;
    return ['postgres', 'sqlite', 'none'].includes(value) ? value : 'invalid';
  } catch { return 'unavailable'; }
}

export async function main(args) {
  if (args.length !== 4) throw new Error('usage');
  const [gmPid, gmCheckout, ambaPid, ambaCheckout] = args;
  const gm = inspectProcess(gmPid, gmCheckout);
  const amba = inspectProcess(ambaPid, ambaCheckout);
  const publicStatus = await probeStatus(origin + '/api/gm/status');
  // Keep report read-only; never print env values or response bodies.
  console.log(JSON.stringify({ gm, amba, publicStatus, phaseBAccepted: false,
    outstanding: ['Verify actual service identity and deployed revisions', 'Verify effective backend and production migrations', 'Resolve historical SQLite inventory and backups', 'Paired authenticated disposable-campaign test, isolation, replay and restart durability'] }, null, 2));
  return 2; // Evidence only, never an automated acceptance signal.
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = await main(process.argv.slice(2)); }
  catch { console.error('Evidence collection incomplete. Supply the actual Linux GM and AMBA PIDs and absolute checkout paths; verify permissions and process stability. No cutover authorized.'); process.exitCode = 1; }
}
