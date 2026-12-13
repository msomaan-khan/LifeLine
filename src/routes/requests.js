// Blood requests: post (FR-07), my requests, respond (FR-09), fulfil, renew (FR-12), report (FR-14).
const router = require('express').Router();
const { db, getSetting, expireOldRequests, daysUntilEligible, COMPATIBLE } = require('../db');
const { requireLogin, requireRole } = require('../auth');
const v = require('../validate');

const expiry = () => `datetime('now', '+${getSetting('request_hours')} hours')`;

router.post('/', requireRole('requester'), (req, res) => {
  const b = req.body;
  const units = Number(b.units), hospital = v.str(b.hospital), reason = v.str(b.reason);
  const errors = v.check([
    ['blood_group', v.GROUPS.includes(b.blood_group), 'Choose the patient’s blood group.'],
    ['units', Number.isInteger(units) && units >= 1 && units <= 6, 'Units must be between 1 and 6.'],
    ['hospital', hospital.length >= 3 && hospital.length <= 80, 'Enter the hospital name.'],
    ['city', v.CITIES.includes(b.city), 'Choose a city.'],
    ['urgency', v.URGENCY.includes(b.urgency), 'Choose an urgency level.'],
    ['reason', reason.length <= 300, 'Reason must be under 300 characters.'],
  ]);
  if (errors) return res.status(400).json({ error: 'Please fix the highlighted fields.', errors });
  // FR-15: new requests start as "pending" and are only public after admin approval.
  const info = db.prepare(`INSERT INTO requests (requester_id, blood_group, units, hospital, city, urgency, reason, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ${expiry()})`)
    .run(req.user.id, b.blood_group, units, hospital, b.city, b.urgency, reason || null);
  res.status(201).json({ id: info.lastInsertRowid, reference: 'LL-' + (1000 + Number(info.lastInsertRowid)), status: 'pending' });
});

// Requester's own requests, with donors who accepted (their phone is shown here only – FR-05).
router.get('/mine', requireRole('requester'), (req, res) => {
  expireOldRequests();
  const requests = db.prepare('SELECT * FROM requests WHERE requester_id = ? ORDER BY created_at DESC').all(req.user.id);
  const acc = db.prepare(`SELECT u.id, u.name, u.phone, u.area, u.city, r.created_at FROM responses r
      JOIN users u ON u.id = r.donor_id WHERE r.request_id = ? AND r.action = 'accepted'`);
  res.json({ requests: requests.map(r => ({ ...r, donors: acc.all(r.id) })) });
});

// FR-09 donor accepts or declines.
router.post('/:id/respond', requireRole('donor'), (req, res) => {
  const action = req.body.action;
  if (!['accepted', 'declined'].includes(action)) return res.status(400).json({ error: 'Action must be accepted or declined.' });
  expireOldRequests();
  const r = db.prepare('SELECT * FROM requests WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Request not found.' });
  if (!['open', 'accepted'].includes(r.status)) return res.status(409).json({ error: 'This request is no longer open.' });
  // Enforce matching and eligibility on the server; the browser can be bypassed.
  const donor = db.prepare(`SELECT blood_group, city, available, last_donation
    FROM users WHERE id = ? AND role = 'donor' AND status = 'active'`).get(req.user.id);
  if (!donor || !donor.available || daysUntilEligible(donor.last_donation) > 0)
    return res.status(403).json({ error: 'You are not currently eligible or available to respond.' });
  if (donor.city !== r.city || !(COMPATIBLE[r.blood_group] || []).includes(donor.blood_group))
    return res.status(403).json({ error: 'This request does not match your city or blood group.' });
  try {
    db.prepare('INSERT INTO responses (request_id, donor_id, action) VALUES (?, ?, ?)').run(r.id, req.user.id, action);
  } catch (e) {
    return res.status(409).json({ error: 'You have already responded to this request.' });
  }
  if (action === 'accepted') db.prepare(`UPDATE requests SET status = 'accepted' WHERE id = ?`).run(r.id);
  res.json({ ok: true, message: action === 'accepted'
    ? 'Accepted. Your phone number is now shared with this requester only.' : 'Request declined.' });
});

// Requester marks the request fulfilled and names the donor who gave blood -> donation history + timer.
router.post('/:id/fulfil', requireRole('requester'), (req, res) => {
  const r = db.prepare('SELECT * FROM requests WHERE id = ? AND requester_id = ?').get(req.params.id, req.user.id);
  if (!r) return res.status(404).json({ error: 'Request not found.' });
  if (r.status !== 'accepted') return res.status(409).json({ error: 'Only accepted requests can be fulfilled.' });
  const donorId = Number(req.body.donor_id);
  const ok = db.prepare(`SELECT 1 FROM responses WHERE request_id = ? AND donor_id = ? AND action = 'accepted'`).get(r.id, donorId);
  if (!ok) return res.status(400).json({ error: 'Choose a donor who accepted this request.' });
  const today = new Date().toISOString().slice(0, 10);
  db.transaction(() => {
    db.prepare(`UPDATE requests SET status = 'fulfilled' WHERE id = ?`).run(r.id);
    db.prepare('INSERT INTO donations (donor_id, request_id, hospital, units, donated_on) VALUES (?, ?, ?, 1, ?)').run(donorId, r.id, r.hospital, today);
    db.prepare('UPDATE users SET last_donation = ? WHERE id = ?').run(today, donorId);
  })();
  res.json({ ok: true });
});

// FR-12 renew an open or expired request for another period.
router.post('/:id/renew', requireRole('requester'), (req, res) => {
  const r = db.prepare('SELECT * FROM requests WHERE id = ? AND requester_id = ?').get(req.params.id, req.user.id);
  if (!r) return res.status(404).json({ error: 'Request not found.' });
  if (!['open', 'expired', 'accepted'].includes(r.status)) return res.status(409).json({ error: 'This request cannot be renewed.' });
  db.prepare(`UPDATE requests SET expires_at = ${expiry()}, status = CASE status WHEN 'expired' THEN 'pending' ELSE status END WHERE id = ?`).run(r.id);
  res.json({ ok: true });
});

// FR-14 report a fake request.
router.post('/:id/report', requireLogin, (req, res) => {
  const reason = v.str(req.body.reason);
  if (reason.length < 5 || reason.length > 300) return res.status(400).json({ error: 'Describe the problem in 5 to 300 characters.' });
  if (!db.prepare('SELECT 1 FROM requests WHERE id = ?').get(req.params.id)) return res.status(404).json({ error: 'Request not found.' });
  db.prepare('INSERT INTO reports (reporter_id, request_id, reason) VALUES (?, ?, ?)').run(req.user.id, req.params.id, reason);
  res.status(201).json({ ok: true, message: 'Thanks. An admin will review this report.' });
});

module.exports = router;
