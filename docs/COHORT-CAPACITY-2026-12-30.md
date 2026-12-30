# SB3K v0.6.7 — whole-school capacity gate (30/12/2026)

**Status: offline workload model and transport stress test; no live Google load test, no deployment.** The current synthetic v0.6.6 provider is intentionally bounded. Do not raise those bounds to make a pilot appear production-ready.

## Workload assumptions

Four ten-week terms, every enrolled student completing the assumed number of practice sessions in each subject, stable enrolment and workload for six calendar years. A receipt is one ordinary session; item facts are nested within it. Follow-up facts remain distinct and can enlarge envelopes. No real student records or attendance assumptions were used.

| Scenario | Students | Subjects per learner | Sessions per subject/week | Questions/session | Receipts/year | Answers/year | Answers over six years |
|---|---:|---:|---:|---:|---:|---:|---:|
| Science pilot (one cohort) | 240 | 1 | 1 | 10 | 9,600 | 96,000 | 576,000 |
| Whole-school planning | 2,000 | 6 | 2 | 10 | 960,000 | 9,600,000 | 57,600,000 |
| High-use stress | 3,000 | 8 | 3 | 20 | 2,880,000 | 57,600,000 | 345,600,000 |

The whole-school model has two groups of 334 and four of 333 students; the stress model has six groups of 500. Subjects are assumed common across each grade for workbook count purposes; actual elective, course and enrolment distribution must be used before provisioning. These are scenarios, not forecasts. Six-year whole-school totals represent a steady school population, not 2,000 individual students followed through all grades.

## What fails today

- Current transfer: 1,000 receipts per immutable annual manifest. Even the science pilot needs 9,600.
- Current Sheets transport: 20,000 data rows per tab, exactly 34 cells per allocated row, with JSON split into at most 32 chunks of 20,000 UTF-16 code units. A normal 334-learner subject/cohort creates 26,720 receipts annually. Its single route tab fails even though two existing half-year raw partitions (13,360 each) fit.
- An unsegmented 6,680-receipt term manifest with long stable digest-derived IDs exceeds even the actual JSON row encoder capacity; this is verified offline.
- The current bounded transfer reconciles all route and raw rows both before and after every invocation. Even 1,000 receipts at batch size 25 means **80,000 reconciliation row visits** (2.72 million cell values), before route lookups, writes, sealing, final summary generation or retries. This is a count derived from the implementation, not elapsed time or API quota consumption.
- A simultaneous end-of-lesson burst of 12 classes of 30 gives 360 submissions, at least 1,080 logical reserve/raw/DONE writes under the existing single-owner lock; the heavy scenario is 720 submissions and 2,160 writes. This cannot be treated as a safe synchronous browser-to-Sheets architecture.

Google's current [Drive file limits](https://support.google.com/drive/answer/37603) list 20 million cells for a spreadsheet (also a 100 MB limit for spreadsheet files created/converted to Sheets). [Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas) list six minutes per execution, 30 simultaneous executions per user, and 1,000 per script. The [Sheets REST API limits](https://developers.google.com/workspace/sheets/api/limits) specify 60 reads and 60 writes per minute per user per project, 300 each per project, recommended 2 MB request payload and 180-second request timeout. The current provider uses SpreadsheetApp rather than direct REST; do **not** equate logical range operations with REST quota calls. Quotas can change and the managed school account may have additional restrictions. Sources checked 30/12/2026.

## Proposed archive architecture (not implemented)

Keep the school experience unchanged: teachers use the authorised dashboard and never manually assemble year files. Maintain the five-digit code lookup privately with dated school enrolments and internal immutable learner IDs, never use codes or storage shard keys as authorisation.

