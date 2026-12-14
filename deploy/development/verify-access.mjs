// One new synthetic cohort per rehearsal. Keep history and consent records.
// Only the provider boundaries are simulated. Nest, Auth, RLS and S3 are real.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createApplication } from '../../apps/api/dist/application.js';
import { loadConfig } from '../../apps/api/dist/config.js';
import { SafeLogger } from '../../apps/api/dist/logger.js';
import { ApiClient } from '../../packages/api-client/dist/index.js';
import { acquireSupervisor, developmentTarget } from './local.mjs';

const root = '.qa/issue-209/';
const checks = [];
const pass = check => checks.push({ check, status: 'PASS' });
const terms = { terms_accepted: true, terms_version: '2026-09-21' };
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6rGQAAAAASUVORK5CYII=';
const originalFetch = globalThis.fetch;
const mail = [], logs = [], sensitive = [];
const randomPassword = () => randomBytes(24).toString('hex');
const id = randomUUID();
const profiles = Object.fromEntries(['admin', 'minor', 'guardian', 'coach', 'outsider', 'managed'].map(role =>
  [role, { email: role + '-' + id + '@synthetic.example.test', password: randomPassword() }]));
const privatePath = root + 'roles-' + id + '.json';
const saveProfiles = () => writeFileSync(privatePath, JSON.stringify(profiles, null, 2) + '\n', { mode: 0o600 });
const privateProjection = value => assert.doesNotMatch(JSON.stringify(value), /"(?:email|phone|birthdate|note|records|guardians?)":|@synthetic\.example\.test|Reserva DEV209/);

