// Fills the database with demo data. Run: npm run seed  (wipes existing data first)
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { db } = require('../src/db');

db.exec('DELETE FROM reports; DELETE FROM donations; DELETE FROM responses; DELETE FROM requests; DELETE FROM users;');
db.exec("DELETE FROM sqlite_sequence WHERE name IN ('users','requests','responses','donations','reports')");

const pw = bcrypt.hashSync('Password123', 10);
const daysAgo = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const addUser = db.prepare(`INSERT INTO users (name, email, password_hash, role, phone, blood_group, city, area, available, last_donation)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

addUser.run('Site Admin', 'admin@lifeline.test', pw, 'admin', '0300 0000000', null, null, null, 1, null);
addUser.run('Ali Raza', 'ali@lifeline.test', pw, 'requester', '0301 1111111', null, null, null, 1, null);
addUser.run('Maria Khan', 'maria@lifeline.test', pw, 'requester', '0302 2222222', null, null, null, 1, null);
const donors = [
  ['Ayesha Khan', 'ayesha', 'B+', 'Rawalpindi', 'Saddar', 1, null],
  ['Bilal Rehman', 'bilal', 'O-', 'Islamabad', 'F-8', 1, daysAgo(120)],
  ['Hira Shah', 'hira', 'A+', 'Lahore', 'Gulberg', 1, null],
  ['Usman Tariq', 'usman', 'B+', 'Islamabad', 'G-10', 1, daysAgo(66)],
  ['Sana Malik', 'sana', 'AB+', 'Rawalpindi', 'Bahria Town', 1, null],
  ['Zain Ahmed', 'zain', 'O+', 'Lahore', 'DHA', 1, null],
  ['Fatima Noor', 'fatima', 'O+', 'Islamabad', 'G-11', 1, null],
  ['Hamza Iqbal', 'hamza', 'A-', 'Islamabad', 'I-8', 0, null],
  ['Noor Fatima', 'noor', 'O-', 'Karachi', 'Clifton', 1, null],
  ['Imran Ali', 'imran', 'B-', 'Peshawar', 'Hayatabad', 1, null],
];
donors.forEach(([n, e, g, c, a, av, last], i) =>
  addUser.run(n, e + '@lifeline.test', pw, 'donor', `0310 ${String(1000000 + i)}`, g, c, a, av, last));

const addReq = db.prepare(`INSERT INTO requests (requester_id, blood_group, units, hospital, city, urgency, reason, status, expires_at)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?))`);
addReq.run(2, 'O-', 2, 'Capital General Hospital', 'Islamabad', 'critical', 'Road accident, surgery tonight', 'open', '+5 hours');
addReq.run(2, 'B+', 1, 'Rawal Teaching Hospital', 'Rawalpindi', 'urgent', 'Dengue patient, low platelets', 'open', '+22 hours');
addReq.run(3, 'A+', 3, 'Garden City Hospital', 'Lahore', 'planned', 'Planned heart surgery', 'open', '+3 days');
addReq.run(3, 'O+', 1, 'PIMS Hospital', 'Islamabad', 'urgent', 'Thalassemia transfusion', 'pending', '+48 hours');
addReq.run(2, 'AB-', 1, 'Shifa International', 'Islamabad', 'planned', 'Scheduled operation', 'pending', '+48 hours');

const addDon = db.prepare('INSERT INTO donations (donor_id, hospital, units, donated_on) VALUES (?, ?, 1, ?)');
addDon.run(5, 'Capital General Hospital', daysAgo(120));
addDon.run(7, 'PIMS Hospital', daysAgo(66));
addDon.run(7, 'Shifa International', daysAgo(200));

db.prepare('INSERT INTO reports (reporter_id, request_id, reason) VALUES (?, ?, ?)').run(4, 5, 'Phone number on this request does not answer.');

console.log('Seeded. Log in with any *@lifeline.test account, password Password123');