- Use a durable, school-approved operational submission queue/store with a unique receipt key and explicit pending/completed state; never acknowledge durable success before the queue has persisted the packet. Apply bounded workers and back-pressure, retry with idempotence, preserve the original validated source. Evaluate an approved transactional database for whole-school operation; Google Sheets can remain the reporting/archive layer. No new vendor or service selected here.
- Proposed physical archive: one year workbook per cohort and subject, with paired term/group route and raw tabs. Target at most 10,000 receipts per shard (half the current table limit); deterministic reserved learner groups can subdivide heavier terms. Keep metadata, immutable receipt manifest segments (at most 1,000 entries) and annual/cumulative profiles in private indexed storage. Use a compact directory linking year files, not a single unbounded central receipt table.
- Manifest root: bind school, cohort, subject, year, frozen source revision and ordered segment identities/digests/counts before accepting writes. Validate segment boundaries and no overlap, duplicate or missing receipt across segments. Reconcile each segment, verify totals and raw evidence, then atomically publish the annual pointer only once all expected segments are COMPLETE. Incomplete/unknown segments prevent rollover and cumulative disclosure. Keep the original immutable source for recovery and an explicitly authorised correction workflow, including downstream pointer invalidation. Partition by receipt identity/approved enrolment, not student-facing codes or class changes. Use direct segment indexes and durable checkpoints instead of rescanning the entire year each worker call.
- Report from compact indexed profiles, not raw rows. Keep effort, delayed retrieval, intervention facts, class placement and evidence completeness distinct. Carry annual/cumulative profiles across the six year files; never delete raw evidence simply to save space without an approved retention decision. Backup/recovery and audit visibility remain administrator-only.

### Estimated grid capacity of proposed design

Assume 34 allocated cells per row, minimum 1,000 rows per tab, header included, four terms, paired route/raw tables, two metadata tables at 1,000 rows each and up to three retained versions of both annual and closing profiles per learner. This is grid allocation only; JSON size, extra versions, metadata growth, backup, free space, actual elective counts and traffic are separate constraints. Plan to a conservative 5 million allocated cells per workbook (internal planning guard, not a Google quota); if a book exceeds it, split physical storage further and replan. Do not create actual workbooks from this estimate.

| Scenario | Peak term shard rows | Manifest segments per term (largest cohort/subject) | Largest estimated year-book cells | Year workbooks/year | Six-year workbooks |
|---|---:|---:|---:|---:|---:|
| Pilot | 2,400 | 3 | 770,066 | 1 | 6 |
| Whole school | 6,680 | 7 | 1,953,402 | 36 | 216 |
| Heavy | 9,990 (plus 5,010 second group) | 16 | 4,250,578 | 48 | 288 |

A 2,000-student school generates 5.76 million ordinary receipts over six years. The workbook count illustrates administrative and operational complexity: automatic provisioning and directory lookup are needed if Sheets is adopted. Full-school ingestion should not be assumed viable just because individual books fit. Alternative stable backing stores may materially reduce complexity.

## Actual offline evidence

Run from the repository root:

```sh
node teacher/cohort/capacity.cjs
node --test tests/cohort-capacity.test.cjs
```

Six targeted tests pass. The test suite checks existing provider limits, scenario arithmetic, term group split and explicit oversize guard, reconciliation work, and 6,680 distinct fictional session envelopes (66,800 item facts) through the **existing** JSON row encoder/decoder with digest equality. It tests both fitting 1,000-receipt and oversized term manifest encoding. It does not execute Sheets writes, concurrent students, actual Apps Script service, the proposed segmented manifest protocol or a distributed queue. Prior v0.6.6 61/61 targeted suite is historical; full suite not rerun for this planning-only commit.

## Release gates and next implementation

1. Implement a segmented manifest root and checkpointed worker in the offline reference provider with synthetic fault injection: missing segment, overlap, duplicate receipt, conflicting source, lost acknowledgement, restart, withheld permissions and immutable recovery.
2. Test 26,720 receipts for one normal cohort/subject year and 60,000 heavy; demonstrate exactly-once logical receipts, equal item totals, separate follow-up evidence, complete-only publication and no partial-year cumulative reports. Establish bounded execution and checkpoint progress.
3. Before any production data, confirm school permission, 07/01/2027 school-device SSO, actual approved storage and quotas. Run controlled fictional load in staging: 30, 120, 360 then 720 burst submissions only if preceding stage succeeds. Record queue acknowledgement, backlog/drain time, error/retry rates, p50/p95/p99 latency, duplicates, missing evidence and lock contention. Initial proposed gates: zero accepted-but-lost/duplicate receipts, zero scope leaks, no incomplete publication, bounded queue and verified recovery. Agree acceptable latency and backlog targets with the school before live rollout. Stop rather than broaden permissions or bypass policy.
4. Approve correction, recovery/backup, retention, staff access and deletion policies before real student data. Decide storage technology from measured results and institutional constraints; do not silently adopt an external database.

No production configuration, student records or existing provider behaviour changes in v0.6.7.
