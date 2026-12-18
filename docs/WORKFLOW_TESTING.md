# LifeLine | Blood request workflow
CS344 Web Engineering · 18 December 2026 · Revision aafc084

## Result
All 16 existing API tests passed on Node.js 24.21.0. A separate browser walkthrough passed for LL-1006 using the local Express application and a freshly seeded SQLite database. All names and records below are demo data.

| Role | Action | Observed result |
| --- | --- | --- |
| Requester | Ali submitted a critical B+ request for one unit at Demo City Hospital in Islamabad. | The submission screen displayed LL-1006 and the admin review notice. |
| Administrator | Located LL-1006 among three pending requests and selected Approve. | The site confirmed approval and publication. |
| Donor | Fatima opened Incoming requests and accepted the matching request. | The hospital appeared under accepted requests. The confirmation explained who could see the donor phone number. |
| Requester | Reopened LL-1006 and selected Fatima for fulfilment. | The status changed from Accepted to Fulfilled and the site confirmed the update. |
| Donor | Signed back in and checked history and new requests. | History showed one unit at Demo City Hospital on 18 December. The dashboard showed 90 days remaining and hid incoming requests. |

## Scope and reproduction
Run npm test from the repository root for the API checks. For the browser walkthrough use a fresh demo database, sign out between roles and follow the rows in order. The reference number can vary. This run covered one successful single-unit request. It did not verify multiple donors, partial fulfilment or production hosting. These are written observations, not screenshots.

The 16-test count refers to this earlier walkthrough. See [the later 25-case run](TEST_CASES.md) for expanded API coverage.

## Signed-out homepage navigation

On 18 December 2026 the local browser check covered 390 x 844, 768 x 1024 and 1024 x 768 viewports. At each size Enter on Menu showed Login and Register and moved focus to Home. Escape closed the menu and returned focus to Menu. At 1280 x 800 the desktop header showed each account link once. The page had no horizontal overflow at any of these four sizes. This check did not cover signed-in dashboards or physical devices.
