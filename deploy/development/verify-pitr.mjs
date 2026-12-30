// PITR on a private, read-only copy. Never promote it, alter the source's
// settings, publish a port or store a plaintext archive on the workstation.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync, writeFileSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { createApplication } from '../../apps/api/dist/application.js';
import { loadConfig } from '../../apps/api/dist/config.js';
import { SafeLogger } from '../../apps/api/dist/logger.js';
import { ApiClient } from '../../packages/api-client/dist/index.js';
import { command } from '../../packages/db/scripts/local.mjs';
import { acquireSupervisor, developmentTarget } from './local.mjs';

const source = 'asisteam-dev209-postgres', id = randomUUID();
const target = 'asisteam-dev209-pitr-' + id, data = '/var/lib/postgresql/data';
const docker = (...args) => command('docker', args);
const execute = (...args) => docker('exec', target, ...args);
const snapshot = `select json_build_object(
  'profiles',(select count(*) from public.users),
  'records',(select count(*) from public.attendance_records),
  'ledger',(select json_agg(sha256 order by name) from db_migrations.ledger),
  'sessions',count(*),'revoked',count(revoked_at)) as result from app_private.auth_families`;
let phase = 'preflight';

// Binary transfer, without shell interpolation or logging source bytes.
async function transfer(from, to) {
  const reader = spawn('docker', ['exec', '-u', 'postgres', source, ...from],
    { stdio: ['ignore', 'pipe', 'ignore'], timeout: 90000 });
  const writer = spawn('docker', ['exec', '-i', target, ...to],
    { stdio: ['pipe', 'ignore', 'ignore'], timeout: 90000 });
  const [read, written, copied] = await Promise.allSettled([
    once(reader, 'close'), once(writer, 'close'), pipeline(reader.stdout, writer.stdin),
  ]);
  assert.equal(read.value?.[0], 0);
  assert.equal(written.value?.[0], 0);
  assert.equal(copied.status, 'fulfilled');
}

async function recover(point, expected) {
  const query = sql => execute('psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-h', '/tmp',
    '-U', 'postgres', '-d', 'asisteam_dev209', '-c', sql);
  await command('docker', ['exec', '-i', target, 'sh', '-c', 'cat > "$1/postgresql.auto.conf"', 'sh', data],
    `listen_addresses = ''
unix_socket_directories = '/tmp'
restore_command = 'cp /wal/%f %p'
recovery_target_name = '${point}'
recovery_target_action = 'pause'
default_transaction_read_only = on
`);
  await execute('pg_ctl', '-D', data, '-l', '/tmp/server.log', '-w', '-t', '30', 'start');
  for (let i = 0; i < 50; i++) {
    const state = await query(`select pg_is_in_recovery() and pg_get_wal_replay_pause_state()='paused'
      and current_setting('transaction_read_only')='on'`);
    if (state.trim() === 't') {
      assert.deepEqual(JSON.parse(await query(snapshot)), expected);
      await execute('pg_ctl', '-D', data, '-w', '-m', 'fast', 'stop');
      return;
    }
    await wait(100);
  }
  throw new Error('recovery_not_paused');
}

