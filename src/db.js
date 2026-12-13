// Opens the SQLite database, creates tables and shares helper functions.
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite'); // built into Node 22.13+, nothing to compile

const file = process.env.DB_FILE || path.join(__dirname, '..', 'db', 'lifeline.db');
const db = new DatabaseSync(file);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

// Runs fn inside one transaction: all changes are saved together or none are.
db.transaction = fn => () => {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
};
db.exec(fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));

// Default settings (FR-10 eligibility period, FR-12 request lifetime).
const setDefault = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
setDefault.run('eligibility_days', '90');
setDefault.run('request_hours', '48');

function getSetting(key) {
  return Number(db.prepare('SELECT value FROM settings WHERE key = ?').get(key).value);
}

// FR-12: any open or pending request past its expiry time becomes "expired".
function expireOldRequests() {
  db.prepare(`UPDATE requests SET status = 'expired'
              WHERE status IN ('pending','open','accepted') AND expires_at < datetime('now')`).run();
}

// Days left before a donor can donate again (0 = eligible). FR-10.
function daysUntilEligible(lastDonation) {
  if (!lastDonation) return 0;
  const next = new Date(lastDonation);
  next.setDate(next.getDate() + getSetting('eligibility_days'));
  return Math.max(0, Math.ceil((next - new Date()) / 86400000));
}

// Which donor groups can give to a patient group.
const COMPATIBLE = {
  'O-': ['O-'], 'O+': ['O+', 'O-'],
  'A-': ['A-', 'O-'], 'A+': ['A+', 'A-', 'O+', 'O-'],
  'B-': ['B-', 'O-'], 'B+': ['B+', 'B-', 'O+', 'O-'],
  'AB-': ['AB-', 'A-', 'B-', 'O-'],
  'AB+': ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
};

module.exports = { db, getSetting, expireOldRequests, daysUntilEligible, COMPATIBLE };
