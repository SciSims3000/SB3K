# Synthetic multi-workbook Apps Script provider — v0.1

**23/12/2026 — source and offline tests only.** Do not install in the existing SB3K receiver or private reporting project. No real records, sharing changes or deployment are authorised.

## Workbook layout

One restricted index workbook and six restricted annual workbooks. The school owner must create these separately in the approved environment before an authorised pilot.

| Workbook title (exact) | Tabs created by private provisioning |
| --- | --- |
| SB3K SYNTHETIC COHORT index | Config, Routes-2027 … Routes-2032 |
| SB3K SYNTHETIC COHORT 2027 … 2032 (six separate files) | Raw-SYNTH-YYYY-H1, Raw-SYNTH-YYYY-H2, Versions, Profiles |

The index keeps approved synthetic roster and partition plan, per-year route tables, a checksummed pointer map for all six years and the commit/invalidation journal. Raw events and immutable versioned annual/closing profiles live in the corresponding annual file. Each storage key is unique within its table. JSON records have literal text prefixes and reversible chunks; leading zeroes and Unicode are preserved. The current transport uses 34 columns, at most 32 chunks of 20,000 UTF-16 code units, and a 20,000-record limit per tab. These are prototype safety bounds, **not** measured Google Sheets quotas. Higher-frequency practice (e.g. five sessions/week) needs further route/raw sharding and an approved capacity strategy.

## Recovery contract

One Apps Script project and script lock must own every write (including recovery), and every dashboard read takes that same lock. Never directly edit or share the data tabs with students. No cross-project writer or manual edits are supported. The lock does not create a transaction across workbooks.

1. Reserve a central PENDING route with its normalized fictional envelope and digest. No success is acknowledged.
2. Write the immutable raw event in its reserved annual partition and read it back.
3. Write and verify DONE at the original route; clear its pending payload. A retry checks the original route regardless of supplied partition, and rejects changed facts.
4. Reconcile PENDING routes before sealing. Recovery can finish the raw write from the persisted envelope without the original caller. Existing raw/route conflicts block publication.
5. Each prepared job uses the source manifest, roster and prior closing pointer. Write immutable per-learner annual/closing records, then version metadata; validate the entire version before publication. A retry checks and fills missing records rather than overwriting. COMMITTED publishes the new pointer in a single central state-row write after revalidating the source. Reopening atomically invalidates all downstream pointers in that same index row, leaving old versions intact.
6. Private dashboard reads only the selected learner's summary keys (up to six annual and one closing record), version metadata and index/config. It does not scan raw response or route tables. Missing summaries fail closed. Checksums detect accidental corruption, not malicious administrators.

The provider assumes individual range writes are recoverable or detectably malformed; the offline tests model pre/post-write interruptions, not actual Sheets service guarantees. If initial provisioning is interrupted after config but before state, or if a row is damaged, stop for explicit admin recovery; never silently recreate a state index. Journal growth, scan sizes and record width are hard bounded; no silent truncation.

## Separate synthetic project configuration (not yet deployed)

Build generated source and dashboard with `node teacher/cohort/sheets/build.cjs` from repo root. Copy **Code.gs**, **CohortRuntime.gs**, **SheetsIO.gs**, **Dashboard.html**, and **appsscript.json** into a separate Apps Script project. Keep the web app owner-only, execute as accessing user, and restrict the project and all seven workbooks to the approved owner. This project requires spreadsheet write scope for private editor provisioning and seed/recovery, and email scope for the owner gate; do not broaden access.

Set script properties server-side:
- `SB3K_COHORT_ENVIRONMENT` = `synthetic`
- `SB3K_COHORT_OWNER` = approved owner email
- `SB3K_COHORT_BOOKS` = JSON object with keys `index`, `2027`, `2028`, `2029`, `2030`, `2031`, `2032`, each a **distinct** workbook ID with its exact title above.

With approval, run `provisionSyntheticCohort_` from the editor, then `seedYear7_` … `seedYear12_` in order (one year per execution); they use only the fixed 12 fictional learners. Run the same year again to verify idempotence. Admin routines have trailing underscores and are not callable via the HTML service bridge. The web entry exposes only catalogue and profile reads; it checks the configured active and effective owner on every call. Query code 90000–90011, do not enter real student codes. The existing receiver remains unmodified. Do not deploy before network and approval gates.

## Verified offline evidence

The Node provider and generated Apps Script runtime were exercised in a simulated seven-workbook environment using actual transport row operations. Tests check both sides of interruption at route reservation, raw insertion and completion, recovery without client retry, incomplete profiles and lost commit acknowledgement, stale source, missing raw/summary records, class/permission restrictions, all six year files, Unicode and literal strings, and blocked unauthorised access. The trusted mixed report adapter imports verified fictional source rows into the new provider in a Node test. The Apps Script demo still uses fixture seeding; live receiver-to-workbook transfer and its reconciliation scheduling are not connected.