async function verify(db, api) {
  const origin = api.NATIVE_AUTH_ISSUER;
  const client = (access, ip = randomUUID()) => new ApiClient({ origin, nativeAuth: true, accessToken: async () => access ?? null,
    authProxy: { secret: api.NATIVE_AUTH_PROXY_SECRET, clientIp: ip },
    invitationProxy: { secret: api.INVITATION_PROXY_SECRET, clientIp: ip } });
  const login = async role => {
    const tokens = await client().loginPassword({ body: profiles[role] });
    sensitive.push(tokens.access_token, tokens.refresh_token);
    return client(tokens.access_token);
  };
  saveProfiles();
  for (const [role, profile] of Object.entries(profiles)) {
    sensitive.push(profile.email, profile.password);
    if (role !== 'managed') await client().registerPassword({ body: { ...profile, ...terms,
      full_name: 'Prueba DEV209 ' + role, birthdate: role === 'minor' ? '2014-01-01' : '1990-01-01' } });
  }
  const admin = await login('admin'), minor = await login('minor'), guardian = await login('guardian');
  const coach = await login('coach'), outsider = await login('outsider');
  assert.equal((await admin.getCurrentAccountConsent()).accepted, true);
  const { group_id: groupId } = await admin.createGroup({ body: { name: 'Prueba permisos DEV209', sport: 'Tenis' } });
  const params = { groupId };
  const { group_id: other } = await outsider.createGroup({ body: { name: 'Prueba aislamiento DEV209', sport: 'Tenis' } });
  const { user_id: user } = await admin.getSession();
  const { user_id: athleteUserId } = await minor.getSession();
  const { user_id: coachId } = await coach.getSession();
  // Match the project's capacity fixture, exclusively in this newly created group.
  await db.query('insert into app_private.billing_legacy_groups(group_id) values($1)', [groupId]);
  await db.query("insert into public.memberships(user_id,group_id,role,status,joined_at) values($1,$2,'COACH','ACTIVE',now())", [coachId, groupId]);
  await admin.joinAsAthlete({ params });
  const group = await admin.getGroup({ params });
  assert.deepEqual(group.roles.sort(), ['ADMIN', 'ATHLETE']);
  const defaults = { athletes_can_view_group_stats: false, guardians_can_view_group_stats: false };
  assert.deepEqual(group.settings, defaults);
  await assert.rejects(outsider.getGroup({ params }), { status: 404 });
  await assert.rejects(admin.getGroup({ params: { groupId: other } }), { status: 404 });
  pass('adult-terms-dual-role-defaults-and-cross-tenant-404');

  const joined = await minor.joinByCode({ body: { code: group.invite_code } });
  assert.equal(joined.membership.status, 'PENDING');
  const membershipId = (await minor.listMembershipOnboarding()).data[0].membership_id;
  const decision = { params: { groupId, membershipId } };
  await assert.rejects(minor.getGroup({ params }), { status: 404 });
  await assert.rejects(admin.approveMembership(decision), error => error.status === 422 && error.error.code === 'minor_requires_guardian');
  await admin.createGuardianship({ params, body: { athlete_user_id: athleteUserId, full_name: 'Tutor DEV209',
    email: profiles.guardian.email, relationship: 'Tutor' } });
  await assert.rejects(admin.approveMembership(decision), error => error.status === 422 && error.error.code === 'minor_requires_guardian_consent');
  const report = { params, query: { period: 'season' } };
  assert.ok(!(await admin.getGroupAttendanceReport(report)).by_athlete.some(row => row.membership_id === membershipId));
  assert.equal((await db.query('select membership_id from public.v_attendance_roster where membership_id=$1', [membershipId])).rowCount, 0);
  const consent = { params: { membershipId }, body: { accepted: true } };
  await assert.rejects(outsider.consentMembershipData(consent), { status: 404 });
  assert.equal((await guardian.consentMembershipData(consent)).status, 'PENDING');
  await admin.approveMembership(decision);
  const ward = { params: { groupId, athleteUserId }, query: { period: 'season' } };
  privateProjection(await guardian.getWard({ params: { athleteUserId } }));
  assert.equal((await db.query(`select m.id from public.memberships m join public.guardianships g on g.athlete_user_id=m.user_id
    join public.consents c on c.guardianship_id=g.id where m.id=$1 and m.status='ACTIVE' and g.status='ACTIVE'
    and c.consent_type='DATA_PROCESSING_MINOR' and c.revoked_at is null`, [membershipId])).rowCount, 1);
  pass('minor-pending-hidden-422-twice-consent-then-admin-approval');

  const managed = await admin.createManagedMember({ params, body: { full_name: 'Persona gestionada DEV209',
    email: profiles.managed.email, birthdate: '1990-01-01' } });
  const managedParams = { groupId, membershipId: managed.membership_id };
  const managedId = (await db.query('select user_id from public.memberships where id=$1', [managed.membership_id])).rows[0].user_id;
  await assert.rejects(login('managed'), { status: 401 });
  const statuses = ['PRESENT','PRESENT','PRESENT','PRESENT','PRESENT','PRESENT','LATE','ABSENT','ABSENT','EXCUSED'];
  let first;
  for (const [index, status] of statuses.entries()) {
    const activityId = randomUUID();
    first ??= activityId;
    await db.query(`insert into public.activities(id,group_id,activity_type_id,title,starts_at,ends_at,created_by)
      values($1,$2,'b2c3d4e5-0001-4b3c-8d4e-111111111111',$3,now(),now()+interval '1 hour',$4)`,
    [activityId, groupId, 'Prueba DEV209 ' + (index + 1), user]);
    const records = [{ membership_id: membershipId, status, note: 'Reserva DEV209' }];
    if (index === 0) records.push({ membership_id: managed.membership_id, status: 'LATE' });
    await admin.saveAttendance({ params: { groupId, activityId }, body: { records } });
  }
  const target = { groupId, activityId: first, membershipId };
  const roster = await coach.getAttendanceRoster({ params: { groupId, activityId: first } });
  assert.equal(roster.roster.find(row => row.membership_id === membershipId).note, null);
  await assert.rejects(coach.updateAttendance({ params: target, body: { note: 'Cambio' } }), { status: 403 });
  await assert.rejects(coach.clearAttendance({ params: target }), { status: 403 });
  const count = await db.query(`select a.id from public.attendance_records a join public.activities e on e.id=a.activity_id
    where e.group_id=$1 and a.recorded_by=$2 and a.recorded_at is not null`, [groupId, user]);
  assert.equal(count.rowCount, 11);
  for (const status of ['LATE', 'PRESENT']) {
    const changed = await coach.updateAttendance({ params: target, body: { status } });
    assert.equal(changed.records[0].note, null);
  }
  const corrected = await db.query(`select id from public.attendance_records where activity_id=$1 and membership_id=$2
    and recorded_by=$3 and recorded_at is not null and status='PRESENT' and note='Reserva DEV209'`, [first, membershipId, coachId]);
  assert.equal(corrected.rowCount, 1);
  assert.equal((await admin.getMyAttendanceHistory(report)).totals.attendance_pct, null);
  privateProjection(await coach.getGroupAttendanceReport(report));
  await assert.rejects(outsider.getWardAttendanceHistory(ward), { status: 404 });
  const stats = { params };
  try {
    for (const athletes of [false, true]) for (const guardians of [false, true]) {
      await admin.updateGroupSettings({ params, body: { athletes_can_view_group_stats: athletes, guardians_can_view_group_stats: guardians } });
      for (const [actor, allowed] of [[minor, athletes], [guardian, guardians]]) {
        if (allowed) privateProjection(await actor.getGroupStats(stats));
        else await assert.rejects(actor.getGroupStats(stats), error => error.status === 403 && error.error.code === 'group_stats_disabled');
      }
      const own = await minor.getMyAttendanceHistory(report);
      assert.equal(own.totals.attendance_pct, 77.8);
      assert.equal(own.totals.convened, 10);
      assert.deepEqual((await guardian.getWardAttendanceHistory(ward)).totals, own.totals);
    }
  } finally { await admin.updateGroupSettings({ params, body: defaults }); }
  pass('history-77.8-null-four-toggle-combinations-coach-v5-recorded-by');

  // An ACTIVE athlete's age correction requires the actual administrator's review.
  const birthday = (await db.query("select (app_private.chile_today()-interval '18 years')::date::text as day")).rows[0].day;
  const correction = await minor.updateOwnProfile({ body: { full_name: 'Prueba DEV209 minor', phone: null, birthdate: birthday } });
  assert.equal(correction.birthdate_change_pending, true);
  assert.equal((await guardian.getWardAttendanceHistory(ward)).totals.attendance_pct, 77.8);
  const { birthdate_request: request } = await minor.getProfileContext();
  const review = await admin.reviewBirthdate({ params: { requestId: request.id }, body: { group_id: groupId, approve: true } });
  assert.equal(review.status, 'APPLIED');
  await assert.rejects(guardian.getWardAttendanceHistory(ward), { status: 404 });
  assert.equal((await minor.getMyAttendanceHistory(report)).totals.attendance_pct, 77.8);
  const preserved = await db.query(`select c.id from public.guardianships g join public.consents c on c.guardianship_id=g.id
    where g.athlete_user_id=$1 and g.status='INACTIVE' and g.deactivated_at is not null`, [athleteUserId]);
  assert.equal(preserved.rowCount, 1);
  pass('guardian-history-v3-denied-at-18-after-admin-review-consent-history-preserved');

  await admin.uploadAvatar({ body: { type: 'image/png', content_base64: png } });
  const url = (await admin.getOwnProfile()).avatar_url;
  const [ownerId, fileName] = url.slice('/profile/avatar/'.length).split('/');
  const avatar = { params: { ownerId, fileName } };
  assert.equal((await admin.getAvatar(avatar)).content_base64, png);
  await assert.rejects(outsider.getAvatar(avatar), { status: 404 });
  assert.equal((await fetch(api.S3_ENDPOINT + '/' + api.S3_AVATAR_BUCKET + '/' + ownerId + '/' + fileName)).status, 403);
  pass('private-avatar-owner-200-outsider-404-anonymous-403');

  const invite = async body => {
    const before = mail.length;
    const result = await admin.sendInvitation({ body: { group_id: groupId, ...body } });
    assert.equal(mail.length, before + 1);
    const token = mail.at(-1).text.match(/invitations\/([a-f0-9]{64})/)[1];
    sensitive.push(token);
    return { token, invitation: result.invitation };
  };
  assert.equal((await admin.requestManagedActivation({ params: managedParams })).status, 'READY');
  const activation = await invite({ action: 'activate', membership_id: managed.membership_id });
  const claim = { body: { token: activation.token, registration: { ...profiles.managed, ...terms } } };
  await client().claimInvitation(claim);
  await assert.rejects(client().claimInvitation(claim), { status: 404 });
  const claimed = await login('managed');
  assert.equal((await claimed.getSession()).user_id, managedId);
  assert.equal((await claimed.getMyAttendanceHistory(report)).totals.late, 1);
  const expired = await invite({ action: 'send', email: 'expired-' + id + '@synthetic.example.test', role: 'ATHLETE' });
  await db.query("update public.invitations set created_at=now()-interval '8 days',expires_at=now()-interval '1 day' where id=$1 and group_id=$2", [expired.invitation.id, groupId]);
  await assert.rejects(client().previewInvitation({ body: { token: expired.token } }), { status: 410 });
  assert.equal((await db.query('select status from public.invitations where id=$1', [expired.invitation.id])).rows[0].status, 'EXPIRED');
  pass('managed-login-denied-directed-claim-retains-id-history-replay-denied-invite-expired');

  const old = { ...profiles.managed };
  await client().requestRecovery({ body: { email: old.email } });
  const token = new URL(mail.at(-1).text.match(/http:\/\/\S+/)[0]).searchParams.get('token');
  assert.match(token, /^[a-f0-9]{64}$/);
  profiles.managed.password = randomPassword();
  sensitive.push(token, profiles.managed.password);
  const reset = { body: { token, password: profiles.managed.password } };
  await client().resetPassword(reset);
  saveProfiles();
  await assert.rejects(client().resetPassword(reset), { status: 401 });
  await assert.rejects(claimed.getSession(), { status: 401 });
  await assert.rejects(client().loginPassword({ body: old }), { status: 401 });
  assert.equal((await (await login('managed')).getSession()).user_id, managedId);
  const invalid = { body: { email: 'rate-' + id + '@synthetic.example.test', password: randomPassword() } };
  const limited = client();
  for (let i = 0; i < 5; i++) await assert.rejects(limited.loginPassword(invalid), { status: 401 });
  await assert.rejects(limited.loginPassword(invalid), { status: 429 });
  pass('recovery-one-use-previous-session-revoked-login-rate-limit-429');
  const serialized = logs.join('\n');
  assert.ok(logs.length && ![...sensitive, api.NATIVE_AUTH_SECRET, api.NATIVE_AUTH_PROXY_SECRET, '@synthetic.example.test',
    '1990-01-01', '2014-01-01', url].some(value => serialized.includes(value)));
  pass('safe-logger-synthetic-canaries');
}

