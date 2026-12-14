import assert from 'node:assert/strict';

export const intervalSeconds = 900;
export const marginMs = 1000;
// Keep a fixed time origin. Skip missed slots after sleep, never enqueue a
// burst, and re-check the deadline even when a timer resolves early.
export async function runWindow({ start, end, now, stopped, sleep, capture }) {
  const step = intervalSeconds * 1000 - marginMs;
  let due = start;
  while (!stopped() && due + marginMs <= end) {
    const current = now();
    if (current + marginMs > end) break;
    if (current < due) {
      await sleep(due - current);
      continue;
    }
    await capture();
    const nextSlot = Math.floor((now() - start) / step) + 1;
    due = Math.max(due + step, start + nextSlot * step);
  }
  while (!stopped() && now() < end) await sleep(Math.max(1, end - now()));
}

// Only authenticated archive timestamps count. An archive finished after the
// cutoff cannot reduce the observed gap at the end of the authorized window.
export function measureWindow(schedule, log, authenticate) {
  const start = Date.parse(schedule.startedAt), end = Date.parse(schedule.until);
  assert.equal(schedule.environment, 'dev209-local-persistent');
  assert.equal(schedule.intervalSeconds, intervalSeconds);
  assert.ok(end > start && end - start <= 86400000);
  assert.equal(log.at(-1)?.check, 'dev209-backup-window-ended');
  const stopped = Date.parse(log.at(-1).date);
  assert.ok(stopped >= end);
  let previous = start, last = start, afterCutoff = 0, failed = 0;
  const gaps = [], archives = new Set();
  for (const entry of log.slice(0, -1)) {
    if (entry.check === 'dev209-scheduled-backup' && entry.status === 'FAIL') {
      failed++;
      continue;
    }
    assert.equal(entry.check, 'dev209-encrypted-backup');
    assert.equal(entry.status, 'PASS');
    assert.equal(entry.environment, schedule.environment);
    assert.ok(!archives.has(entry.archiveSha256));
    const time = Date.parse(authenticate(entry));
    assert.ok(time >= start && time <= stopped && (archives.size === 0 || time > last));
    archives.add(entry.archiveSha256);
    last = time;
    if (time > end) { afterCutoff++; continue; }
    gaps.push(time - previous);
    previous = time;
  }
  assert.ok(gaps.length);
  gaps.push(end - previous);
  const maxGapMs = Math.max(...gaps);
  const exceeding = gaps.filter(gap => gap > schedule.intervalSeconds * 1000).length;
  return { status: 'PASS', check: 'authenticated-window-audit', environment: schedule.environment,
    startedAt: schedule.startedAt, until: schedule.until, stoppedAt: log.at(-1).date,
    authenticated: archives.size, insideWindow: archives.size - afterCutoff, afterCutoff,
    failed, lastCompletionOverrunMs: Math.max(0, last - end), maxGapMs, gapsAbove900s: exceeding,
    cadence: exceeding || failed ? 'FAIL' : 'PASS', sustainedRpo: 'PENDING' };
}

// Conservative age bound from the first completed local archive. The
// preceding snapshot is still the latest available while the next is written.
export function snapshotCoverage(schedule, points) {
  const start = Date.parse(schedule.startedAt), end = Date.parse(schedule.until);
  assert.ok(points.length && end > start);
  let previous, firstReady, maxAge = 0, lastReady = start;
  for (const point of points) {
    const floor = Date.parse(point.snapshotFloorAt), created = Date.parse(point.createdAt);
    const ready = Date.parse(point.verifiedAt);
    assert.ok(lastReady <= floor && floor <= created && created <= ready);
    lastReady = ready;
    if (ready > end) continue;
    firstReady ??= ready;
    if (previous !== undefined) maxAge = Math.max(maxAge, ready - previous);
    previous = floor;
  }
  assert.ok(previous !== undefined);
  maxAge = Math.max(maxAge, end - previous);
  return { firstVerifiedAfterMs: firstReady - start, maxSnapshotAgeMs: maxAge,
    afterFirstArchive: maxAge <= intervalSeconds * 1000 ? 'PASS' : 'FAIL' };
}