**15 new provider tests + 17 existing cohort/dashboard tests passed (32/32 targeted).** Earlier 313-test full-suite result is the previous commit; full suite was not re-run in this checkout. Actual Google authorisation, write read-back semantics, Apps Script quotas/timeouts, school-managed device behaviour, controlled concurrency/load, retention and multi-teacher authorisation remain unverified. No real workbook, permission or production settings changed.

### v0.6.5 — simulated Sheets follow-up compatibility

The generated runtime now includes the same optional verified, parent-bound follow-up validator and reducer as the Node/SQLite reference. It uses the existing immutable receipt, JSON transport, route recovery and annual commit mechanisms without a workbook layout or schema-number change. An old record without follow-up retains exactly the same digest and annual checksum. Immediate follow-up is separately presented with annual counts, matched initial/follow-up correctness and versioned section evidence. It never increases ordinary practice or delayed-retrieval totals. No recorded evidence is a dash, not a zero mark; an unavailable year hides cumulative evidence.

For a **new** approved fictional test cohort only, after provisioning and **before** `seedYear7_`, optionally run the editor-only `seedFollowupExample_`. It creates one fixed fictional parent practice (0/2) with three separate correct follow-up answers. Run the six normal seed functions in order. Student 90000 through 2032 should show 242 ordinary questions across 13 attempts, plus 3 follow-up answers (3/3). Repeating the example is idempotent. Do not add it to an already committed legacy cohort; a frozen partition rejects a new receipt. None of these editor routines are callable through the public browser interface.

The simulated tests cover all seven workbook buffers, parent receipt recovery before/after route, raw and completion writes, profile recovery, lost commit acknowledgement, conflicting evidence, legacy checksums, class/year scope, reopened years and generated dashboard rendering. No new public writer or actual transfer job is provided. The school-year export still requires an atomic SQLite batch; cross-workbook school-to-Sheets transfer requires a separately designed recoverable batch manifest and reconciliation gate. Do not deploy or import real records. Actual DoE SSO, Apps Script execution, workbook limits, concurrent school-device operation and institutional approval remain unverified.

Run `node teacher/cohort/sheets/build.cjs` and `node --test tests/cohort-rollover.test.cjs tests/cohort-dashboard.test.cjs tests/cohort-sheets.test.cjs`. **44/44 targeted tests passed** in the local simulation; the full repository suite was not rerun.

### v0.6.6 — recoverable school-year transfer (offline)

The trusted Node adapter `exportSchoolYearToSheets(state,store,binding,year,limit=25)` preflights all school receipts, bank marks, mappings and completed interventions using the same logic as SQLite. Call it only from a trusted writer with the **complete, closed, frozen** source year for this cohort/subject. Before any receipt writes, the Sheets provider persists a checksum anchor in the central state and a sorted immutable manifest of expected receipt identities, partition IDs and digests. It does not retain unsent envelopes. Re-submit the identical frozen source after an interruption; ordering may differ but the receipt set and facts must not. The result includes status, total, completed, remaining and manifest digest. Continue until COMPLETE.

A pending anchor or manifest blocks reconciliation and version preparation, even if no raw rows exist. Each bounded invocation accepts up to 25 receipts (configurable 1–100); existing DONE rows are verified and never inserted twice. Pending reserved envelopes can also be recovered by the existing route recovery routine. Completion verifies every manifest route and raw event and rejects extras/missing/corrupt records. No additional receipt or changed digest is accepted into a manifest-controlled year. Start only on an empty unsealed year; existing legacy routes are not silently adopted. The synthetic limit is 1,000 receipts per annual manifest, **not** a production capacity target. Reopening a manifest-controlled committed year requires a separate approved correction workflow. An intentionally empty frozen year is supported.

The manifest and result index still use existing workbook tabs and individual verified writes, not a cross-workbook transaction. An anchor with no manifest can be resumed from the identical source if no routes/raw rows exist. Corrupt or missing manifest after receipts exist requires explicit admin recovery. No new public Apps Script write function or live receiver connection was introduced. The generated Apps Script provider is tested using the existing simulated Sheets transport; deploy/run using actual workbooks only after school policy, identity and capacity gates. Production source completeness, correction, distributed concurrency, real quota/time limits and high-volume annual partitioning remain open.

### v0.6.7 — capacity analysis, not a raised limit

See [whole-school capacity gate](../../../docs/COHORT-CAPACITY-2026-12-30.md). At 2,000 students, six subjects and two weekly ten-question sessions, the scenario generates 960,000 ordinary receipts per school year. A 334-learner subject/cohort alone produces 26,720 receipts; the current 1,000-manifest and 20,000-route capacities therefore fail. The current provider remains fictional-only with unchanged limits. Proposed segmented manifests, checkpointed reconciliation, term/group storage and queued ingestion are pending design implementation and live verification.
