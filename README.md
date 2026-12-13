# LifeLine – Blood Donor Network

LifeLine connects people who urgently need blood with verified, eligible donors in the same city.
CS344 Web Engineering group project – Faiq Ayoubi (534538) and Mohammad Soman Khan (501534). Team membership updated following Habibullah Khaliqyar’s departure; instructor approval is required under the project guidelines.

## Features
- Register / log in as **donor** or **requester**; role-based access (donor, requester, admin)
- **Search donors** by blood group and city – only first name, area and city are shown
- **Post a blood request** with urgency; it stays *pending* until an admin approves it
- Donors see matching requests (compatible blood group, same city) and **accept or decline**
- Phone numbers are shared **only after a donor accepts**
- **Eligibility timer**: after a donation the donor is hidden for the configured period (default 90 days)
- Requests **expire automatically** (default 48 h) and can be renewed
- Requesters mark a request **fulfilled** → donation history + eligibility timer update
- **Report** a fake request; **admin panel** to approve/reject requests, suspend/remove users, resolve reports and change settings
- FAQs, blood-group compatibility chart and awareness articles

## Tech stack
| Layer | Technology |
|---|---|
| Front end | HTML5, CSS3 (one external stylesheet), vanilla JavaScript (`fetch` API) |
| Back end | Node.js 22.13+, Express 4 |
| Database | SQLite via Node’s built-in `node:sqlite` module (no compiling needed) |
| Auth & security | `express-session` (httpOnly cookie), `bcryptjs` password hashing, `helmet` security headers + CSP |
| Testing | Node’s built-in test runner (`node --test`) |
| Fonts | Google Fonts – Poppins, Inter |

Libraries used: express, express-session, bcryptjs, helmet, dotenv. Requires Node.js 22.13 or newer.

## Run it locally
```bash
git clone https://github.com/msomaan-khan/LifeLine.git && cd LifeLine
npm install
cp .env.example .env        # then set SESSION_SECRET
npm run seed                # creates db/lifeline.db with demo data
npm start                   # http://localhost:3000
```
`npm run dev` restarts on file changes. `npm test` runs the API tests on a temporary database.

### Demo accounts (password `Password123`)
| Role | Email |
|---|---|
| Admin | admin@lifeline.test |
| Requester | ali@lifeline.test, maria@lifeline.test |
| Donor | fatima@lifeline.test (O+, Islamabad), bilal@lifeline.test (O-, Islamabad), ayesha@lifeline.test (B+, Rawalpindi), usman@lifeline.test (in waiting period) |

**Quick demo flow:** log in as admin → approve the pending *PIMS Hospital (O+)* request → log in as fatima → accept it → log in as ali/maria → see Fatima’s phone → mark fulfilled → Fatima’s eligibility timer starts.

## Project structure
```
server.js              Express app: security middleware, sessions, routes, error handler
src/db.js              DB connection, schema loading, settings, expiry + eligibility helpers
src/auth.js            requireLogin / requireRole middleware
src/validate.js        server-side validation helpers
src/routes/            auth, public (search, requests), requests, account (/api/me), admin
db/schema.sql          table definitions
db/seed.js             demo data
public/                HTML pages, css/style.css, js/ (one script per page + common.js)
tests/api.test.js      automated API tests
```

## API overview
| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | /api/auth/register, /login, /logout | all | account |
| GET | /api/auth/me | all | current user |
| GET | /api/donors?blood_group=&city= | public | donor search |
| GET | /api/requests | public | open requests |
| POST | /api/requests | requester | post request (→ pending) |
| GET | /api/requests/mine | requester | own requests + accepted donors |
| POST | /api/requests/:id/respond | donor | accept / decline |
| POST | /api/requests/:id/fulfil, /renew | requester | close or extend |
| POST | /api/requests/:id/report | logged in | report |
| GET/PUT/DELETE | /api/me/profile | logged in | profile, delete account |
| PATCH | /api/me/availability | donor | availability switch |
| GET | /api/me/incoming, /api/me/history | donor | matching requests, donations |
| GET/POST/DELETE | /api/admin/... | admin | stats, requests, users, reports, settings |

## Deploy on Render
1. Push to GitHub. On render.com create a **Web Service** from the repo.
2. Build command `npm ci`, start command `npm start`. **Do not run `npm run seed` during deploy**, since the seed command wipes existing records. Seed a disposable local demo database only.
3. Environment: `NODE_VERSION=22.13.0`, `NODE_ENV=production`, `SESSION_SECRET=<long random string>` (generated securely).
4. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (private, at least 12 characters and at most 72 UTF-8 bytes) in Render environment variables. A fresh production database creates its administrator on startup. Never commit these values.
5. Free instances may reset the disk on restart or redeploy. Do not seed public instances; use synthetic demo accounts only. For permanent data add a Render disk and set `DB_FILE=/var/data/lifeline.db`.

## Out of scope (future work)
Email verification (FR-02) and email alerts (FR-13) need an email service; maps, SMS, payments and a mobile app were excluded in the SRS.

## Collaboration and honest authorship
Both members should commit actual changes from their own GitHub identities on separate branches, exchange pull request reviews, and record completed work in the implementation report. A draft allocation is: Somaan – donor matching, eligibility and tests; Faiq – authentication security, UI accessibility and validation. These are **planned** contributions, not claims that work has already been completed.

## Scope and evidence still to complete
FR-02 email verification and FR-13 email alerts require a configured mail service and are not implemented. Public hosting, Lighthouse scores, cross-device screenshots and true before/after performance measurements must be collected from a deployed build; no benchmark claims are made here. This is a classroom demonstration; blood compatibility and donation eligibility require professional medical screening.