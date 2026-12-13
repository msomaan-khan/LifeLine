# LifeLine – Guide for Stage 3 (Implementation) and Stage 4 (Final Presentation)

Everything below is ready to copy into the report and slides. Change wording to your own; you must be able to explain every line of code in the Q&A.

---
## 1. Git workflow (rubric D – contributions from both members)

**Current team:** Faiq Ayoubi (534538) and Mohammad Soman Khan (501534). Habibullah left the group; written instructor approval of this change is required by the manual.

This is an **existing implementation being imported**, not an original stepwise Git history. Do not fabricate or backdate earlier commits. The initial import establishes an honest baseline, and the remaining work should be split and committed by the member who genuinely does it.

| Member | Proposed remaining frontend work | Proposed remaining backend work | Evidence to capture |
|---|---|---|---|
| Somaan | Mobile responsiveness and donor search usability | Donor eligibility, matching validation, edge-case tests | Own commits, test logs and PR reviews |
| Faiq | Accessibility, forms, dashboard flows | Authentication and privacy hardening, API edge-case tests | Own commits, test logs and PR reviews |

Suggested workflow: work on separate branches, push small meaningful changes, create a pull request, review one another's changes, then merge. Contributions must be updated to match actual history; planned tasks are not completed work.

---
## 2. Report content (rubric A, C, E)

### Changes since the design stage
- Added an **About** page and a separate **Register** page (prototype had one combined login screen).
- Awareness content kept on the FAQ page (`/faq#awareness`), as in the prototype.
- Donor cards show a “Post a request” call to action instead of a per-donor “Request contact” button – contact is only shared via an accepted request (stronger FR-05).
- Requester dashboard added (“My requests”) – needed to see accepted donors and mark requests fulfilled.
- Admin pages (outside the design round) built using the same components.

### SRS mapping
| SRS | Status | Where / justification |
|---|---|---|
| FR-01 Register donor/requester | ✅ | /register, POST /api/auth/register |
| FR-02 Email verification | ⏭ Future | Needs an email service (SMTP/SendGrid) |
| FR-03 Login/logout, roles | ✅ | sessions + requireRole middleware |
| FR-04 Donor profile | ✅ | Dashboard → Edit profile |
| FR-05 Hide phone until accept | ✅ | search API never returns phone; shown in /api/requests/mine only for accepted donors |
| FR-06 Search by group & city | ✅ | /search, parameterised SQL query |
| FR-07 Post request | ✅ | /post-request |
| FR-08 Show requests to matching donors | ✅ | /api/me/incoming (compatibility + city) |
| FR-09 Accept/decline | ✅ | dashboard + Active Requests |
| FR-10 Eligibility timer | ✅ | last_donation + eligibility_days setting |
| FR-11 Status tracking | ✅ | pending → open → accepted → fulfilled / expired / rejected |
| FR-12 Auto-expiry + renew | ✅ | expireOldRequests() + renew button |
| FR-13 Email alerts | ⏭ Future | Needs email service; dashboard list replaces it for now |
| FR-14 Report | ✅ | Report button on Active Requests |
| FR-15 Admin approval | ✅ | Admin → Requests |
| FR-16 Manage users / reports | ✅ | Admin → Users, Reports |
| FR-17 Donation history | ✅ | Donor dashboard |
| FR-18 FAQs, chart, awareness | ✅ | /faq |

**Dynamic features for rubric C (need 2, we have 5+):** registration/login, request form stored in DB, CRUD on requests and profile, search driven by DB queries, admin page.

### Database schema
users(id, name, email UNIQUE, password_hash, role, phone, blood_group, city, area, available, last_donation, status) ·
requests(id, requester_id→users, blood_group, units, hospital, city, urgency, reason, status, expires_at) ·
responses(id, request_id→requests, donor_id→users, action, UNIQUE(request_id, donor_id)) ·
donations(id, donor_id→users, request_id→requests, hospital, units, donated_on) ·
reports(id, reporter_id→users, request_id→requests, reason, status) · settings(key, value).
Draw it as an ER diagram (dbdiagram.io or Figma) for the report.

---
## 3. Architecture diagram (presentation B)

```mermaid
flowchart LR
  B[Browser<br>HTML/CSS/JS] -- "HTTPS + JSON (fetch)" --> S[Node.js / Express<br>helmet, session, routes, validation]
  S -- "SQL (prepared statements)" --> D[(SQLite<br>lifeline.db)]
  B -. "CSS fonts" .-> G[Google Fonts]
  S -- hosted on --> R[Render]
```

### Request lifecycle – “donor accepts a request”
1. Donor clicks **Accept** → `dashboard.js` sends `POST /api/requests/7/respond` with body `{"action":"accepted"}` and the session cookie.
2. Express parses JSON → `requireRole('donor')` loads the user from the session → checks role.
3. Route validates the action, runs `expireOldRequests()`, loads the request, checks it is open.
4. `INSERT INTO responses …` (UNIQUE stops double answers) and `UPDATE requests SET status='accepted'`.
5. Server replies `200 OK {"ok":true,"message":"Accepted…"}` → browser shows a toast and redraws; the requester’s dashboard now shows the donor’s phone.

