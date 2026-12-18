# LifeLine API test cases

**25 passed · 0 failed · 0 skipped**

18 December 2026 · Windows · Node.js 24.21.0 · [Revision 1f22962](https://github.com/msomaan-khan/LifeLine/commit/1f22962e8d54938c65e62de1fc7a8d6edeced26f)

## Reproduce the run

From the repository root, run `npm ci` on a fresh checkout, then `npm test`. The [test suite](../tests/api.test.js) starts Express on an available port and uses a temporary seeded SQLite database. Run the full suite in order because TC-09 relies on the request created in TC-06.

Case numbers follow source order. FR labels come from the test names. A dash means the test name gives no requirement number. Results summarize the assertions verified in this run.

## Registration, search and request creation

| Case | FR | Test action | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- |
| TC-01 | FR-01 | Submit invalid donor registration fields. | Reject invalid input and identify field errors. | 400 with email, password and blood group errors. | Pass |
| TC-02 | FR-01/03 | Register a donor, read the session profile, then reuse the email. | Create a donor session and reject duplicate registration. | 201, profile role was donor, duplicate returned 409. | Pass |
| TC-03 | FR-03 | Log in with the wrong password. | Deny authentication. | 401. | Pass |
| TC-04 | FR-05/06 | Search for O- donors in Islamabad. | Return at least one match and omit phone numbers. | Every result matched both filters and omitted phone. | Pass |
| TC-05 | — | Send SQL-like text as the city filter. | Reject the invalid filter. | 400. | Pass |
| TC-06 | FR-07/15 | Post a B+ request and compare public listings before and after approval. | Publish only after admin approval. | 201, initially absent, then listed after approval returned 200. | Pass |
| TC-07 | FR-07 | Submit invalid blood group, units, hospital, city and urgency. | Report five validation errors. | 400 with five errors. | Pass |
| TC-08 | — | Try donor posting, requester admin access and anonymous profile access. | Enforce role and sign-in checks. | 403, 403 and 401 respectively. | Pass |

## Donor workflow, moderation and privacy

| Case | FR | Test action | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- |
| TC-09 | FR-08/09/05/10/17 | Find the request from TC-06, accept twice, then fulfil as owner. | Prevent repeat acceptance, show donor contact to owner and update donation records. | 200 then 409. Owner saw accepted status and phone. Fulfilment returned 200. History was nonempty, wait time positive and incoming requests hidden for eligibility. | Pass |
| TC-10 | FR-16 | Suspend a user as admin and try logging in as that user. | Block the suspended account. | 403. | Pass |
| TC-11 | FR-14 | Report a duplicate and read admin reports. | Store the report and show it to the admin. | 201 and a matching reason appeared. | Pass |
| TC-12 | FR-08/09 | Try accepting with a donor in the waiting period and an unavailable donor. | Reject both responses. | Both returned 403. | Pass |
| TC-13 | FR-08/09 | Try accepting with an incompatible group and declining from another city. | Reject both mismatches. | Both returned 403. | Pass |
| TC-14 | FR-12 | Backdate an accepted request and run expiry processing. | Change the stored status to expired. | Database status was expired. | Pass |
| TC-15 | — | Check an unrelated requester's list and public listings. | Keep other users’ requests out of the personal list and omit public contact fields. | Test Hospital was absent from the personal list. Public rows omitted phone and donors. | Pass |
| TC-16 | — | Register with a 73-byte password. | Reject the overlong password with a field error. | 400 with a password error. | Pass |

## Ownership, renewal and reporting

| Case | FR | Test action | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- |
| TC-17 | — | Try to fulfil, renew and list another user’s accepted request. | Hide the request and prevent changes. | Both writes returned 404 and the ID was absent from the personal list. | Pass |
| TC-18 | — | Try fulfilment while pending, then use an unrelated donor ID on an accepted request. | Reject the pending state and invalid donor. | 409 then 400. | Pass |
| TC-19 | — | Respond to a pending request, submit an invalid action, then respond as requester. | Reject each attempt for its respective reason. | 409, 400 and 403 respectively. | Pass |
| TC-20 | FR-12 | Expire an accepted request and renew it as the owner. | Return it to pending review. | Verified expired, renewal returned 200 and stored status became pending. | Pass |
| TC-21 | FR-14 | Report with a short reason, missing request, valid reason and anonymous session. | Validate reason, target and login. Allow a valid report. | 400, 404, 201 and 401 respectively. | Pass |
| TC-22 | — | Respond, post and list personal requests without signing in. | Require authentication on all three routes. | All three returned 401. | Pass |

## HTTP error handling

| Case | FR | Test action | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- | --- |
| TC-23 | — | Fetch an unknown API route and a missing web page. | Return JSON for the API and HTML for the page. | Both returned 404. JSON contained “Not found.” and HTML contained “Page not found”. | Pass |
| TC-24 | — | Submit incomplete JSON to login. | Return a generic error without echoing input. | 400 with only the “Invalid JSON.” error. | Pass |
| TC-25 | — | Send a JSON login body larger than 20 KiB. | Reject the oversized payload. | 413 with “Request body too large.” | Pass |

## Coverage limits

TC-12 uses an unavailable donor whose blood group also mismatches the request. That case cannot isolate availability as the sole reason for rejection. TC-14 verifies the stored expiry status only. Despite its title, it does not attempt a response after expiry. Browser layout and accessibility require separate checks.
