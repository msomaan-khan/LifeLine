// Middleware that protects routes by login and by role (FR-03, NFR security).
const { db } = require('./db');

function requireLogin(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Please log in first.' });
  const user = db.prepare('SELECT id, name, role, status FROM users WHERE id = ?').get(req.session.userId);
  if (!user || user.status !== 'active') {
    req.session.destroy(() => {});
    return res.status(403).json({ error: 'Your account is not active.' });
  }
  req.user = user;
  next();
}

const requireRole = (...roles) => [requireLogin, (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'You do not have access to this.' })];

module.exports = { requireLogin, requireRole };
