// Server-side validation helpers. Every route checks input here before touching the database.
const GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const CITIES = ['Islamabad', 'Rawalpindi', 'Lahore', 'Karachi', 'Peshawar'];
const URGENCY = ['critical', 'urgent', 'planned'];

const str = v => (typeof v === 'string' ? v.trim() : '');
const isEmail = v => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(v);
const isPhone = v => /^\+?[0-9 -]{10,15}$/.test(v);
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(new Date(v)) && new Date(v) <= new Date();

// Collects errors as { field: message } so the front end can show them next to each field.
function check(rules) {
  const errors = {};
  for (const [field, ok, msg] of rules) if (!ok && !errors[field]) errors[field] = msg;
  return Object.keys(errors).length ? errors : null;
}

module.exports = { GROUPS, CITIES, URGENCY, str, isEmail, isPhone, isDate, check };
