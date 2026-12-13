// Registration, login, logout and "who am I" (FR-01, FR-03).
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { db } = require('../db');
const v = require('../validate');

// Simple in-memory limit: 5 failed logins per email+IP per 15 minutes (slows password guessing).
const failed = new Map();
const WINDOW = 15 * 60000;
const recent = key => (failed.get(key) || []).filter(t => Date.now() - t < WINDOW);
const tooMany = key => recent(key).length >= 5;
setInterval(() => { for (const key of failed.keys()) { const times = recent(key); if (times.length) failed.set(key, times); else failed.delete(key); } }, WINDOW).unref();

router.post('/register', (req, res) => {
  const b = req.body;
  const name = v.str(b.name), email = v.str(b.email).toLowerCase(), password = b.password || '';
  const role = b.role, phone = v.str(b.phone), group = b.blood_group, city = b.city, area = v.str(b.area);
  const errors = v.check([
    ['name', name.length >= 2 && name.length <= 60, 'Enter your name (2 to 60 characters).'],
    ['email', v.isEmail(email), 'Enter a valid email address.'],
    ['password', typeof password === 'string' && password.length >= 8 && Buffer.byteLength(password, 'utf8') <= 72 && /\d/.test(password),
      'Password needs at least 8 characters including a number, and at most 72 UTF-8 bytes.'],
    ['role', ['donor', 'requester'].includes(role), 'Choose donor or requester.'],
    ['phone', v.isPhone(phone), 'Enter a valid phone number, e.g. 0300 1234567.'],
    ['blood_group', role !== 'donor' || v.GROUPS.includes(group), 'Choose your blood group.'],
    ['city', role !== 'donor' || v.CITIES.includes(city), 'Choose your city.'],
    ['area', role !== 'donor' || (area.length >= 2 && area.length <= 40), 'Enter your area, e.g. G-10.'],
  ]);
  if (errors) return res.status(400).json({ error: 'Please fix the highlighted fields.', errors });
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email))
    return res.status(409).json({ error: 'An account with this email already exists.', errors: { email: 'Email already registered.' } });

  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare(`INSERT INTO users (name, email, password_hash, role, phone, blood_group, city, area)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(name, email, hash, role, phone, role === 'donor' ? group : null, role === 'donor' ? city : null, role === 'donor' ? area : null);
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: 'Unable to start session.' });
    req.session.userId = info.lastInsertRowid;
    res.status(201).json({ id: info.lastInsertRowid, name, role });
  });
});

router.post('/login', (req, res) => {
  const email = v.str(req.body.email).toLowerCase(), password = req.body.password || '';
  const key = email + '|' + req.ip;
  if (tooMany(key)) return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 72 || !bcrypt.compareSync(password, user.password_hash)) {
    failed.set(key, [...recent(key), Date.now()]);
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  }
  if (user.status !== 'active') return res.status(403).json({ error: 'This account has been suspended.' });
  failed.delete(key);
  // New session id on login prevents session fixation.
  req.session.regenerate(() => {
    req.session.userId = user.id;
    res.json({ id: user.id, name: user.name, role: user.role });
  });
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => { res.clearCookie('ll.sid'); res.status(204).end(); });
});

router.get('/me', (req, res) => {
  if (!req.session.userId) return res.json({ user: null });
  const u = db.prepare('SELECT id, name, role FROM users WHERE id = ? AND status = ?').get(req.session.userId, 'active');
  res.json({ user: u || null });
});

module.exports = router;
