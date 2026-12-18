// LifeLine – Express server entry point.
require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const { db, expireOldRequests } = require('./src/db');

const app = express();
const PROD = process.env.NODE_ENV === 'production';
if (!process.env.SESSION_SECRET && PROD) throw new Error('SESSION_SECRET must be set in production');
// Bootstrap a private administrator on an empty deployment, without demo passwords.
if (PROD && !db.prepare("SELECT 1 FROM users WHERE role = 'admin'").get()) {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!require('./src/validate').isEmail(email) || password.length < 12 || Buffer.byteLength(password, 'utf8') > 72)
    throw new Error('Set ADMIN_EMAIL and a private ADMIN_PASSWORD (12–72 bytes) for initial deployment.');
  const hash = require('bcryptjs').hashSync(password, 10);
  db.prepare("INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,'admin')").run('Site Admin',email,hash);
}
if (PROD) app.set('trust proxy', 1); // Render/Railway sit behind an HTTPS proxy

// Security headers incl. a Content-Security-Policy (blocks injected inline scripts – XSS defence).
app.use(helmet({
  contentSecurityPolicy: { directives: {
    'default-src': ["'self'"],
    'style-src': ["'self'", 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'https://fonts.gstatic.com'],
    'img-src': ["'self'", 'data:'],
  } },
}));
app.use(express.json({ limit: '20kb' }));
app.use(session({
  name: 'll.sid',
  secret: process.env.SESSION_SECRET || 'dev-only-secret-change-me',
  resave: false,
  saveUninitialized: false,
  rolling: true, // NFR: session expires after 30 minutes of inactivity
  cookie: { httpOnly: true, sameSite: 'lax', secure: PROD, maxAge: 30 * 60 * 1000 },
}));

app.use('/api/auth', require('./src/routes/auth'));
app.use('/api', require('./src/routes/public'));
app.use('/api/requests', require('./src/routes/requests'));
app.use('/api/me', require('./src/routes/account'));
app.use('/api/admin', require('./src/routes/admin'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', '404.html')));

// Last-resort error handler: log the details, never send stack traces to the browser.
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
  console.error(err.name, err.code || err.type || 'Unexpected server error');
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

setInterval(expireOldRequests, 5 * 60 * 1000).unref(); // FR-12 background expiry

const PORT = process.env.PORT || 3000;
if (require.main === module) app.listen(PORT, () => console.log(`LifeLine running on http://localhost:${PORT}`));
module.exports = app;
