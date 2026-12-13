-- LifeLine database schema (SQLite)
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,
  role          TEXT    NOT NULL CHECK (role IN ('donor','requester','admin')),
  phone         TEXT,
  blood_group   TEXT    CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  city          TEXT,
  area          TEXT,
  available     INTEGER NOT NULL DEFAULT 1,      -- donor's own on/off switch
  last_donation TEXT,                            -- ISO date, drives the eligibility timer (FR-10)
  status        TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS requests (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blood_group  TEXT    NOT NULL,
  units        INTEGER NOT NULL CHECK (units BETWEEN 1 AND 6),
  hospital     TEXT    NOT NULL,
  city         TEXT    NOT NULL,
  urgency      TEXT    NOT NULL CHECK (urgency IN ('critical','urgent','planned')),
  reason       TEXT,
  status       TEXT    NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending','open','accepted','fulfilled','expired','rejected')),
  expires_at   TEXT    NOT NULL,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS responses (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  donor_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action     TEXT    NOT NULL CHECK (action IN ('accepted','declined')),
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (request_id, donor_id)
);

CREATE TABLE IF NOT EXISTS donations (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  donor_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  request_id INTEGER REFERENCES requests(id) ON DELETE SET NULL,
  hospital   TEXT    NOT NULL,
  units      INTEGER NOT NULL DEFAULT 1,
  donated_on TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  request_id  INTEGER REFERENCES requests(id) ON DELETE CASCADE,
  reason      TEXT    NOT NULL,
  status      TEXT    NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_search    ON users(role, blood_group, city);
CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status, city, blood_group);