let app, owner, release;
try {
  const destination = await developmentTarget();
  owner = destination.owner;
  release = acquireSupervisor();
  const api = destination.api;
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith('https://api.pwnedpasswords.com/range/')) return new Response('A'.repeat(35) + ':0');
    if (String(url) === 'https://api.resend.com/emails') {
      mail.push(JSON.parse(options.body));
      return Response.json({ id: randomUUID() });
    }
    assert.ok([api.NATIVE_AUTH_ISSUER, api.S3_ENDPOINT].includes(new URL(url).origin));
    return originalFetch(url, { ...options, redirect: 'error' });
  };
  app = await createApplication(loadConfig({ ...api, RESEND_API_KEY: 'synthetic',
    INVITATION_EMAIL_FROM: 'local@synthetic.example.test' }), new SafeLogger(line => logs.push(line)));
  await app.listen(Number(api.PORT), api.HOST);
  await verify(owner, api);
  const result = { status: 'PASS', date: new Date().toISOString(), environment: 'dev209-local-persistent',
    mailTransport: 'simulated', passwordBreachCheck: 'simulated', externalReceipts: 'PENDING', checks };
  writeFileSync(root + 'access.json', JSON.stringify(result, null, 2) + '\n', { mode: 0o600 });
  console.log(JSON.stringify(result));
} catch (error) {
  console.error(JSON.stringify({ status: 'FAIL', completed: checks, line: error.stack?.match(/verify-access\.mjs:(\d+)/)?.[1],
    http: error.status, code: /^[a-z_]+$/.test(error.error?.code ?? '') ? error.error.code : undefined }));
  process.exitCode = 1;
} finally {
  globalThis.fetch = originalFetch;
  try { await app?.close(); await owner?.end(); } finally { release?.(); }
}
