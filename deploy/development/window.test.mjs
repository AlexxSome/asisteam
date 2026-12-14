import assert from 'node:assert/strict';
import { test } from 'node:test';
import { measureWindow, runWindow, snapshotCoverage } from './window.mjs';

const date = ms => new Date(ms).toISOString();
const environment = 'dev209-local-persistent';
const schedule = { environment, startedAt: date(0), until: date(1800000), intervalSeconds: 900 };
const entry = ms => ({ check: 'dev209-encrypted-backup', environment, status: 'PASS', archiveSha256: String(ms), createdAt: date(ms) });
const stop = { check: 'dev209-backup-window-ended', date: date(1800100) };
const measure = entries => measureWindow(schedule, [...entries, stop], item => item.createdAt);

test('counts time spent writing and verifying the next archive, including the final gap', () => {
  const point = (floor, ready) => ({ snapshotFloorAt: date(floor), createdAt: date(floor + 1), verifiedAt: date(ready) });
  const first = point(100, 200);
  assert.deepEqual(snapshotCoverage(schedule, [first, point(900000, 900100)]),
    { firstVerifiedAfterMs: 200, maxSnapshotAgeMs: 900000, afterFirstArchive: 'PASS' });
  assert.equal(snapshotCoverage(schedule, [first, point(900000, 900101)]).afterFirstArchive, 'FAIL');
  assert.equal(snapshotCoverage(schedule, [first, point(899999, 900100), point(1799999, 1800001)]).afterFirstArchive, 'FAIL');
  for (const points of [[], [point(0, 0)], [first, first], [point(1799999, 1800001)]]) {
    assert.throws(() => snapshotCoverage(schedule, points));
  }
});

test('anchors future slots despite jitter, early timer wakeup and a short final interval', async () => {
  let clock = 0;
  const calls = [];
  await runWindow({ start: 0, end: 2697400, now: () => clock, stopped: () => false,
    capture: () => { calls.push(clock); clock += 300; },
    sleep: ms => { clock += ms + (calls.length === 1 ? 87 : ms > 1 ? -1 : 0); } });
  assert.deepEqual(calls, [0, 899087, 1798000]);
  assert.equal(clock, 2697400);
});
test('does not replay missed slots, start after cutoff, or ignore a stop', async () => {
  for (const mode of ['sleep', 'past-end', 'stop']) {
    let clock = 0, stopped = false;
    const calls = [];
    await runWindow({ start: 0, end: 3600000, now: () => clock, stopped: () => stopped,
      capture: () => calls.push(clock), sleep: ms => {
        if (mode === 'stop') stopped = true;
        clock += ms + (calls.length === 1 ? (mode === 'past-end' ? 4000000 : 1200000) : 0);
      } });
    assert.deepEqual(calls, mode === 'sleep' ? [0, 2099000, 2697000, 3596000] : [0]);
  }
});

test('counts both edges and excludes late completions without rounding away excessive gaps', () => {
  assert.equal(measure([entry(900000)]).cadence, 'PASS');
  for (const time of [899999, 900001]) {
    const report = measure([entry(time), entry(1800001)]);
    assert.equal(report.maxGapMs, 900001);
    assert.equal(report.afterCutoff, 1);
    assert.equal(report.cadence, 'FAIL');
    assert.equal(report.sustainedRpo, 'PENDING');
  }
  assert.equal(measure([entry(900000), { check: 'dev209-scheduled-backup', status: 'FAIL' }]).cadence, 'FAIL');
});
test('rejects incomplete, reordered, repeated, foreign and unauthenticated input', () => {
  for (const entries of [[], [entry(10), entry(5)], [entry(1), entry(1)], [{ ...entry(2), environment: 'other' }]]) {
    assert.throws(() => measure(entries));
  }
  assert.throws(() => measureWindow(schedule, [entry(100)], item => item.createdAt));
  assert.throws(() => measureWindow(schedule, [entry(1), stop], () => { throw new Error('invalid'); }));
});