async function rehearse() {
  const { owner, api } = await developmentTarget();
  const one = async (sql, args) => (await owner.query(sql, args)).rows[0];
  let release, created = false, app, session;
  try {
    release = acquireSupervisor();
    const settings = await one(`select current_setting('server_version_num')::int / 10000 as major,
      current_setting('archive_mode') as archive, current_setting('wal_level') as wal,
      not pg_is_in_recovery() and current_database()='asisteam_dev209'
      and not exists(select 1 from pg_database where datname not in ('postgres','asisteam_dev209','template0','template1'))
      and not exists(select 1 from pg_tablespace where spcname not in ('pg_default','pg_global'))
      and not exists(select 1 from pg_stat_activity where backend_type='client backend' and pid<>pg_backend_pid())
      and not exists(select 1 from pg_stat_replication) and not exists(select 1 from pg_replication_slots) as isolated`);
    assert.deepEqual(settings, { major: 17, archive: 'off', wal: 'replica', isolated: true });
    // Exercise the abort path before allowing a second supervisor to write.
    assert.throws(() => acquireSupervisor(), /Ya existe un supervisor local/);
    const image = (await docker('inspect', '--format', '{{.Config.Image}}', source)).trim();
    assert.equal(image, 'asisteam-dev209-postgres:17');
    phase = 'isolated-container';
    const tmpfs = ':rw,uid=999,gid=999,mode=0700,size=';
    await docker('run', '-d', '--rm', '--pull=never', '--name', target, '--network', 'none', '--memory', '1g',
      '--tmpfs', data + tmpfs + '512m', '--tmpfs', '/wal' + tmpfs + '64m', '--tmpfs', '/tmp:rw,mode=1777',
      '--user', 'postgres', '--entrypoint', 'sleep', image, '600');
    created = true;
    const binary = ['sha256sum', '/usr/lib/postgresql/17/bin/postgres'];
    assert.equal(await execute(...binary), await docker('exec', source, ...binary));
    phase = 'basebackup';
    const start = performance.now();
    await transfer(['pg_basebackup', '-U', 'postgres', '-w', '-D', '-', '-Ft', '-X', 'fetch', '-c', 'fast'],
      ['tar', 'xf', '-', '-C', data]);
    phase = 'verify-basebackup';
    await execute('pg_verifybackup', data);
    phase = 'write-markers';
    const before = (await one(snapshot)).result;
    const first = (await one('select pg_walfile_name(pg_current_wal_insert_lsn()+1) as name')).name;
    app = await createApplication(loadConfig(api), new SafeLogger(() => {}));
    await app.listen(Number(api.PORT), api.HOST);
    const [{ email, password }] = JSON.parse(readFileSync('.qa/issue-209/accounts.json'));
    assert.equal(email, 'dev209-admin@synthetic.example.test');
    const client = access => new ApiClient({ origin: api.NATIVE_AUTH_ISSUER, nativeAuth: true,
      accessToken: async () => access ?? null, authProxy: { secret: api.NATIVE_AUTH_PROXY_SECRET, clientIp: id } });
    const login = await client().loginPassword({ body: { email, password } });
    session = client(login.access_token);
    const active = (await one(snapshot)).result;
    assert.deepEqual(active, { ...before, sessions: before.sessions + 1 });
    const mark = async name => (await one('select pg_create_restore_point($1), clock_timestamp() as at', [name])).at;
    const activeAt = await mark('active-' + id);
    await session.logoutSession();
    session = undefined;
    await assert.rejects(client(login.access_token).getSession(), { status: 401 });
    const revoked = (await one(snapshot)).result;
    assert.deepEqual(revoked, { ...active, revoked: active.revoked + 1 });
    const revokedAt = await mark('revoked-' + id);
    phase = 'copy-closed-wal';
    const last = (await one('select pg_walfile_name(pg_switch_wal()) as name')).name;
    assert.match(first, /^[0-9A-F]{24}$/);
    assert.equal(first, last);
    const restore = performance.now();
    await transfer(['cat', data + '/pg_wal/' + last], ['sh', '-c', 'cat > "/wal/$1"', 'sh', last]);
    await execute('touch', data + '/recovery.signal');
    phase = 'recover-before-logout';
    await recover('active-' + id, active);
    phase = 'recover-forward';
    await recover('revoked-' + id, revoked);
    assert.deepEqual((await one(snapshot)).result, revoked);
    const seconds = Number(((performance.now() - restore) / 1000).toFixed(2));
    assert.ok(seconds < 3600);
    return { status: 'PASS', environment: 'dev209-local-persistent', date: new Date().toISOString(), ...settings,
      secondSupervisorRejected: true, physicalBackupVerified: true, closedWalSegments: 1,
      profiles: before.profiles, records: before.records,
      ledgerEntries: before.ledger.length, replayPausedReadOnly: true, loginIncludedBeforeLogout: true,
      logoutRecoveredForward: true, lostMarkerWrites: 0, markerIntervalMs: revokedAt - activeAt, seconds,
      includingPreparationSeconds: Number(((performance.now() - start) / 1000).toFixed(2)),
      sourceReplaced: false, automaticWalArchiving: false, sustainedRpo: 'PENDING', coordinatedStorage: 'PENDING' };
  } finally {
    try {
      try { await session?.logoutSession(); }
      finally {
        const cleanup = await Promise.allSettled([app?.close(), owner.end(), created && docker('rm', '-f', target)]);
        assert.ok(cleanup.every(task => task.status === 'fulfilled'));
      }
    } finally { release?.(); }
  }
}

try {
  const result = await rehearse();
  writeFileSync('.qa/issue-209/pitr.json', JSON.stringify(result, null, 2) + '\n', { mode: 0o600 });
  console.log(JSON.stringify(result));
} catch (error) {
  console.error(JSON.stringify({ status: 'FAIL', phase, line: error.stack?.match(/verify-pitr\.mjs:(\d+)/)?.[1] }));
  process.exitCode = 1;
}
