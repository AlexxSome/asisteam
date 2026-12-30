import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextAlerts } from './alerts.mjs';
const good = { readiness: 200, http5xx: 0, overdue: false, blocked: 0, failed: 0,
  retries: 0, pending: 1, oldestSeconds: 600, connections: 79, limit: 100 };

test('tracks each incident once and only resolves after the signal recovers', () => {
  assert.deepEqual(nextAlerts([], good), { active: [], events: [] });
  for (const [signal, change] of [
    ['worker', { overdue: true }], ['worker', { blocked: 1 }], ['worker', { failed: 1 }],
    ['worker', { retries: 1 }], ['backlog', { oldestSeconds: 601 }], ['readiness', { readiness: null }],
    ['http5xx', { http5xx: 1 }], ['connections', { connections: 80 }],
  ]) {
    const down = { ...good, ...change };
    const opened = nextAlerts([], down);
    assert.deepEqual(opened, { active: [signal], events: [{ signal, state: 'ALERT' }] });
    assert.deepEqual(nextAlerts(opened.active, down).events, []);
    assert.deepEqual(nextAlerts(opened.active, good).events, [{ signal, state: 'RESOLVED' }]);
  }
});
test('resolving readiness does not clear an independent job incident', () => {
  const down = nextAlerts([], { ...good, readiness: 503, http5xx: 1, blocked: 1 });
  assert.deepEqual(down.active, ['readiness', 'http5xx', 'worker']);
  const partial = nextAlerts(down.active, { ...good, blocked: 1 });
  assert.deepEqual(partial.active, ['worker']);
  assert.deepEqual(partial.events.map(event => event.signal), ['readiness', 'http5xx']);
});
