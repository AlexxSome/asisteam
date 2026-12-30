// Technical thresholds for the local exercise. They are not a production SLA.
export function nextAlerts(previous, sample) {
  const signals = {
    readiness: sample.readiness !== 200,
    http5xx: sample.http5xx > 0,
    worker: sample.overdue || sample.blocked > 0 || sample.failed > 0 || sample.retries > 0,
    backlog: sample.pending > 0 && sample.oldestSeconds > 600,
    connections: sample.connections >= sample.limit * 0.8,
  };
  const active = Object.keys(signals).filter(key => signals[key]);
  const events = Object.keys(signals).filter(key => previous.includes(key) !== signals[key])
    .map(signal => ({ signal, state: signals[signal] ? 'ALERT' : 'RESOLVED' }));
  return { active, events };
}
