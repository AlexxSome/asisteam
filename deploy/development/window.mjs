import assert from 'node:assert/strict';

export const intervalSeconds = 900;
export const marginMs = 1000;
export const weekMs = 7 * 24 * 3600_000;
export const weekStepMs = 840000;

// A single absolute deadline survives restarts. Waiting briefly between clock
// checks bounds the delay when the machine wakes after a missed capture.
export function weekTiming(start, now, latest) {
  const end = start + weekMs;
  const due = !latest ? start : latest.status === 'FAIL'
    ? Date.parse(latest.date) + 60000 : Date.parse(latest.snapshotFloorAt) + weekStepMs;
  assert.ok(Number.isFinite(due) && due >= start);
  if (now >= end) return { action: 'end' };
  if (due <= now && now + marginMs <= end) return { action: 'capture' };
  return { action: 'wait', ms: Math.min(15000, end - now, due > now ? due - now : end - now) };
}

export function weekProgress(start, now, entries) {
  const end = start + weekMs, observed = Math.min(now, end);
  let previous = start, floor = start, maxGapMs = 0, maxAgeMs = 0, gapsAbove900s = 0;
  let verified = 0, failed = 0, late = 0;
  const measure = at => {
    assert.ok(at >= previous);
    maxGapMs = Math.max(maxGapMs, at - previous);
    maxAgeMs = Math.max(maxAgeMs, at - floor);
    if (at - previous > intervalSeconds * 1000) gapsAbove900s++;
  };
  for (const entry of entries) {
    if (entry.check === 'dev209-scheduled-backup' && entry.status === 'FAIL') { failed++; continue; }
    assert.equal(entry.check, 'dev209-encrypted-backup');
    assert.equal(entry.status, 'PASS');
    const ready = Date.parse(entry.verifiedAt), snapshot = Date.parse(entry.snapshotFloorAt);
    assert.ok(previous <= snapshot && snapshot <= ready);
    if (ready > end) { late++; continue; }
    measure(ready);
    previous = ready;
    floor = snapshot;
    verified++;
  }
  measure(observed);
  return { verified, failed, late, gapsAbove900s, maxGapMs, maxAgeMs,
    lastVerifiedAt: verified ? new Date(previous).toISOString() : null,
    ageMs: observed - floor, sustainedRpo: 'PENDING',
    cadence: gapsAbove900s || failed || late || maxAgeMs > intervalSeconds * 1000 ? 'FAIL' :
      observed < end ? 'PENDING' : 'PASS' };
}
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
  assert.ok(end > start && (end - start <= 86400000 ||
    (schedule.mode === 'week' && end - start === weekMs)));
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
