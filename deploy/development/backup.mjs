// Operator tooling for the owned dev209 installation. Plaintext stays in memory.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { appendFileSync, readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, statfsSync, unlinkSync, existsSync, chmodSync, openSync, closeSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { command, sql, normalizeDump } from '../../packages/db/scripts/local.mjs';
import { AVATAR_KEY } from '../../apps/api/dist/storage.js';
import { intervalSeconds, marginMs, measureWindow, runWindow, snapshotCoverage, weekMs, weekProgress, weekStepMs, weekTiming } from './window.mjs';

process.chdir(new URL('../../', import.meta.url).pathname);
const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
const pg = require('pg');
const { S3Client, ListObjectsV2Command, GetObjectCommand, PutObjectCommand } = require('@aws-sdk/client-s3');
const dir = resolve('.qa/issue-209'), backups = resolve(dir, 'backups');
const sha = data => createHash('sha256').update(data).digest('hex');
const markerSql = `select json_build_object('records',count(*),'last',
  (select id from public.attendance_records order by recorded_at desc,id desc limit 1))::text as marker
  from public.attendance_records`;
const namePattern = /^dev209-[0-9]{13}-[a-f0-9-]{36}\.aesgcm$/;
const secret = JSON.parse(readFileSync(resolve(dir, 'secrets.json')));
const reading = ['audit-window', 'restore-check', 'week-restore', 'week-status', 'week-run', 'week-plan'].includes(process.argv[2]);
if (!reading) { mkdirSync(backups, { recursive: true, mode: 0o700 }); chmodSync(backups, 0o700); }
const keyPath = resolve(dir, 'backup.key');
if (!reading && !existsSync(keyPath)) {
  assert.equal(readdirSync(backups).filter(name => namePattern.test(name)).length, 0, 'No regenerar una clave perdida');
  writeFileSync(keyPath, randomBytes(32), { flag: 'wx', mode: 0o600 });
}
if (!reading) chmodSync(keyPath, 0o600);
const key = readFileSync(keyPath), ownerId = sha(key);
assert.equal(key.length, 32);
const output = value => console.log(JSON.stringify(value));
const save = (name, value) => writeFileSync(resolve(dir, name), JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
function decrypt(bytes) {
  assert.equal(bytes.subarray(0, 8).toString(), 'DEV209V1');
  const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(8, 20));
  decipher.setAAD(Buffer.from('asisteam-dev209-backup-v1'));
  decipher.setAuthTag(bytes.subarray(20, 36));
  const payload = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(36)), decipher.final()]).toString());
  assert.equal(payload.ownerId, ownerId); assert.equal(payload.environment, 'dev209-local-persistent');
  return payload;
}
async function ownedSource() {
  const data = JSON.parse(await command('docker', ['inspect', 'asisteam-dev209-postgres', 'asisteam-dev209-storage']));
  for (const item of data) assert.equal(item.Config.Labels['asisteam.development.issue'], '209');
}
function auditWindow(observation) {
  if (observation !== undefined) assert.match(observation, /^observation-[0-9]{13}$/);
  const log = readFileSync(resolve(dir, observation ? observation + '.jsonl' : 'backup-scheduler.log'), 'utf8')
    .trim().split(/\r?\n/).map(line => JSON.parse(line));
  const schedule = observation ? log.shift() : JSON.parse(readFileSync(resolve(dir, 'backup-schedule.json')));
  const points = [];
  const result = measureWindow(schedule, log, entry => {
    assert.match(entry.file, namePattern);
    const bytes = readFileSync(resolve(backups, entry.file));
    assert.equal(sha(bytes), entry.archiveSha256);
    const payload = decrypt(bytes);
    assert.equal(payload.createdAt, entry.createdAt);
    assert.equal(sha(payload.dump), payload.dumpHash);
    assert.equal(payload.dumpHash, entry.dumpSha256);
    assert.equal(payload.objects.length, entry.objects);
    for (const object of payload.objects) assert.equal(sha(Buffer.from(object.body, 'base64')), object.sha256);
    if (observation) {
      assert.equal(entry.expiredOwnedArchivesRemoved, 0);
      assert.equal(entry.snapshotFloorAt, payload.snapshotFloorAt);
      assert.ok(payload.attendanceMarker);
      assert.ok(Date.parse(entry.verifiedAt) <= Date.parse(log.at(-1).date));
      points.push(entry);
    }
    return payload.createdAt;
  });
  if (observation) result.coverage = snapshotCoverage(schedule, points);
  if (schedule.mode === 'week') result.week = weekProgress(Date.parse(schedule.startedAt), Date.parse(schedule.until), log.slice(0, -1));
  result.auditedAt = new Date().toISOString();
  save(observation ? observation + '-audit.json' : 'window-audit.json', result);
  output(result);
  if (observation && (result.cadence !== 'PASS' || result.coverage.afterFirstArchive !== 'PASS' || result.week?.cadence === 'FAIL')) process.exitCode = 1;
}
function storage() {
  return new S3Client({ region: 'us-east-1', endpoint: 'http://127.0.0.1:9049', forcePathStyle: true, credentials: { accessKeyId: secret.s3key, secretAccessKey: secret.s3secret } });
}
async function inventory(client) {
  const result = []; let ContinuationToken;
  do {
    const page = await client.send(new ListObjectsV2Command({ Bucket: 'dev209-avatars', ContinuationToken }));
    for (const item of page.Contents ?? []) result.push({ key: item.Key, etag: item.ETag, bytes: item.Size });
    ContinuationToken = page.NextContinuationToken;
  } while (ContinuationToken);
  return result.sort((a, b) => a.key.localeCompare(b.key));
}
async function backup({ expire = true, record = output, observation, deadline = Infinity } = {}) {
  await ownedSource();
  assert.ok(Date.now() < deadline);
  const release = acquireLock('backup-run.lock', observation);
  const s3 = storage(), start = performance.now();
  const db = new pg.Client({ connectionString: `postgresql://postgres:${secret.owner}@127.0.0.1:5449/asisteam_dev209` });
  try {
    await db.connect();
    await db.query('begin isolation level repeatable read read only');
    const snapshotFloorAt = new Date().toISOString();
    const snapshot = (await db.query('select pg_export_snapshot() as id')).rows[0].id;
    const marker = expire ? null : (await db.query(markerSql)).rows[0].marker;
    const ledger = (await db.query('select name,sha256 from db_migrations.ledger order by name')).rows;
    const before = await inventory(s3), objects = [];
    const dump = normalizeDump(await command('docker', ['exec', 'asisteam-dev209-postgres', 'pg_dump', '-U', 'postgres', '-d', 'asisteam_dev209', '--no-owner', '--snapshot=' + snapshot, '-n', 'public', '-n', 'app_private', '-n', 'db_migrations']));
    for (const item of before) {
      const found = await s3.send(new GetObjectCommand({ Bucket: 'dev209-avatars', Key: item.key, IfMatch: item.etag }));
      const bytes = Buffer.from(await found.Body.transformToByteArray());
      assert.equal(bytes.length, item.bytes);
      if (AVATAR_KEY.test(item.key)) assert.equal(found.Metadata?.sha256, sha(bytes));
      objects.push({ key: item.key, body: bytes.toString('base64'), sha256: sha(bytes), contentType: found.ContentType, metadata: found.Metadata });
    }
    assert.deepEqual(await inventory(s3), before, 'Objetos cambiaron durante el backup');
    await db.query('commit');
    const createdAt = new Date().toISOString();
    const payload = { schema: 1, ownerId, environment: 'dev209-local-persistent', snapshotFloorAt, createdAt, ledger, dump, dumpHash: sha(dump), objects,
      attendanceMarker: marker && JSON.parse(marker).last ? sha(marker) : null };
    const plain = Buffer.from(JSON.stringify(payload)); assert.ok(plain.length <= 64_000_000, 'Backup local excede límite');
    const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from('asisteam-dev209-backup-v1'));
    const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
    const bytes = Buffer.concat([Buffer.from('DEV209V1'), iv, cipher.getAuthTag(), encrypted]);
    const filename = `dev209-${Date.now()}-${randomUUID()}.aesgcm`;
    writeFileSync(resolve(backups, filename), bytes, { mode: 0o600, flag: 'wx', flush: true });
    assert.equal(decrypt(readFileSync(resolve(backups, filename))).dumpHash, payload.dumpHash);
    const verifiedAt = new Date().toISOString();
    let removed = 0;
    for (const name of expire ? readdirSync(backups).filter(name => namePattern.test(name)) : []) {
      const path = resolve(backups, name); assert.ok(statSync(path).isFile());
      const previous = decrypt(readFileSync(path));
      if (Date.now() - Date.parse(previous.createdAt) > 30 * 86400_000) { unlinkSync(path); removed++; }
    }
    const result = { status: 'PASS', check: 'dev209-encrypted-backup', environment: payload.environment, createdAt, file: filename, archiveSha256: sha(bytes), dumpSha256: payload.dumpHash, objects: objects.length, bytes: bytes.length, seconds: Number(((performance.now() - start) / 1000).toFixed(2)), retentionDays: 30, expiredOwnedArchivesRemoved: removed, sustainedRpo: 'PENDING' };
    Object.assign(result, { snapshotFloorAt, verifiedAt });
    if (record === output) save('backup.json', result);
    record(result);
    return filename;
  } finally { try { await db.end(); } finally { s3.destroy(); release(); } }
}
async function restoreCheck(filename) {
  const { nativeBrowserDatabase } = await import('../../apps/api/test/native-browser-database.mjs');
  const { storageFixture } = await import('../../apps/api/test/storage-fixture.mjs');
  assert.match(filename, namePattern); assert.equal(basename(filename), filename);
  const started = performance.now(), bytes = readFileSync(resolve(backups, filename));
  const payload = decrypt(bytes); assert.equal(sha(payload.dump), payload.dumpHash);
  const damaged = Buffer.from(bytes); damaged[damaged.length - 1] ^= 1;
  assert.throws(() => decrypt(damaged));
  // Both helpers own disposable fixtures; no restore touches the persistent source.
  const fixture = await nativeBrowserDatabase(); let s3;
  try {
    await sql(fixture.name, 'postgres', 'create database dev209_restored template template0; grant create on database dev209_restored to asisteam_migrator;');
    await sql(fixture.name, 'dev209_restored', 'drop schema public;create schema extensions authorization asisteam_migrator;create extension pgcrypto with schema extensions;set role asisteam_migrator;' + payload.dump);
    const restored = normalizeDump(await command('docker', ['exec', fixture.name, 'pg_dump', '-U', 'postgres', '-d', 'dev209_restored', '--no-owner', '-n', 'public', '-n', 'app_private', '-n', 'db_migrations']));
    assert.equal(sha(restored), payload.dumpHash);
    if (payload.attendanceMarker) {
      const marker = (await sql(fixture.name, 'dev209_restored', markerSql + ';')).trim();
      assert.equal(sha(marker), payload.attendanceMarker);
    }
    const restoredLedger = JSON.parse(await sql(fixture.name, 'dev209_restored',
      'select json_agg(json_build_object(\'name\',name,\'sha256\',sha256) order by name) from db_migrations.ledger;'));
    assert.deepEqual(restoredLedger, payload.ledger);
    const references = JSON.parse(await sql(fixture.name, 'dev209_restored',
      "select coalesce(json_agg(avatar_url),'[]') from public.users where avatar_url is not null;"));
    const avatars = new Set();
    s3 = await storageFixture();
    for (const object of payload.objects) {
      const body = Buffer.from(object.body, 'base64'); assert.equal(sha(body), object.sha256);
      await s3.storage.client.send(new PutObjectCommand({ Bucket: s3.storage.bucket, Key: object.key, Body: body, ContentType: object.contentType, Metadata: object.metadata }));
      const recovered = await s3.storage.client.send(new GetObjectCommand({ Bucket: s3.storage.bucket, Key: object.key }));
      assert.equal(sha(Buffer.from(await recovered.Body.transformToByteArray())), object.sha256);
      if (AVATAR_KEY.test(object.key)) {
        assert.equal(sha((await s3.storage.read(object.key)).bytes), object.sha256);
        avatars.add('/profile/avatar/' + object.key);
      }
    }
    assert.ok(references.every(reference => avatars.has(reference)));
    const seconds = Number(((performance.now() - started) / 1000).toFixed(2)); assert.ok(seconds < 3600);
    const result = { check: 'dev209-isolated-restore', status: 'PASS', date: new Date().toISOString(), environment: payload.environment, archiveSha256: sha(bytes), fullLogicalDumpReconciled: true, migrationLedger: payload.ledger, objectsReconciled: payload.objects.length, corruptedCiphertextRejected: true, seconds, approvedRtoSeconds: 3600, approvedRpoSeconds: 900, sustainedRpo: 'PENDING', pitr: 'outside-logical-restore', sourceReplaced: false };
    result.referencedAvatars = references.length;
    result.avatarsReadByApplication = avatars.size;
    result.attendanceMarkerMatched = payload.attendanceMarker ? true : null;
    save('restore.json', result); output(result);
  } finally { s3?.stop(); await fixture.cleanup(); }
}
function running(pid) {
  assert.ok(Number.isSafeInteger(pid) && pid > 1);
  try { process.kill(pid, 0); return true; }
  catch (error) { if (error.code === 'ESRCH') return false; throw error; }
}
function acquireLock(name, observation) {
  const path = resolve(dir, name);
  if (observation && existsSync(path)) {
    // Only a dead process from this exact week may leave a recoverable lock.
    const previous = JSON.parse(readFileSync(path, 'utf8'));
    assert.equal(previous.observation, observation);
    assert.ok(!running(previous.pid));
    unlinkSync(path);
  }
  const value = JSON.stringify({ observation, pid: process.pid });
  writeFileSync(path, value, { mode: 0o600, flag: 'wx' });
  return () => { if (readFileSync(path, 'utf8') === value) unlinkSync(path); };
}
function availableBytes() {
  const fs = statfsSync(backups);
  return fs.bavail * fs.bsize;
}
const reserveBytes = 2 * 1024 ** 3;
function planWeek() {
  assert.ok(!existsSync(resolve(dir, 'backup-schedule.lock')) && !existsSync(resolve(dir, 'backup-run.lock')));
  const last = JSON.parse(readFileSync(resolve(dir, 'backup.json')));
  assert.equal(last.environment, 'dev209-local-persistent');
  assert.match(last.file, namePattern);
  const bytes = readFileSync(resolve(backups, last.file));
  assert.equal(sha(bytes), last.archiveSha256);
  assert.equal(decrypt(bytes).dumpHash, last.dumpSha256);
  const estimatedBytes = Math.ceil(weekMs / weekStepMs) * bytes.length;
  const freeBytes = availableBytes();
  assert.ok(freeBytes > reserveBytes + estimatedBytes);
  const start = Date.now();
  const plan = { mode: 'week', observation: 'observation-' + start, environment: last.environment,
    startedAt: new Date(start).toISOString(), until: new Date(start + weekMs).toISOString(),
    intervalSeconds, stepSeconds: weekStepMs / 1000, estimatedBytes, freeBytes, reserveBytes,
    expiration: false, sustainedRpo: 'PENDING' };
  writeFileSync(resolve(dir, plan.observation + '.jsonl'), JSON.stringify(plan) + '\n',
    { flag: 'wx', mode: 0o600, flush: true });
  output(plan);
}
async function week(observation, operation) {
  assert.match(observation, /^observation-[0-9]{13}$/);
  const path = resolve(dir, observation + '.jsonl');
  const [plan, ...entries] = readFileSync(path, 'utf8').trim().split('\n').map(line => JSON.parse(line));
  const start = Date.parse(plan.startedAt), end = start + weekMs;
  assert.ok(plan.mode === 'week' && plan.environment === 'dev209-local-persistent' &&
    plan.observation === observation && observation === 'observation-' + start);
  assert.equal(Date.parse(plan.until), end);
  const finished = entries.at(-1)?.check === 'dev209-backup-window-ended';
  if (finished) entries.pop();
  if (operation !== 'week-run') {
    const latest = entries.findLast(row => row.check === 'dev209-encrypted-backup' && Date.parse(row.verifiedAt) <= end);
    if (latest) {
      assert.match(latest.file, namePattern);
      const bytes = readFileSync(resolve(backups, latest.file));
      assert.equal(sha(bytes), latest.archiveSha256);
      const payload = decrypt(bytes);
      assert.equal(sha(payload.dump), latest.dumpSha256);
      assert.equal(payload.snapshotFloorAt, latest.snapshotFloorAt);
    }
    if (operation === 'week-restore') {
      assert.ok(latest && latest.status === 'PASS');
      await restoreCheck(latest.file);
      return;
    }
    const lock = resolve(dir, 'backup-schedule.lock');
    const holder = existsSync(lock) ? JSON.parse(readFileSync(lock)) : null;
    let active = false;
    if (holder?.observation === observation) {
      try { active = running(holder.pid); }
      catch (error) {
        // A sandboxed status reader can inspect the journal without permission
        // to signal launchd's child. Do not report the worker stopped or alive.
        if (error.code !== 'EPERM') throw error;
        active = null;
      }
    }
    const progress = weekProgress(start, Date.now(), entries);
    const audit = resolve(dir, observation + '-audit.json');
    const result = finished && existsSync(audit) ? JSON.parse(readFileSync(audit)) : null;
    output({ ...plan, freeBytes: availableBytes(), ...progress, active, finished,
      latestAuthenticated: !!latest, checkedAt: new Date().toISOString(),
      audit: result ? [result.status, result.cadence, result.coverage.afterFirstArchive, result.week.cadence]
        .every(value => value === 'PASS') ? 'PASS' : 'FAIL' : 'PENDING' });
    return;
  }
  if (finished) return;
  const release = acquireLock('backup-schedule.lock', observation);
  const record = entry => {
    appendFileSync(path, JSON.stringify(entry) + '\n', { mode: 0o600, flush: true });
    entries.push(entry);
  };
  let stopped = false, wake;
  const stop = () => { stopped = true; wake?.(); };
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, stop);
  try {
    while (!stopped) {
      const next = weekTiming(start, Date.now(), entries.at(-1));
      if (next.action === 'end') {
        record({ check: 'dev209-backup-window-ended', date: new Date().toISOString() });
        auditWindow(observation);
        break;
      }
      if (next.action === 'wait') {
        await new Promise(done => { const timer = setTimeout(done, next.ms); wake = () => { clearTimeout(timer); done(); }; });
        continue;
      }
      try {
        assert.ok(availableBytes() > reserveBytes + 64000036);
        await backup({ expire: false, observation, deadline: end, record });
      } catch {
        record({ check: 'dev209-scheduled-backup', status: 'FAIL', date: new Date().toISOString() });
      }
    }
  } finally { release(); }
}
async function schedule(until, observe = false) {
  const start = Date.now(), end = observe ? start + 3600_000 : Date.parse(until);
  assert.ok(Number.isFinite(end) && end > start && end - start < 24 * 3600_000);
  const observation = 'observation-' + start;
  const journal = resolve(dir, observation + '.jsonl');
  const record = observe ? entry => { appendFileSync(journal, JSON.stringify(entry) + '\n', { mode: 0o600 }); output(entry); } : output;
  const path = resolve(dir, 'backup-schedule.lock'), lock = openSync(path, 'wx', 0o600); writeFileSync(lock, String(process.pid)); closeSync(lock);
  let stopped = false, timer, wake;
  const stop = () => { stopped = true; clearTimeout(timer); wake?.(); };
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, stop);
  try {
    const plan = { environment: 'dev209-local-persistent', startedAt: new Date(start).toISOString(), until: new Date(end).toISOString(), intervalSeconds, marginMs, retentionDays: 30, awakeOnly: true, sustainedRpo: 'PENDING' };
    if (observe) {
      writeFileSync(journal, JSON.stringify(plan) + '\n', { flag: 'wx', mode: 0o600 });
      output({ observation, ...plan });
    } else save('backup-schedule.json', plan);
    await runWindow({ start, end, now: Date.now, stopped: () => stopped,
      sleep: ms => new Promise(resolveDelay => { wake = resolveDelay; timer = setTimeout(resolveDelay, ms); }),
      capture: async () => {
        try { await backup({ expire: !observe, record }); }
        catch { record({ check: 'dev209-scheduled-backup', status: 'FAIL', date: new Date().toISOString() }); }
      },
    });
    record({ check: 'dev209-backup-window-ended', date: new Date().toISOString() });
    if (observe) auditWindow(observation);
  } finally { unlinkSync(path); }
}
try {
  if (process.argv[2] === 'backup') await backup();
  else if (process.argv[2] === 'week-plan') planWeek();
  else if (['week-run', 'week-status', 'week-restore'].includes(process.argv[2])) await week(process.argv[3], process.argv[2]);
  else if (process.argv[2] === 'audit-window') auditWindow(process.argv[3]);
  else if (process.argv[2] === 'observe-hour') await schedule(undefined, true);
  else if (process.argv[2] === 'rehearse') await restoreCheck(await backup({ expire: false }));
  else if (process.argv[2] === 'restore-check') await restoreCheck(process.argv[3] ?? '');
  else if (process.argv[2] === 'schedule-until') await schedule(process.argv[3] ?? '');
  else throw new Error('Usar backup | rehearse | audit-window [ID] | observe-hour | restore-check ARCHIVO | schedule-until ISO | week-plan | week-run ID | week-status ID | week-restore ID');
} catch { output({ check: 'dev209-backup-operation', status: 'FAIL', diagnostic: 'Diagnóstico privado omitido' }); process.exitCode = 1; }
