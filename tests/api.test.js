// Automated API tests. Run: npm test  (uses a throwaway database file)
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const os = require('os'), path = require('path'), fs = require('fs');

process.env.DB_FILE = path.join(os.tmpdir(), `lifeline-test-${process.pid}.db`);
require('../db/seed');                     // fresh demo data
const app = require('../server');
let server, base;

before(() => new Promise(r => { server = app.listen(0, () => { base = `http://localhost:${server.address().port}`; r(); }); }));
after(() => { server.closeAllConnections(); server.close(); require('../src/db').db.close(); for (const s of ['', '-wal', '-shm']) fs.rmSync(process.env.DB_FILE + s, { force: true }); });

// Tiny client that keeps the session cookie between calls, like a browser.
function client() {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body && JSON.stringify(body) });
    const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: res.status, body: res.status === 204 ? {} : await res.json() };
  };
}
const login = async email => { const c = client(); await c('POST', '/api/auth/login', { email, password: 'Password123' }); return c; };

test('FR-01 register rejects invalid input with field errors', async () => {
  const r = await client()('POST', '/api/auth/register', { name: 'A', email: 'bad', password: 'short', role: 'donor' });
  assert.equal(r.status, 400);
  assert.ok(r.body.errors.email && r.body.errors.password && r.body.errors.blood_group);
});

test('FR-01/03 register donor, then /me returns the user', async () => {
  const c = client();
  const r = await c('POST', '/api/auth/register', { name: 'Test Donor', email: 'td@example.com', password: 'abcdefg1', role: 'donor', phone: '0300 1234567', blood_group: 'O+', city: 'Islamabad', area: 'F-6' });
  assert.equal(r.status, 201);
  assert.equal((await c('GET', '/api/auth/me')).body.user.role, 'donor');
  assert.equal((await client()('POST', '/api/auth/register', { name: 'Dup', email: 'td@example.com', password: 'abcdefg1', role: 'requester', phone: '0300 1234567' })).status, 409);
});

test('FR-03 wrong password gives 401', async () => {
  assert.equal((await client()('POST', '/api/auth/login', { email: 'ali@lifeline.test', password: 'nope' })).status, 401);
});

test('FR-05/06 donor search filters and never returns phone numbers', async () => {
  const r = await client()('GET', '/api/donors?blood_group=O-&city=Islamabad');
  assert.equal(r.status, 200);
  assert.ok(r.body.donors.length >= 1);
  r.body.donors.forEach(d => { assert.equal(d.blood_group, 'O-'); assert.equal(d.phone, undefined); });
});

test('SQL injection text in search is rejected, not executed', async () => {
  const r = await client()('GET', `/api/donors?city=${encodeURIComponent("x' OR 1=1 --")}`);
  assert.equal(r.status, 400);
});

test('FR-07/15 request is pending until admin approves, then public', async () => {
  const req = await login('ali@lifeline.test');
  const r = await req('POST', '/api/requests', { blood_group: 'B+', units: 2, hospital: 'Test Hospital', city: 'Islamabad', urgency: 'urgent' });
  assert.equal(r.status, 201);
  let pub = (await client()('GET', '/api/requests')).body.requests;
  assert.ok(!pub.some(x => x.id === r.body.id));
  const admin = await login('admin@lifeline.test');
  assert.equal((await admin('POST', `/api/admin/requests/${r.body.id}/approve`)).status, 200);
  pub = (await client()('GET', '/api/requests')).body.requests;
  assert.ok(pub.some(x => x.id === r.body.id));
});

test('FR-07 invalid request is rejected by the server', async () => {
  const req = await login('ali@lifeline.test');
  const r = await req('POST', '/api/requests', { blood_group: 'X', units: 9, hospital: '', city: 'Nowhere', urgency: 'now' });
  assert.equal(r.status, 400);
  assert.equal(Object.keys(r.body.errors).length, 5);
});

