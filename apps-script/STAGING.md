# Receiver 0.3.11 — staging gate

Run from the repository root: `node --test tests/receiver.test.cjs`.

The 26-test suite uses in-memory Apps Script, Sheets and browser doubles, synthetic identities, and all seven existing activity JSONs. It also exercises the production quiz client with intercepted fetch calls, including lost acknowledgements, unavailable protocol and reopening a pending homework result. Fresh sheets expand to fit the 32-column submission schema without overwriting existing data. It does not contact Google or write any student data.

The receiver validates internal result consistency, bounds request size, and records a SHA-256 digest in a new Submission Receipts tab before appending report rows. Identical retries can resume interrupted writes. A different packet using a reserved session is rejected. Older rows written before this change have no trusted digest; do not infer that legacy submissions have been authenticated.

This is not authentication or server-authoritative grading: a client can construct a self-consistent false packet. Do not use these results for high-stakes marking. Before production, establish teacher/class authorisation, data retention and access controls; verify the actual Apps Script deployment, redirects/CORS and acknowledgement, duplicate retry and interrupted-write behaviour using a separate synthetic-only spreadsheet. Load test gradually with concurrent synthetic submissions and verify counts in all four tabs. Test browser recovery and school-managed Windows devices. The current live endpoint and main branch remain unchanged.

## Isolated deployment checklist

1. Create a new blank private spreadsheet named SB3K STAGING — synthetic only. Do not reuse or modify the production sheet.
2. Open Extensions > Apps Script, replace the default code with this branch's `Code.gs`, set script properties `SB3K_SPREADSHEET_ID` to the new staging sheet's ID and `SB3K_ENVIRONMENT` to `staging`. Deploy a separate web app with the minimum access necessary. Google requires spreadsheet access for `openById`; a web app does not have an active spreadsheet. The code will only open the configured target. Do not change the production deployment.
3. Open the staging `/exec` URL and confirm `version: 0.3.11` and `submissionProtocol: 1`, `environment: staging` and `configured: true`.
4. Locally serve this branch and replace `RESULTS_ENDPOINT` in the local test copy of `script.js` with the staging URL. Do not commit this endpoint or use a public production build for the test.
5. Complete an activity using class `TEST` and a name beginning `Synthetic` (or the reserved homework-only ID `00000` without a name) and then check all four tabs: Submissions, Curriculum Results, Question Responses, and Submission Receipts. Compare totals to the displayed result. Test same-session retries, lost acknowledgement and browser recovery; no duplicate rows should appear.
6. Only after the isolated deployment and school-managed browser tests pass, decide whether to promote. Actual student data must remain excluded until authorisation, access controls and retention are established.

Live staging editor test: identical synthetic submissions successfully created one summary, one response and one receipt; the 32-column header expanded correctly. Google Sheets coerced the test ID `00000` to 0. Receiver 0.3.11 sets new identity and answer ranges to plain text before writing. Repeat the test with a new session and confirm the ID and numeric-looking answers remain text before promotion.
