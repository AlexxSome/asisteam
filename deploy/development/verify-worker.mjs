// The only persistent write is today's normal daily job. Exercise birthday
// and mail retries in a separate transaction with no external transports.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { writeFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { createWorker } from '../../apps/worker/dist/application.js';
import { WorkerStore } from '../../apps/worker/dist/store.js';
import { MajorityWorker } from '../../apps/worker/dist/worker.js';
import { acquireSupervisor, developmentTarget } from './local.mjs';

async function birthday(db) {
  const athlete = randomUUID(), guardian = randomUUID(), link = randomUUID();
  const one = async (sql, args) => (await db.query(sql, args)).rows[0];
  await db.query('begin');
  try {
    await db.query(`insert into public.users(id,full_name,email,birthdate,account_status) values
      ($1,'Tutor sintético DEV209',$3,'1990-01-01','MANAGED'),
      ($2,'Pupilo sintético DEV209',null,app_private.chile_today()-interval '17 years','MANAGED')`,
    [guardian, athlete, guardian + '@synthetic.example.test']);
    await db.query("insert into public.guardianships(id,guardian_user_id,athlete_user_id,relationship) values($1,$2,$3,'Tutor')", [link, guardian, athlete]);
    await db.query("insert into public.consents(guardianship_id,consent_type,terms_version) values($1,'DATA_PROCESSING_MINOR','synthetic')", [link]);
    // Only the uncommitted synthetic profile ages. Never replace the database clock.
    await db.query("update public.users set birthdate=app_private.chile_today()-interval '18 years' where id=$1", [athlete]);
    const history = await one(`select gs.status, gs.deactivated_at is not null as dated, c.revoked_at is null as preserved
      from public.guardianships gs join public.consents c on c.guardianship_id=gs.id where gs.id=$1`, [link]);
    assert.deepEqual(history, { status: 'INACTIVE', dated: true, preserved: true });
    // The birthdate correction already deactivated the link. Stage an independent
    // delivery to exercise retry and ACK without sending any mail.
    await db.query(`insert into app_private.guardianship_majority_deliveries(athlete_user_id,recipient_user_id,audience,retry_at)
      values($1,$2,'GUARDIAN',app_private.worker_now())`, [athlete, guardian]);
    await db.query('set local role asisteam_jobs');
    const task = await one('select run_date::text,lease_token from app_private.worker_claim_transition()');
    assert.ok(task);
    const complete = () => one('select app_private.worker_complete_transition($1,$2) as ok', [task.run_date, task.lease_token]);
    assert.equal((await complete()).ok, true);
    assert.equal((await complete()).ok, false);
    const claim = () => one('select delivery_id,claim_token,payload from app_private.worker_claim_email()');
    const first = await claim();
    assert.ok(first);
    const frozen = { subject: 'Prueba local DEV209' };
    const prepare = (item, payload) => one('select app_private.worker_email_payload($1,$2,$3) as payload', [item.delivery_id, item.claim_token, payload]);
    const finish = (item, sent) => one('select app_private.worker_finish_email($1,$2,$3) as ok', [item.delivery_id, item.claim_token, sent]);
    assert.deepEqual((await prepare(first, frozen)).payload, frozen);
    assert.equal((await finish(first, false)).ok, true);
    await db.query('reset role');
    const delivery = await one(`select retry_at>app_private.worker_now() as delayed, sent_at is null as pending
      from app_private.guardianship_majority_deliveries where id=$1 and athlete_user_id=$2`, [first.delivery_id, athlete]);
    assert.deepEqual(delivery, { delayed: true, pending: true });
    await db.query('update app_private.majority_executor set email_next_at=null');
    await db.query('set local role asisteam_jobs');
    assert.equal(await claim(), undefined);
    await db.query('reset role');
    await db.query('update app_private.majority_executor set email_next_at=null');
    await db.query('update app_private.guardianship_majority_deliveries set retry_at=app_private.worker_now() where id=$1', [first.delivery_id]);
    await db.query('set local role asisteam_jobs');
    const retry = await claim();
    assert.equal(retry.delivery_id, first.delivery_id);
    assert.notEqual(retry.claim_token, first.claim_token);
    assert.deepEqual(retry.payload, frozen);
    assert.equal((await finish(first, true)).ok, false);
    assert.equal((await finish(retry, true)).ok, true);
    assert.equal((await finish(retry, true)).ok, false);
  } finally { await db.query('rollback'); }
  assert.equal((await db.query('select id from public.users where id=any($1)', [[athlete, guardian]])).rowCount, 0);
}