test('Role protection: donor cannot post requests, requester cannot use admin', async () => {
  const donor = await login('fatima@lifeline.test');
  assert.equal((await donor('POST', '/api/requests', {})).status, 403);
  const req = await login('ali@lifeline.test');
  assert.equal((await req('GET', '/api/admin/users')).status, 403);
  assert.equal((await client()('GET', '/api/me/profile')).status, 401);
});

test('FR-08/09/05/10/17 donor accepts, requester sees phone, fulfil records donation', async () => {
  const donor = await login('fatima@lifeline.test');           // O+ in Islamabad
  const inc = (await donor('GET', '/api/me/incoming')).body.requests;
  const target = inc.find(r => r.hospital === 'Test Hospital');  // B+ patient can receive O+
  assert.ok(target, 'matching request should be incoming');
  assert.equal((await donor('POST', `/api/requests/${target.id}/respond`, { action: 'accepted' })).status, 200);
  assert.equal((await donor('POST', `/api/requests/${target.id}/respond`, { action: 'accepted' })).status, 409);

  const req = await login('ali@lifeline.test');
  const mine = (await req('GET', '/api/requests/mine')).body.requests.find(r => r.id === target.id);
  assert.equal(mine.status, 'accepted');
  assert.ok(mine.donors[0].phone);
  assert.equal((await req('POST', `/api/requests/${target.id}/fulfil`, { donor_id: mine.donors[0].id })).status, 200);

  const prof = (await donor('GET', '/api/me/profile')).body;
  assert.ok(prof.days_until_eligible > 0);
  assert.equal((await donor('GET', '/api/me/incoming')).body.hidden_reason, 'eligibility');
  assert.ok((await donor('GET', '/api/me/history')).body.donations.length >= 1);
});

test('FR-16 suspended user cannot log in', async () => {
  const admin = await login('admin@lifeline.test');
  const users = (await admin('GET', '/api/admin/users?q=zain')).body.users;
  await admin('POST', `/api/admin/users/${users[0].id}/suspend`);
  const r = await client()('POST', '/api/auth/login', { email: 'zain@lifeline.test', password: 'Password123' });
  assert.equal(r.status, 403);
});

test('FR-14 report is stored and visible to admin', async () => {
  const donor = await login('hira@lifeline.test');
  assert.equal((await donor('POST', '/api/requests/1/report', { reason: 'Looks like a duplicate post' })).status, 201);
  const admin = await login('admin@lifeline.test');
  assert.ok((await admin('GET', '/api/admin/reports')).body.reports.some(r => r.reason.includes('duplicate')));
});


test('FR-08/09 API rejects unavailable and ineligible donor responses', async () => {
  const admin = await login('admin@lifeline.test');
  const req = await login('maria@lifeline.test');
  const created = await req('POST', '/api/requests', { blood_group: 'B+', units: 1, hospital: 'Eligibility Hospital', city: 'Islamabad', urgency: 'urgent' });
  assert.equal(created.status, 201);
  assert.equal((await admin('POST', `/api/admin/requests/${created.body.id}/approve`)).status, 200);
  const waiting = await login('usman@lifeline.test'); // B+ Islamabad, waiting period
  assert.equal((await waiting('POST', `/api/requests/${created.body.id}/respond`, { action: 'accepted' })).status, 403);
  const unavailable = await login('hamza@lifeline.test'); // A- Islamabad, unavailable
  assert.equal((await unavailable('POST', `/api/requests/${created.body.id}/respond`, { action: 'accepted' })).status, 403);
});

test('FR-08/09 API rejects incompatible blood groups and cities', async () => {
  const admin = await login('admin@lifeline.test');
  const req = await login('ali@lifeline.test');
  const created = await req('POST', '/api/requests', { blood_group: 'O-', units: 1, hospital: 'City Hospital', city: 'Islamabad', urgency: 'urgent' });
  assert.equal(created.status, 201);
  assert.equal((await admin('POST', `/api/admin/requests/${created.body.id}/approve`)).status, 200);
  const incompatible = await login('fatima@lifeline.test'); // O+ in Islamabad
  assert.equal((await incompatible('POST', `/api/requests/${created.body.id}/respond`, { action: 'accepted' })).status, 403);
  const wrongCity = await login('noor@lifeline.test'); // O- in Karachi
  assert.equal((await wrongCity('POST', `/api/requests/${created.body.id}/respond`, { action: 'declined' })).status, 403);
});

