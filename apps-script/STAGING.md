# Receiver 0.3.11 — staging gate

Run from the repository root: `node --test tests/receiver.test.cjs`.

The 26-test suite uses in-memory Apps Script, Sheets and browser doubles, synthetic identities, and all seven existing activity JSONs. It also exercises the production quiz client with intercepted fetch calls, including lost acknowledgements, unavailable protocol and reopening a pending homework result. Fresh sheets expand to fit the 32-column submission schema without overwriting existing data. It does not contact Google or write any student data.

The receiver validates internal result consistency, bounds request size, and records a SHA-256 digest in a new Submission Receipts tab before appending report rows. Identical retries can resume interrupted writes. A different packet using a reserved session is rejected. Older rows written before this change have no trusted digest; do not infer that legacy submissions have been authenticated.

This is not authentication or server-authoritative grading: a client can construct a self-consistent false packet. Do not use these results for high-stakes marking. Before production, establish teacher/class authorisation, data retention and access controls; verify the actual Apps Script deployment, redirects/CORS and acknowledgement, duplicate retry and interrupted-write behaviour using a separate synthetic-only spreadsheet. Load test gradually with concurrent synthetic submissions and verify counts in all four tabs. Test browser recovery and school-managed Windows devices. The live production client and endpoint remain unchanged.

## Isolated deployment checklist

1. Create a new blank private spreadsheet named SB3K STAGING — synthetic only. Do not reuse or modify the production sheet.
2. Open Extensions > Apps Script, replace the default code with this branch's `Code.gs`, set script properties `SB3K_SPREADSHEET_ID` to the new staging sheet's ID and `SB3K_ENVIRONMENT` to `staging`. Deploy a separate web app with the minimum access necessary. Google requires spreadsheet access for `openById`; a web app does not have an active spreadsheet. The code will only open the configured target. Do not change the production deployment.
3. Open the staging `/exec` URL and confirm `version: 0.3.11` and `submissionProtocol: 1`, `environment: staging` and `configured: true`.
4. Locally serve this branch and replace `RESULTS_ENDPOINT` in the local test copy of `script.js` with the staging URL. Do not commit this endpoint or use a public production build for the test.
5. Complete an activity using class `TEST` and a name beginning `Synthetic` (or the reserved homework-only ID `00000` without a name) and then check all four tabs: Submissions, Curriculum Results, Question Responses, and Submission Receipts. Compare totals to the displayed result. Test same-session retries, lost acknowledgement and browser recovery; no duplicate rows should appear.
6. Only after the isolated deployment and school-managed browser tests pass, decide whether to promote. Actual student data must remain excluded until authorisation, access controls and retention are established.

Live staging editor test: identical synthetic submissions successfully created one summary, one response and one receipt; the 32-column header expanded correctly. Google Sheets coerced the test ID `00000` to 0. Receiver 0.3.11 sets new identity and answer ranges to plain text before writing. Repeat the test with a new session and confirm the ID and numeric-looking answers remain text before promotion.

## Live browser staging evidence — 21/12/2026

- Receiver 0.3.11 deployed separately to the private synthetic-only staging spreadsheet; health check confirmed protocol 1 and staging configuration.
- Direct editor test: identical retry acknowledged; conflicting same-session packet rejected. Fresh text-formatted cells preserved synthetic ID `00000` and answer `00001` exactly.
- Temporary isolated GitHub Pages test used v0.4.9 branch client, bundled demo activity/CSS, isolated storage keys, fixed synthetic identity and staging-only health guard. Receiver URL supplied at runtime via fragment, not committed. Ten-question 7.1 quiz completed (3/10, 30%, five curriculum categories). With receiver private, the client displayed “Results not yet confirmed”, retained the packet and enabled retry. After temporarily enabling anonymous access, retry of that same session returned “Results sent”. Reload retained the confirmed result.
- Sheet readback after reload: exactly one summary (3/10, 30%, 10 attempted), five curriculum rows, ten response rows, and one matching digest receipt. No duplicates observed. Both production quiz and production receiver unchanged.
- Restored and verified owner-only staging access. Temporary test page removed from main (cleanup commit `6d3376cc8d721f7c619f6aeeb93494f559154b6d`; Pages propagation asynchronous).
- Still outstanding: school-managed Windows browser tests, concurrent-load/interrupted-write testing against Google Sheets, authorisation and approved data retention/access arrangements before use with real students. This test used synthetic data only and is not a production release approval.
