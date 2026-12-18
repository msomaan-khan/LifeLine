# Deploy LifeLine on Render

Use this guide for a classroom demo with synthetic accounts and requests. Keep real contact details and patient information out of the demo.

## Choose storage before deploying

- **Disposable demo** — Leave `DB_FILE` unset. SQLite uses `db/lifeline.db`. Local changes disappear on restart or redeploy. Plan to recreate demo records.
- **Persistent demo** — Attach a [persistent disk](https://render.com/docs/disks) to a paid web service at `/var/data`. Set `DB_FILE=/var/data/lifeline.db`. Only files under the mount survive a redeploy. Changing the path opens a different database and does not migrate existing records.

Never run `npm run seed` on a hosted database. The seed script clears records. The application creates its own tables on startup.

## Configure the service

1. Run `npm ci` and `npm test` in a clean local checkout of the revision you intend to deploy. Record the commit with `git rev-parse --short HEAD`.
2. Create a [Render Web Service](https://render.com/docs/web-services) from the LifeLine repository. Select the reviewed branch and use the directory containing `package.json` as the service root.
3. Choose Node, set the build command to `npm ci` and the start command to `npm start`. Leave `PORT` to Render. The server reads it automatically.
4. Configure the variables below in the service environment, then deploy. Keep secret values out of Git, screenshots and build logs.

| Variable | Value or rule |
| --- | --- |
| `NODE_VERSION` | Use a supported [Node version](https://render.com/docs/node-version) with built-in SQLite. The local test run used 24.21.0. |
| `NODE_ENV` | `production` enables secure cookies and administrator setup. |
| `SESSION_SECRET` | Generate a unique random secret with a password manager. Keep it stable across deployments. |
| `ADMIN_EMAIL` | Use a valid private administrator email for the first startup. |
| `ADMIN_PASSWORD` | Use a unique password with at least 12 characters and at most 72 UTF-8 bytes. |
| `DB_FILE` | Set only for a configured database location as described above. |

[Startup code](../server.js) creates an administrator only when no administrator exists. Changing the environment password later does not reset an existing account.

## Verify the hosted build

These checks are pending until someone runs them on the hosted URL.

- [ ] Match the deployed commit to the reviewed revision. Open the HTTPS homepage and login page.
- [ ] Register a synthetic requester and submit a request. Record its reference and verify it is absent from the public list.
- [ ] Sign in as administrator, approve that reference and confirm it appears publicly.
- [ ] With a matching demo donor, accept the request. Switch back to the requester, mark it fulfilled and verify the donor history.
- [ ] For a persistent demo, restart the service during a planned test window. Sign in again and verify the same reference is still present.
- [ ] Record the URL, revision, date, expected and observed results, and redacted screenshots in the report.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Build cannot find package.json | Check the branch and service root. Both package.json and package-lock.json must be present there. |
| Startup cannot load node:sqlite | Check the actual Node version in the build logs and update the runtime setting. |
| Startup reports a missing secret or administrator | Verify variable names and password limits. Check that the variables are set on the deployed service. |
| SQLite cannot open the file | Verify the mount exists and is writable. The [database module](../src/db.js) opens a file but does not create parent directories. |
| Records disappear after deployment | Verify the disk and DB_FILE point to the same mount. Stop before reseeding or changing paths again. Check backups if the old data matters. |
| Login succeeds but the next page asks for login | Use HTTPS and check browser cookie settings. The application stores sessions in memory, so a restart signs users out even when the database persists. |
| Invalid JSON returns 400 or a large request returns 413 | Fix the JSON syntax or reduce the encoded body to at most 20 KiB. |