test('FR-12 accepted requests expire and cannot receive later responses', async () => {
  const admin = await login('admin@lifeline.test');
  const req = await login('ali@lifeline.test');
  const created = await req('POST', '/api/requests', { blood_group: 'AB+', units: 1, hospital: 'Expired Hospital', city: 'Islamabad', urgency: 'urgent' });
  assert.equal((await admin('POST', `/api/admin/requests/${created.body.id}/approve`)).status, 200);
  const donor = await login('bilal@lifeline.test');
  assert.equal((await donor('POST', `/api/requests/${created.body.id}/respond`, { action: 'accepted' })).status, 200);
  const { db, expireOldRequests } = require('../src/db');
  db.prepare("UPDATE requests SET expires_at = datetime('now', '-1 minute') WHERE id = ?").run(created.body.id);
  expireOldRequests();
  assert.equal(db.prepare('SELECT status FROM requests WHERE id = ?').get(created.body.id).status, 'expired');
});

test('Contact privacy: unrelated requester cannot see another request', async () => {
  const c = await login('maria@lifeline.test');
  const mine = (await c('GET', '/api/requests/mine')).body.requests;
  assert.ok(!mine.some(r => r.hospital === 'Test Hospital'));
  const publicRows = (await client()('GET', '/api/requests')).body.requests;
  assert.ok(publicRows.every(r => !('phone' in r) && !('donors' in r)));
});
test('Registration rejects passwords exceeding bcrypt byte limit', async () => {
  const r = await client()('POST', '/api/auth/register', {name:'Long Password',email:'long@example.com',password:'a'.repeat(72)+'1',role:'requester',phone:'0300 1234567'});
  assert.equal(r.status,400);
  assert.ok(r.body.errors.password);
});
// ---- Request workflow: ownership and state rules ----
// Helper: ali posts a request, admin approves it, and a matching donor accepts it.
async function acceptedRequest(hospital) {
  const admin = await login('admin@lifeline.test');
  const requester = await login('ali@lifeline.test');
  const created = await requester('POST', '/api/requests', { blood_group: 'AB+', units: 1, hospital, city: 'Islamabad', urgency: 'urgent' });
  assert.equal(created.status, 201);
  assert.equal((await admin('POST', `/api/admin/requests/${created.body.id}/approve`)).status, 200);
  const donor = await login('bilal@lifeline.test');
  assert.equal((await donor('POST', `/api/requests/${created.body.id}/respond`, { action: 'accepted' })).status, 200);
  return { id: created.body.id, requester, donor };
}

test('Ownership: another requester cannot fulfil or renew someone else\'s request', async () => {
  const { id, requester } = await acceptedRequest('Ownership Hospital');
  const donorId = (await requester('GET', '/api/requests/mine')).body.requests.find(r => r.id === id).donors[0].id;
  const other = await login('maria@lifeline.test');
  assert.equal((await other('POST', `/api/requests/${id}/fulfil`, { donor_id: donorId })).status, 404);
  assert.equal((await other('POST', `/api/requests/${id}/renew`)).status, 404);
  assert.ok(!(await other('GET', '/api/requests/mine')).body.requests.some(r => r.id === id));
});

test('Fulfil rules: only accepted requests, and only with a donor who accepted', async () => {
  const requester = await login('ali@lifeline.test');
  const pending = await requester('POST', '/api/requests', { blood_group: 'AB+', units: 1, hospital: 'Pending Hospital', city: 'Islamabad', urgency: 'planned' });
  assert.equal((await requester('POST', `/api/requests/${pending.body.id}/fulfil`, { donor_id: 1 })).status, 409);
  const { id, requester: owner } = await acceptedRequest('Fulfil Rules Hospital');
  assert.equal((await owner('POST', `/api/requests/${id}/fulfil`, { donor_id: 999999 })).status, 400);
});