async function rehearse() {
  const { owner, workerUrl } = await developmentTarget();
  let release, app;
  try {
    release = acquireSupervisor();
    const before = (await owner.query(`select app_private.worker_metrics() as metrics,
      app_private.chile_today()::text as day,
      (select count(*)::int from pg_stat_activity where usename='asisteam_jobs') as workers,
      (select count(*)::int from app_private.majority_tasks where completed_at is null) as unfinished,
      (select count(*)::int from public.guardianships g join public.users u on u.id=g.athlete_user_id
        where g.status='ACTIVE' and not app_private.is_minor(u.birthdate)) as eligible`)).rows[0];
    assert.ok(before.metrics.transition_overdue && !before.metrics.pending && !before.workers && !before.unfinished && !before.eligible);
    await birthday(owner);
    // Terminate our own child after its committed claim, before any ACK.
    const child = fork(new URL(import.meta.url), ['claim'], { env: {}, silent: true });
    const exited = once(child, 'exit');
    let lease;
    try {
      const claimed = once(child, 'message', { signal: AbortSignal.timeout(10000) });
      child.send(workerUrl);
      [lease] = await claimed;
      assert.equal(lease.run_date, before.day);
    } finally {
      child.kill('SIGTERM');
      await exited;
    }
    app = await createWorker({ DATABASE_URL: workerUrl, POLL_MS: 1000 });
    const store = app.get(WorkerStore);
    assert.equal((await store.call('transition')).length, 0);
    const started = performance.now();
    const expiry = (await owner.query(`select ceil(extract(epoch from lease_until-app_private.worker_now())*1000)::int as ms
      from app_private.majority_tasks where run_date=$1 and lease_token=$2 and completed_at is null`,
    [lease.run_date, lease.lease_token])).rows[0];
    assert.ok(expiry.ms > 0 && expiry.ms <= 60000);
    await wait(expiry.ms + 100);
    await app.get(MajorityWorker).tick();
    assert.equal((await store.call('complete', [lease.run_date, lease.lease_token]))[0].completed, false);
    assert.equal((await store.call('transition')).length, 0);
    const result = (await owner.query(`select attempts, completed_at is not null as done, lease_token<>$2 as rotated,
      (select count(*)::int from public.job_runs where job_name='guardianship-majority' and run_date=$1) as effects
      from app_private.majority_tasks where run_date=$1`, [lease.run_date, lease.lease_token])).rows[0];
    assert.deepEqual(result, { attempts: 2, done: true, rotated: true, effects: 1 });
    const metrics = (await store.call('metrics'))[0].metrics;
    assert.equal(metrics.transition_overdue, false);
    assert.equal(metrics.pending, 0);
    const report = { status: 'PASS', date: new Date().toISOString(), environment: 'dev209-local-persistent',
      day: before.day, timezone: 'America/Santiago', overdueBefore: true, overdueAfter: false,
      recoveryMs: Math.ceil(performance.now() - started), ...result, staleAckRejected: true,
      transactionalFixture: { birthdateCorrectionDeactivatedLink: true, consentPreserved: true, retryWithFrozenPayload: true,
        duplicateAckRejected: true, rolledBack: true }, externalDelivery: 'PENDING', operatorAlert: 'PENDING' };
    writeFileSync('.qa/issue-209/worker-recovery.json', JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
    console.log(JSON.stringify(report));
  } finally {
    try { await app?.close(); await owner.end(); } finally { release?.(); }
  }
}

try {
  if (process.argv[2] === 'claim' && process.send) {
    const [url] = await once(process, 'message');
    const store = new WorkerStore({ DATABASE_URL: url });
    const [lease] = await store.call('transition');
    process.send(lease);
  } else await rehearse();
} catch (error) {
  console.error(JSON.stringify({ status: 'FAIL', check: 'worker-recovery', line: error.stack?.match(/verify-worker\.mjs:(\d+)/)?.[1] }));
  process.exitCode = 1;
}
