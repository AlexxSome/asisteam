// Exercise a temporary API in loopback, never the live listener or an external receiver.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createApplication } from '../../apps/api/dist/application.js';
import { loadConfig } from '../../apps/api/dist/config.js';
import { SafeLogger } from '../../apps/api/dist/logger.js';
import { createWorker } from '../../apps/worker/dist/application.js';
import { MajorityWorker } from '../../apps/worker/dist/worker.js';
import { nextAlerts } from './alerts.mjs';
import { acquireSupervisor, developmentTarget } from './local.mjs';

const canaries = ['probe@synthetic.example.test', '+56000000000', '1990-01-01', randomUUID(), randomUUID()];
const logs = [], samples = [];
const logger = new SafeLogger(line => logs.push(line));
let active = [];

async function observe(owner, api) {
  const response = await fetch(api.NATIVE_AUTH_ISSUER + '/ready', { redirect: 'error', signal: AbortSignal.timeout(7000),
    headers: { connection: 'close', 'x-request-id': canaries.join(','), authorization: 'Bearer ' + canaries[3] } });
  await response.arrayBuffer();
  const { mail, push, connections, limit } = (await owner.query(`select
    app_private.worker_metrics() as mail, app_private.announcement_worker_metrics() as push,
    (select count(*)::int from pg_stat_activity where backend_type='client backend') as connections,
    current_setting('max_connections')::int as limit`)).rows[0];
  const sample = { date: new Date().toISOString(), readiness: response.status,
    http5xx: Number(response.status >= 500), connections, limit, overdue: mail.transition_overdue,
    blocked: mail.blocked, failed: push.failed, retries: mail.retries, pending: mail.pending + push.pending,
    oldestSeconds: Math.max(mail.oldest_seconds, push.oldest_seconds) };
  const transitions = nextAlerts(active, sample);
  active = transitions.active;
  samples.push({ ...sample, ...transitions });
  for (const event of transitions.events) console.log(JSON.stringify({ ...event, date: sample.date, readiness: response.status }));
}

async function check() {
  const { owner, api, workerUrl } = await developmentTarget();
  let app, worker, release;
  const probe = async environment => {
    app = await createApplication(loadConfig(environment), logger);
    await app.listen(Number(api.PORT), api.HOST);
    await observe(owner, api);
    await app.close();
    app = undefined;
  };
  try {
    release = acquireSupervisor();
    const state = (await owner.query(`select app_private.chile_today()::text as day,
      not exists(select 1 from pg_stat_activity where usename='asisteam_jobs')
      and not exists(select 1 from app_private.majority_tasks where completed_at is null)
      and not exists(select 1 from public.guardianships g join public.users u on u.id=g.athlete_user_id
        where g.status='ACTIVE' and not app_private.is_minor(u.birthdate)) as safe`)).rows[0];
    assert.equal(state.safe, true);
    await probe(api);
    assert.equal(samples[0].readiness, 200);
    assert.equal(samples[0].pending, 0);
    if (samples[0].overdue) {
      worker = await createWorker({ DATABASE_URL: workerUrl, POLL_MS: 1000 }, logger);
      await worker.get(MajorityWorker).tick();
      await worker.close();
      worker = undefined;
      const effects = await owner.query("select 1 from public.job_runs where job_name='guardianship-majority' and run_date=$1", [state.day]);
      assert.equal(effects.rowCount, 1);
    }
    // Only the temporary API sees this missing database. No shutdown of PG,
    // no credential change and no change to the application's configuration.
    const broken = { ...api };
    for (const key of Object.keys(broken).filter(key => key.endsWith('DATABASE_URL'))) {
      const url = new URL(broken[key]);
      url.pathname = '/dev209_unavailable_probe';
      broken[key] = url.toString();
    }
    await probe(broken);
    assert.equal(samples[1].readiness, 503);
    assert.deepEqual(active, ['readiness', 'http5xx']);
    await probe(api);
    assert.equal(samples[2].readiness, 200);
    assert.deepEqual(active, []);
    const requests = logs.map(line => JSON.parse(line)).filter(row => row.event === 'request_completed');
    assert.deepEqual(requests.map(row => row.status), [200, 503, 200]);
    const sensitive = [...canaries, api.NATIVE_AUTH_SECRET, api.NATIVE_AUTH_PROXY_SECRET, api.S3_SECRET_ACCESS_KEY,
      new URL(api.DATABASE_URL).password, 'postgresql://', 'dev209_unavailable_probe'];
    assert.ok(!sensitive.some(value => logs.some(line => line.includes(value))));
    const daily = (await owner.query(`select attempts, completed_at is not null as done,
      (select count(*)::int from public.job_runs where job_name='guardianship-majority' and run_date=$1) as effects
      from app_private.majority_tasks where run_date=$1`, [state.day])).rows[0];
    if (daily) assert.ok(daily.done && daily.effects === 1);
    return { status: 'PASS', environment: 'dev209-local-persistent', day: state.day, timezone: 'America/Santiago',
      samples, daily, workerInvoked: samples[0].overdue, logCanariesAbsent: true, channel: 'local-console',
      automaticExternalDelivery: false, operatorAcknowledgment: 'PENDING' };
  } finally {
    try { await Promise.all([app?.close(), worker?.close(), owner.end()]); } finally { release?.(); }
  }
}

try {
  const report = await check();
  writeFileSync('.qa/issue-209/observability.json', JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
  console.log(JSON.stringify(report));
} catch (error) {
  console.error(JSON.stringify({ status: 'FAIL', samples, line: error.stack?.match(/verify-observability\.mjs:(\d+)/)?.[1],
    code: ['UND_ERR_SOCKET', 'ECONNRESET', 'ECONNREFUSED'].find(code => error.cause?.code === code) }));
  process.exitCode = 1;
}
