# SB3K — personal continual retrieval pilot v0.6.0

30/12/2026 | Fictional TEST-only preview, not production.

## Student workflow

1. Open the staging branch student page with `?preview=continuous`. Enter a fictional code such as 00001, class TEST. Choose 12/05/2027 and opt in to **Remember fictional practice in this tab**.
2. Select **Start the 7.1 resource pilot**. Miss two distinct questions in a particular concept; the results can recommend a resource and fresh follow-up. Complete the follow-up if desired.
3. Review the initial score, immediate follow-up score, and next review date. Immediate improvement is never counted as delayed retention.
4. Choose new revision. Enter the same fictional code, opt in again, choose 19/05/2027 and **Continuous retrieval**, 20 questions, any difficulty. The ordinary retrieval engine allocates some questions to due exact concept IDs while continuing released general revision.
5. After the mixed attempt, see the delayed review evidence and next date. Progress is isolated by fictional code. Choose subsequent weekly dates to test later reviews. Clear the tab's fictional history using either clear button.

The eight selectable Wednesdays are 12/05/2027–30/06/2027. No additional lesson content is released after 10/05/2027; weekly-only modes may therefore have no eligible questions later in the preview. Dates are simulated, not the school calendar or a measured forgetting curve.

## Provisional scheduling rule

- Two distinct missed, answered questions and accuracy below 75% within a reviewed concept establish a target due in seven days. One mistake, timeouts and unattempted material do not establish a target.
- Immediate follow-up is remembered separately only when it is completed and the user opted in. It does not change the original activity score or the review interval. Resource clicks are not evidence.
- Starting on the due date, two or more distinct question IDs are required for a delayed decision. A single answer leaves the review pending; the same question ID cannot supply two pieces of evidence in the cycle.
- All correct in a qualifying delayed review: double the interval (7 to 14 to 28 days, capped at 28). Any incorrect answer in that qualifying delayed review returns the interval to seven days. A substantial early gap also re-establishes the seven-day interval; early correct responses do not establish retention.
- The ordinary 50/25/15/10 retrieval blend is retained. The personal category uses exact versioned question keys rather than broad curriculum tags; actual allocations depend on release eligibility, available questions, selected difficulty and count. Repeated exposures are deprioritised; due-cycle question IDs already observed are excluded from personal slots. Questions may still arise through ordinary mixed practice. More than one due concept can require further sessions; a short quiz is not guaranteed to cover every target.
- This is a transparent experimental rule, not a validated mastery classifier or individual forgetting estimate. An observation of retention at one review is not a permanent guarantee of mastery.

## Boundaries and verification

Only the six reviewed 7.1 concept groups and 26 existing question IDs are eligible personal targets; other released material remains ordinary practice. Held or future units, stale bank versions and unrecognised responses are excluded. The fixture profile is scoped to the fictional TEST code, bank version and publication; it uses sessionStorage (not durable localStorage), is opt-in per activity, and can be removed in this tab. The history contains question IDs and boolean outcomes, not names, answer text or private resource links. A repeated session/follow-up is idempotent. Backward-dated writes are rejected. The 160-event cap requires clearing rather than silently overwriting evidence. Browser storage does not constitute security or authentication; do not use real student data.

No production receiver or reporting contract changed. No data is sent to Google Sheets or a teacher. Private resources and potential assessment items remain excluded. Real cross-device, identity-scoped retention history depends on the approved teacher/student data architecture and authentication tests.

Run:
```
node --test tests/resource-recommendations.test.js tests/personal-retrieval.test.js
```

31 focused cases passed (17 existing resource-pilot tests and 14 new tests), including exact targeting, eligibility, consent-free selection, separate immediate and delayed evidence, duplicated events, historical views, reset/extension and same-tab code isolation. Updated scripts passed syntax checks. The isolated headless Chrome process could not launch in the current environment; complete the interactive browser flow above and the full repository regression suite before broader deployment.