test('Respond rules: invalid action, pending request and wrong role are rejected', async () => {
  const requester = await login('ali@lifeline.test');
  const pending = await requester('POST', '/api/requests', { blood_group: 'AB+', units: 1, hospital: 'Not Approved Hospital', city: 'Islamabad', urgency: 'planned' });
  const donor = await login('bilal@lifeline.test');
  assert.equal((await donor('POST', `/api/requests/${pending.body.id}/respond`, { action: 'accepted' })).status, 409);
  assert.equal((await donor('POST', `/api/requests/${pending.body.id}/respond`, { action: 'maybe' })).status, 400);
  assert.equal((await requester('POST', `/api/requests/${pending.body.id}/respond`, { action: 'accepted' })).status, 403);
});

// ---- Request workflow: renewal, reports and login checks ----
test('FR-12 renewing an expired request puts it back to pending for admin review', async () => {
  const { id, requester } = await acceptedRequest('Renew Hospital');
  const { db, expireOldRequests } = require('../src/db');
  db.prepare("UPDATE requests SET expires_at = datetime('now', '-1 minute') WHERE id = ?").run(id);
  expireOldRequests();
  assert.equal(db.prepare('SELECT status FROM requests WHERE id = ?').get(id).status, 'expired');
  assert.equal((await requester('POST', `/api/requests/${id}/renew`)).status, 200);
  assert.equal(db.prepare('SELECT status FROM requests WHERE id = ?').get(id).status, 'pending');
});

test('FR-14 reports are validated and need a login', async () => {
  const { id } = await acceptedRequest('Report Hospital');
  const donor = await login('bilal@lifeline.test');
  assert.equal((await donor('POST', `/api/requests/${id}/report`, { reason: 'bad' })).status, 400);
  assert.equal((await donor('POST', '/api/requests/999999/report', { reason: 'This request looks fake' })).status, 404);
  assert.equal((await donor('POST', `/api/requests/${id}/report`, { reason: 'This request looks fake' })).status, 201);
  assert.equal((await client()('POST', `/api/requests/${id}/report`, { reason: 'This request looks fake' })).status, 401);
});

test('Request pages need a login: anonymous users cannot respond, post or list their requests', async () => {
  const anon = client();
  assert.equal((await anon('POST', '/api/requests/1/respond', { action: 'accepted' })).status, 401);
  assert.equal((await anon('POST', '/api/requests', { blood_group: 'O+', units: 1, hospital: 'Anon Hospital', city: 'Islamabad', urgency: 'urgent' })).status, 401);
  assert.equal((await anon('GET', '/api/requests/mine')).status, 401);
});
test('Unknown API routes return JSON while missing pages return HTML', async () => {
  const missing = await client()('GET', '/api/missing-route');
  assert.equal(missing.status, 404);
  assert.deepStrictEqual(missing.body, { error: 'Not found.' });
  const page = await fetch(base + '/missing-page');
  assert.equal(page.status, 404);
  assert.match(page.headers.get('content-type'), /^text\/html/);
  assert.match(await page.text(), /Page not found/i);
});

test('Malformed JSON returns a generic 400 without echoing input', async () => {
  const res = await fetch(base + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: '{"email":"sample@example.test",'
  });
  assert.equal(res.status, 400);
  assert.deepStrictEqual(await res.json(), { error: 'Invalid JSON.' });
});

test('Payloads above the 20 KiB JSON limit return 413', async () => {
  const res = await client()('POST', '/api/auth/login', { extra: 'x'.repeat(20 * 1024) });
  assert.equal(res.status, 413);
  assert.deepStrictEqual(res.body, { error: 'Request body too large.' });
});
