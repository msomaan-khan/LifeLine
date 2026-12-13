// Admin area: approve/reject requests (FR-15), manage users and reports (FR-16), settings.
const router = require('express').Router();
const { db, getSetting, expireOldRequests } = require('../db');
const { requireRole } = require('../auth');

router.use(requireRole('admin'));

router.get('/stats', (req, res) => {
  expireOldRequests();
  const n = sql => db.prepare(sql).get().n;
  res.json({
    pending: n(`SELECT COUNT(*) n FROM requests WHERE status = 'pending'`),
    open: n(`SELECT COUNT(*) n FROM requests WHERE status IN ('open','accepted')`),
    fulfilled: n(`SELECT COUNT(*) n FROM requests WHERE status = 'fulfilled'`),
    donors: n(`SELECT COUNT(*) n FROM users WHERE role = 'donor'`),
    reports: n(`SELECT COUNT(*) n FROM reports WHERE status = 'open'`),
  });
});

router.get('/requests', (req, res) => {
  expireOldRequests();
  const status = ['pending', 'open', 'accepted', 'fulfilled', 'expired', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
  res.json({ requests: db.prepare(`SELECT q.*, u.name AS requester, u.email AS requester_email FROM requests q
      JOIN users u ON u.id = q.requester_id WHERE q.status = ? ORDER BY q.created_at DESC`).all(status) });
});

router.post('/requests/:id/:decision', (req, res) => {
  const map = { approve: 'open', reject: 'rejected' };
  const next = map[req.params.decision];
  if (!next) return res.status(400).json({ error: 'Decision must be approve or reject.' });
  const info = db.prepare(`UPDATE requests SET status = ? WHERE id = ? AND status = 'pending'`).run(next, req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'No pending request with that id.' });
  res.json({ ok: true, status: next });
});

router.get('/users', (req, res) => {
  const q = '%' + String(req.query.q || '').slice(0, 60) + '%';
  res.json({ users: db.prepare(`SELECT id, name, email, role, blood_group, city, status, created_at FROM users
      WHERE name LIKE ? OR email LIKE ? ORDER BY created_at DESC LIMIT 100`).all(q, q) });
});

router.post('/users/:id/:action', (req, res) => {
  const status = { suspend: 'suspended', activate: 'active' }[req.params.action];
  if (!status) return res.status(400).json({ error: 'Action must be suspend or activate.' });
  if (Number(req.params.id) === req.user.id) return res.status(400).json({ error: 'You cannot change your own account.' });
  const info = db.prepare(`UPDATE users SET status = ? WHERE id = ? AND role != 'admin'`).run(status, req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'User not found.' });
  res.json({ ok: true, status });
});

router.delete('/users/:id', (req, res) => {
  const info = db.prepare(`DELETE FROM users WHERE id = ? AND role != 'admin'`).run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'User not found.' });
  res.status(204).end();
});

router.get('/reports', (req, res) => {
  res.json({ reports: db.prepare(`SELECT r.id, r.reason, r.status, r.created_at, r.request_id,
      q.hospital, q.status AS request_status, u.name AS reporter
      FROM reports r JOIN users u ON u.id = r.reporter_id LEFT JOIN requests q ON q.id = r.request_id
      ORDER BY r.status, r.created_at DESC`).all() });
});

router.post('/reports/:id/resolve', (req, res) => {
  const info = db.prepare(`UPDATE reports SET status = 'resolved' WHERE id = ?`).run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Report not found.' });
  res.json({ ok: true });
});

router.get('/settings', (req, res) => res.json({ eligibility_days: getSetting('eligibility_days'), request_hours: getSetting('request_hours') }));

router.put('/settings', (req, res) => {
  const days = Number(req.body.eligibility_days), hours = Number(req.body.request_hours);
  if (!Number.isInteger(days) || days < 30 || days > 365) return res.status(400).json({ error: 'Eligibility period must be 30 to 365 days.', errors: { eligibility_days: 'Enter 30 to 365.' } });
  if (!Number.isInteger(hours) || hours < 6 || hours > 168) return res.status(400).json({ error: 'Request lifetime must be 6 to 168 hours.', errors: { request_hours: 'Enter 6 to 168.' } });
  const set = db.prepare('UPDATE settings SET value = ? WHERE key = ?');
  set.run(String(days), 'eligibility_days'); set.run(String(hours), 'request_hours');
  res.json({ ok: true });
});

module.exports = router;
