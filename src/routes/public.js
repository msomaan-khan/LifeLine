// Public data: donor search (FR-06) and active requests list.
const router = require('express').Router();
const { db, expireOldRequests, daysUntilEligible } = require('../db');
const v = require('../validate');

router.get('/meta', (req, res) => res.json({ groups: v.GROUPS, cities: v.CITIES }));

// FR-06 search by blood group and city. FR-05: phone is never returned here, only first name + area.
router.get('/donors', (req, res) => {
  const group = req.query.blood_group || '', city = req.query.city || '';
  if (group && !v.GROUPS.includes(group)) return res.status(400).json({ error: 'Unknown blood group.' });
  if (city && !v.CITIES.includes(city)) return res.status(400).json({ error: 'Unknown city.' });
  const rows = db.prepare(`SELECT id, name, blood_group, city, area, available, last_donation FROM users
      WHERE role = 'donor' AND status = 'active'
        AND (? = '' OR blood_group = ?) AND (? = '' OR city = ?)
      ORDER BY name`).all(group, group, city, city);
  const donors = rows.map(d => {
    const wait = daysUntilEligible(d.last_donation);
    const [first, last = ''] = d.name.split(' ');
    return { id: d.id, name: first + (last ? ' ' + last[0] + '.' : ''), blood_group: d.blood_group,
      city: d.city, area: d.area, available: !!d.available && wait === 0, days_until_eligible: wait };
  }).sort((a, b) => b.available - a.available || a.days_until_eligible - b.days_until_eligible);
  res.json({ count: donors.length, donors });
});

// Open (admin-approved, not expired) requests, optional filters.
router.get('/requests', (req, res) => {
  expireOldRequests();
  const group = req.query.blood_group || '', city = req.query.city || '';
  const limit = Math.min(Number(req.query.limit) || 50, 50);
  const rows = db.prepare(`SELECT id, blood_group, units, hospital, city, urgency, status, expires_at, created_at
      FROM requests WHERE status IN ('open','accepted')
        AND (? = '' OR blood_group = ?) AND (? = '' OR city = ?)
      ORDER BY CASE urgency WHEN 'critical' THEN 0 WHEN 'urgent' THEN 1 ELSE 2 END, expires_at
      LIMIT ?`).all(group, group, city, city, limit);
  res.json({ requests: rows });
});

module.exports = router;
