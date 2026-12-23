# Private staging teacher dashboard

Do not add these files to the existing student submission receiver. Create a separate standalone Apps Script project called **SB3K Private Staging Teacher Dashboard** while signed in to the staging workbook's authorised owner account.

1. Copy Code.gs, Dashboard.html (HTML file named Dashboard) and appsscript.json into that project. The generated HTML contains the analytics and interface; rebuild it with `python3 teacher/apps-script/build-dashboard.py` after changing the prototype.
2. In Project Settings, set script properties: `SB3K_TEACHER_EMAIL` to the verified staging owner email; `SB3K_REPORTING_SPREADSHEET_ID` to the synthetic staging workbook ID; `SB3K_REPORTING_ENVIRONMENT` to `staging`. Do not commit these values or use the production workbook.
3. Deploy as a web app, executing as the accessing user, with access limited to **Only myself**. Verify the manifest requests only spreadsheets.readonly and userinfo.email; enable the Advanced Google Sheets service (v4) via the supplied manifest; review and grant Google authorisation as the owner. If this combination is unavailable under organisational policy, stop. Never open access to anyone or deploy inside the public receiver.
4. Open the deployment as the owner and verify the report against the synthetic staging queue. Check refresh, filters, drill-down and CSV with synthetic data. Verify that access as another/unsigned account fails. Do not send real student data or grant other teachers access.
5. Reconcile excluded records separately; the dashboard never changes or repairs records.

This connector requires a matching active and effective owner identity, the explicitly configured staging environment and the exact synthetic workbook title. It admits only unique DONE queue entries with matching digest receipts and internally consistent synthetic summaries and details. Earlier summaries without queue entries are excluded. The queue payload columns are not read and digests are not returned to the client. A refresh is a read-only snapshot, not a real-time transactional report. No enrolment roster or multi-teacher authorisation has been implemented. Do not use for real student information or release until the school's governance and device checks have passed.

Run tests from the repository root: `node --test tests/*.test.cjs`.

## Code-only roster panel

The generated dashboard now includes a synthetic class TEST roster panel. Use exactly five-digit codes as text, excluding names and external IDs. Roster membership is in-memory only: use the dashboard Refresh data button to reconcile the same roster with the latest verified staging snapshot. Reloading the page clears it. No server scope or Code.gs change is required. Redeploy the new Dashboard.html only through the existing owner-only staging deployment; do not modify the student receiver or production.

## Timing and difficulty analytics

The updated Code.gs projects optional timer mode, difficulty, time limit, elapsed milliseconds and timeout flag when the corresponding report columns exist. Older schemas remain supported. The dashboard excludes unvalidated timing from time statistics, but retains existing validated score reports. Update both Code.gs and regenerated Dashboard.html together in the separate owner-only staging project after testing. No additional permissions, student data fields or receiver deployment changes are required.

## Individual revision plans

The regenerated Dashboard.html adds a read-only, code-and-class scoped revision plan derived entirely from the filtered, verified reports. No Code.gs change, storage, additional scopes or network requests are needed for this feature. Review prompts use descriptive thresholds and flag limited evidence; the teacher remains responsible for choosing activities. Do not share the dashboard or use real data before governance approval.

The dashboard now displays a copyable curriculum tag list for the student's revision priorities. The list contains only curriculum IDs; the teacher manually pastes it into the separate authoring tool. There is no linking, messaging, authentication sharing or storage between origins. The owner-only dashboard remains read-only, and the updated generated HTML can be deployed separately after verification.

Class intervention groups are calculated in the browser from the already projected, filtered reports. The class and student code remain within the private owner-only dashboard; group details are read-only and no group roster or marks are exported to the authoring tool. The existing manual tag-only handoff is reused. Updating the generated Dashboard.html does not require new scopes, server-side code, data fields or a receiver change.

Progress tracking is calculated from the same authorised report snapshot, using valid matched student/class and curriculum pairs. The generated HTML includes both class summaries and individual history; no additional server fields, scopes or network calls are needed. The results are descriptive and may reflect changes in timing, quiz questions or difficulty, not causal intervention outcomes.

## Mixed-bank reporting and participation (v0.2)

Deploy both updated Code.gs and generated Dashboard.html together only after the owner-only synthetic staging checks. The service also reads Mixed Submissions, Mixed Question Responses and Mixed Curriculum Results if present. The same queue/receipt gate applies to both families. Mixed rows require matching schema, snapshot ID, reserved code, source identities, valid as-of/release dates, category counts, selection metadata, response order keys and reconciled marks/weighted curriculum totals; contradictory duplicate/cross-family sessions are excluded. No queue payload or snapshot registry is read. This verifies report consistency with the receiver completion state, not an independent immutable proof against owner edits.

Use the retrieval scope filter to isolate continuous practice or other scopes. The retrieval panel and student drill-down show marks, correct answers and question counts for current week, earlier term, older learning and personal targets. Single-bank responses are explicitly counted as lacking release context. The Questions practised measure uses all matching completed history, even with Latest selected; other marks and category counts follow the Attempts filter. Mixed contexts retain separate latest attempts for publication, schedule revision, scope, difficulty, length and requested weights; first/latest mixed observations are labelled different contexts because the sampled questions may differ. Release dates are not a measure of time since personal recall. Delayed retrieval lag, verified identity continuity and annual rollover remain future work.

Validated with actual receiver-written mock sheets, including partial/tampered reports, preserved legacy records and filtered dashboard drill-down. No actual Sheets load, DoE authorisation or visual browser check is claimed. No new scopes, real student records or deployment changes are required.


## Observed delayed retrieval (v0.3)

The next source increment reads up to four queue columns (A:D), including the server receipt timestamp but never payload. The private service compares this to the report receipt and optional claimed session times and duration; only matched receipts, internally consistent ISO timestamps, sessions ≤4 hours and ≤5 minutes between claimed completion and receipt qualify. It projects an eligibility status and only the receipt/start times used for ordering, not raw claimed completion/duration. Ineligible clocks do not exclude ordinary score data.

The read-only dashboard displays weighted marks by observed Sydney calendar-day gap (same day, 1–7, 8–30, 31–90, 91+ days) across all matching completed history. The preceding encounter must match code/class, source bank/version and curriculum tag; all questions in one attempt use the prior completed encounter. Same/different difficulty and seen item/stem versus different stem are descriptive context, not equivalent tests. Unknown or delayed clocks and overlapping or tied attempts conservatively block the affected concept timeline. First encounters, legacy single-bank records and unknown intervals are not counted as delayed retrieval evidence. No actual individual retention curve, verified cross-year identity or prior practice outside SB3K is claimed. Update both Code.gs and generated Dashboard.html only after owner-only synthetic validation; no permissions, deployment or receiver changes have been made.