### Illustrative request/response examples (verify in DevTools during the live demo)
| Request | Response |
|---|---|
| `GET /api/donors?blood_group=O-&city=Islamabad` | `200 OK` `{"count":1,"donors":[{"name":"Bilal R.","blood_group":"O-","area":"F-8","available":true…}]}` – no phone |
| `POST /api/auth/login` `{"email":"ali@lifeline.test","password":"…"}` | `200 OK` + `Set-Cookie: ll.sid=…; HttpOnly; SameSite=Lax` |
| `POST /api/requests` (logged in as requester) | `201 Created` `{"id":6,"reference":"LL-1006","status":"pending"}` |
| `POST /api/requests` with `{"blood_group":"X","units":9}` | `400 Bad Request` with an `errors` object per field |
| `GET /api/admin/users` as a requester | `403 Forbidden` |
| `GET /api/me/profile` with no cookie | `401 Unauthorized` |
| `POST /api/requests/1/respond` twice | `409 Conflict` “already responded” |
| `DELETE /api/me/profile` | `204 No Content` |

Show these live in Chrome DevTools → Network tab.

---
## 4. Security measures (presentation C – need 3, we have 7)
| Measure | Threat it stops | Where |
|---|---|---|
| bcrypt password hashing (cost 10) | Stolen DB revealing passwords | routes/auth.js |
| Prepared statements (`?` placeholders) | SQL injection | every db.prepare() |
| Output escaping `esc()` + Content-Security-Policy | XSS (stored scripts in hospital name etc.) | common.js, helmet in server.js |
| Server-side validation (whitelists, lengths) | Bad/malicious input, crashes | validate.js + every route |
| httpOnly, SameSite, Secure cookies; session regenerate on login; 30 min idle expiry | Session theft, fixation, CSRF | server.js, auth.js |
| Role middleware | Users calling admin APIs directly | auth.js |
| Login rate limit (5 tries / 15 min) | Password brute force | routes/auth.js |
| Secrets in `.env`, ignored by Git; HTTPS on Render | Leaked keys, sniffing | .gitignore, deployment |

Demo idea: type `<script>alert(1)</script>` as a hospital name – it shows as text.

---
## 5. Lighthouse (presentation D – scores not yet measured)
Chrome DevTools → Lighthouse → Mobile → run on Home, Search and Dashboard. Record scores **before**, then apply and re-run:
1. Add `width`/`height` to images and preconnect to fonts (already done – mention as improvement).
2. Set long cache headers: in server.js `express.static(..., { maxAge: '7d' })`.
3. Add `compression` middleware (`npm i compression`) for gzip.
4. Fix any contrast or missing-label issues Lighthouse lists.
Put a before/after table in the slides.

---
## 6. Test table (presentation E)
`npm test` runs automated API tests (run locally for the current total). Add the manual UI checks too:

| ID | Requirement | Steps | Expected | Actual | Result |
|---|---|---|---|---|---|
| T1 | FR-01 | Register with bad email/short password | Field errors shown, no account | As expected | Pass |
| T2 | FR-01/03 | Register valid donor | Logged in, dashboard opens | As expected | Pass |
| T3 | FR-03 | Login wrong password | “Email or password is incorrect” (401) | As expected | Pass |
| T4 | FR-05/06 | Search O-, Islamabad | Bilal R. shown, no phone in response | As expected | Pass |
| T5 | FR-07/15 | Requester posts request | Status Pending, not on Active Requests until admin approves | As expected | Pass |
| T6 | FR-07 | Submit empty request form | Errors next to each field | As expected | Pass |
| T7 | FR-08 | Fatima (O+) views dashboard after O+ request approved | Request listed | As expected | Pass |
| T8 | FR-09/05 | Fatima accepts | Requester sees her phone | As expected | Pass |
| T9 | FR-10/17 | Requester marks fulfilled | Fatima: “Eligible again in 90 days”, history row, requests hidden | As expected | Pass |
| T10 | FR-12 | Set request_hours to 6, wait / edit expires_at | Request shows Expired, Renew works | As expected | Pass |
| T11 | FR-14 | Report a request | Appears in Admin → Reports | As expected | Pass |
| T12 | FR-16 | Admin suspends Zain, Zain logs in | “Account suspended” | As expected | Pass |
| T13 | Security | Hospital name `<script>alert(1)</script>` | Rendered as text | As expected | Pass |
| T14 | NFR responsive | Check 390 / 768 / 1280 px | No horizontal scroll, menu collapses | As expected | Pass |

**Existing and recent fixes to demonstrate:** test run never finished because the expiry timer kept Node alive → fixed with `.unref()`; double-accept by the same donor → fixed with UNIQUE(request_id, donor_id) and a 409 response.

---
## 7. Presentation outline (10–12 min, everyone speaks)
1. Somaan – problem, recap, deployment (1.5 min)
2. Faiq – architecture diagram, request lifecycle, HTTP examples in DevTools (3 min)
3. Somaan – security measures + XSS demo, Lighthouse before/after (3 min)
4. Both – live demo: search → post request → admin approves → donor accepts → phone shared → fulfilled (3 min)
5. Faiq/Somaan – test table and bugs fixed (1 min)
