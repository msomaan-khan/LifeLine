// Logged-in user's own data: profile (FR-04), incoming requests (FR-08), history (FR-17), delete account.
const router = require('express').Router();
const { db, expireOldRequests, daysUntilEligible, getSetting, COMPATIBLE } = require('../db');
const { requireLogin, requireRole } = require('../auth');
const v = require('../validate');

router.get('/profile', requireLogin, (req, res) => {
  const u = db.prepare(`SELECT id, name, email, role, phone, blood_group, city, area, available, last_donation
                        FROM users WHERE id = ?`).get(req.user.id);
  res.json({ ...u, available: !!u.available, days_until_eligible: daysUntilEligible(u.last_donation),
    eligibility_days: getSetting('eligibility_days') });
});

router.put('/profile', requireLogin, (req, res) => {
  const b = req.body, donor = req.user.role === 'donor';
  const name = v.str(b.name), phone = v.str(b.phone), area = v.str(b.area), last = v.str(b.last_donation);
  const errors = v.check([
    ['name', name.length >= 2 && name.length <= 60, 'Enter your name (2 to 60 characters).'],
    ['phone', v.isPhone(phone), 'Enter a valid phone number.'],
    ['blood_group', !donor || v.GROUPS.includes(b.blood_group), 'Choose your blood group.'],
    ['city', !donor || v.CITIES.includes(b.city), 'Choose your city.'],
    ['area', !donor || (area.length >= 2 && area.length <= 40), 'Enter your area.'],
    ['last_donation', !donor || !last || v.isDate(last), 'Enter a valid past date.'],
  ]);
  if (errors) return res.status(400).json({ error: 'Please fix the highlighted fields.', errors });
  if (donor) {
    db.prepare(`UPDATE users SET name=?, phone=?, blood_group=?, city=?, area=?, available=?, last_donation=? WHERE id=?`)
      .run(name, phone, b.blood_group, b.city, area, b.available ? 1 : 0, last || null, req.user.id);
  } else {
    db.prepare('UPDATE users SET name=?, phone=? WHERE id=?').run(name, phone, req.user.id);
  }
  res.json({ ok: true, message: 'Profile saved.' });
});

// Quick availability switch on the dashboard.
router.patch('/availability', requireRole('donor'), (req, res) => {
  if (typeof req.body.available !== 'boolean') return res.status(400).json({ error: 'available must be true or false.' });
  db.prepare('UPDATE users SET available = ? WHERE id = ?').run(req.body.available ? 1 : 0, req.user.id);
  res.json({ ok: true, available: req.body.available });
});

// FR-08: open requests in the donor's city whose patient group can receive the donor's blood.
// Hidden while the donor is unavailable or inside the eligibility period (FR-10).
router.get('/incoming', requireRole('donor'), (req, res) => {
  expireOldRequests();
  const d = db.prepare('SELECT blood_group, city, available, last_donation FROM users WHERE id = ?').get(req.user.id);
  const wait = daysUntilEligible(d.last_donation);
  if (!d.available || wait > 0) return res.json({ requests: [], hidden_reason: wait > 0 ? 'eligibility' : 'unavailable', days_until_eligible: wait });
  const patientGroups = Object.keys(COMPATIBLE).filter(p => COMPATIBLE[p].includes(d.blood_group));
  const rows = db.prepare(`SELECT q.id, q.blood_group, q.units, q.hospital, q.city, q.urgency, q.status, q.expires_at
      FROM requests q
      WHERE q.status IN ('open','accepted') AND q.city = ?
        AND q.blood_group IN (${patientGroups.map(() => '?').join(',')})
        AND NOT EXISTS (SELECT 1 FROM responses r WHERE r.request_id = q.id AND r.donor_id = ?)
      ORDER BY CASE q.urgency WHEN 'critical' THEN 0 WHEN 'urgent' THEN 1 ELSE 2 END, q.expires_at`)
    .all(d.city, ...patientGroups, req.user.id);
  const accepted = db.prepare(`SELECT q.id, q.blood_group, q.hospital, q.city, q.status, u.name AS requester, u.phone AS requester_phone
      FROM responses r JOIN requests q ON q.id = r.request_id JOIN users u ON u.id = q.requester_id
      WHERE r.donor_id = ? AND r.action = 'accepted' AND q.status = 'accepted'`).all(req.user.id);
  res.json({ requests: rows, accepted });
});

router.get('/history', requireRole('donor'), (req, res) => {
  res.json({ donations: db.prepare('SELECT donated_on, hospital, units FROM donations WHERE donor_id = ? ORDER BY donated_on DESC').all(req.user.id) });
});

// Privacy NFR: users can delete their own account and data.
router.delete('/profile', requireLogin, (req, res) => {
  if (req.user.role === 'admin') return res.status(400).json({ error: 'Admin accounts cannot be self-deleted.' });
  db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
  req.session.destroy(() => { res.clearCookie('ll.sid'); res.status(204).end(); });
});

module.exports = router;
