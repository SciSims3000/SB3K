# Synthetic cohort continuity reference model — v0.1

This offline Node.js model implements the first increment of the [cohort storage specification](../../docs/specs/COHORT-DATA-MANAGEMENT.md). No live receiver, spreadsheet, student identity or deployment is used. The model accepts fictional roster IDs and reserved offline 9xxxx fixtures only; these are not staging submission codes.

## How it works

- An approved, effective-dated enrolment resolves each five-digit code to an internal learner ID within an explicit school/cohort/subject scope. A class move does not reset that learner's history. Code reassignment to a different learner does not merge histories.
- Twelve example physical partitions represent six logical annual records. Receipt digest, permanent accepted route and source manifests are checked before rollover; identical retries are harmless, conflicts and missing or duplicated source records fail closed.
- Each annual delta counts that year's unique evidence only. Opening profile plus annual delta gives a weighted cumulative closing profile. The next year references the committed version, including the last qualifying retrieval date. Per-class and per-source-edition concept marks survive transitions; overlapping tags never inflate overall question counts.
- A deterministic PREPARED/COMMITTED job and immutable summary versions support repeat execution. A serialisable checkpoint simulates interruption/restart. Explicit reopening of a year invalidates downstream pointers and regenerates them from source, retaining version lineage.
- A synthetic teacher query returns a committed annual or cumulative learner summary without reading raw response rows. All included historical years and classes require explicit scope grants.

## Run locally

```sh
node --test tests/cohort-rollover.test.cjs
node teacher/cohort/simulate.cjs
node teacher/cohort/simulate.cjs --full
```

The default simulation covers 240 fictional students, six years, two sessions per student/year and 20 responses/session. Full mode uses 40 sessions/student/year. Both use deliberately simplified question data, class changes and half-year partitions. The planning table estimates response rows for 40 teaching weeks; it is arithmetic, not a Sheets capacity benchmark.

## Verified offline results — 23/12/2026

The 40-session simulation completed with 57,600 distinct attempts and 1,152,000 responses across six years (9,600 attempts and 192,000 responses per year); cumulative counts matched each annual increment. The full regression suite passed 299/299 tests and the seven activity definitions validated. This was an in-memory run, not a live Sheets test.

## Limitations and integration gates

The original memory-backed reference implementation is now joined by a durable local SQLite provider (see below). Neither implements real authorisation. A trusted-side offline adapter now imports verified mixed-bank staging-shaped reports into fictional enrolments; no live Sheets connection exists. Its synthetic digest verifies fixture integrity, not the actual receiver's receipt. Identity approval, live source verification against completed receiver rows, global cross-scope receipt routing, live provider transactions/locking, retention and real permissions all remain open. The SQLite provider tests indexed summary queries and actual transactions offline. Corrections to existing receipts are not supported; late new evidence can be incorporated via explicit regeneration. The annual cut-off follows the verified receipt's Sydney calendar date in this model; a real session spanning a class/year change requires an approved routing policy.

The evidence model retains bank/version/concept identity rather than assuming equivalence between editions. The prior qualifying receipt is a proxy for retrieval time; ambiguous clocks or overlapping attempts block further lag classification for the affected concept timeline. Prior observed counts remain flagged, not recomputed as exact gaps. Timeouts do not advance retrieval history. No matched difficulty/family charts, causal claims or live class-transition analysis are implemented here.

No production or staging receiver settings, Google Drive files or deployment URLs have been changed. Real student data must not be used until school governance and classroom release gates are met.

## Longitudinal teacher dashboard — v0.1 (23/12/2026)

Launch from the repository root: `node teacher/cohort/dashboard-server.cjs`, then open http://127.0.0.1:8768/ and use fictional codes 90000–90011. The local server constructs committed summaries for 12 fictional learners, including class changes and missing early-year evidence. The dashboard provides an annual trend, weighted cumulative marks, participation, class-at-attempt totals, and versioned concept-specific observed lag bands. It sends only a selected code and year to the loopback service, which reads committed summary versions, not raw responses. Unauthorised historical scope, ambiguous code assignment, and invalidated versions fail closed. No real access control or persistence is claimed.

The separate trusted-side report adapter runs the existing private staging report projector against offline mock receiver rows, only emits supported schema 2.0 mixed evidence, preserves source receipt digest in the internal normalized event and requires explicit dated TEST-to-fictional enrolment mapping. Legacy rows cannot provide reliable item-level concept mappings and are excluded. Import outcomes include rejected, pending, legacy and unmapped counts; callers must reconcile them before committing any rollovers. Mapping conflicts, overlapping partition routes and edited receipts fail closed. The demo uses generated cohort facts; the integrated test exercises receiver → verified report → adapter → annual rollover → query. No database, real school account, Apps Script deployment or Google Sheets changes are involved. The local durable provider is now implemented; a restricted Google Sheets provider, server-owned enrolment/permission mapping, correction and pending reconciliation procedures, query pagination and release approval remain outstanding.

## Durable local storage — v0.2 (23/12/2026)

A second provider uses Node's built-in SQLite (tested with Node 26.15). It retains exactly six logical annual records and twelve partitions in **one local database**, not six physical Google workbooks. The database is fictional-only. Create a new file (never overwrite), then run a read-only loopback demo:

```sh
node teacher/cohort/persistent-demo.cjs init /tmp/sb3k-demo.sqlite
node teacher/cohort/persistent-demo.cjs serve /tmp/sb3k-demo.sqlite
```

Use code 90000–90011 at http://127.0.0.1:8768/. Stop the server with Ctrl+C. A separate `simulate` command creates a new fictional 240-student database at a specified path with 40 sessions/year and 20 questions/session. Do not upload databases to GitHub or use real identifiers.

Storage tables separate approved configuration, partitions, immutable events, independent unique receipt routes, immutable prepared versions, indexed annual/closing learner summaries, committed pointers and a version journal. Accepted events and receipts share one transaction; write transactions acquire the database writer lock before checking existing state. PREPARED creates all profile rows and metadata atomically, COMMITTED swaps the annual pointer and journal in one transaction. An explicitly reopened partition invalidates the year's and subsequent pointers in the same transaction. Dashboard reads use a read-only connection and one consistent read snapshot across the selected history, retrieving an indexed learner record per year plus one closing record. Row checksums catch accidental corruption; checksums do not provide authentication or protection against a malicious database administrator. Historic summaries can still be read without raw rows; a future source availability indicator and approved archive policy are needed. Neither real student data nor a public API is supported.

**Measured local simulation:** 57,600 attempts and 1,152,000 responses over six years, 291,725,312 bytes (about 278 MiB) after writer closure; one six-year indexed profile reopened in approximately 1.7 ms on this Mac, total run approximately 49 seconds. This is a single local synthetic measurement, not a Google Sheets capacity, network, production throughput or reliability claim. Tests cover atomic rollback on injected receipt/profile/pointer failures, independent process restart, six concurrent identical retries, stale/invalidated versions, source integrity, missing profile rows, historical grants and read-only HTTP results; the existing receiver integration now also verifies the same profile from reopened SQL storage. The local provider is a tested contract for the future Sheets adapter, not a proposed replacement for the school's Google environment.

Still required: restricted Google Sheets multi-workbook provider and central route index, real authentication/role grants, approved cut-off/retention policy, live multi-writer quotas and reconciliation, explicit bounded provider operations, and DoE network and school-device verification. Each database currently supports one scope; global cross-cohort receipt routing is not implemented. No deployment, Drive files or production data have changed.

## Google Sheets provider source — 23/12/2026

The [separate synthetic Apps Script project](sheets/README.md) now implements the multi-workbook storage protocol and owner-gated longitudinal dashboard. Central route reservation, durable event read-back, receipt completion, immutable prepared learner summaries and single-index pointer publication are tested across seven simulated workbooks. Fifteen new provider tests and seventeen existing cohort/dashboard tests passed; the earlier 313-test baseline was not re-run in this checkout. The generated project seeds only a fixed fictional roster. Actual Google Drive provisioning, receiver transfer, quota/concurrency testing and real permissions remain pending. No production or staging files have been touched.

## Optional immediate-intervention evidence (v0.6.4, offline only)

The Node model and durable SQLite archive accept a verified parent-bound optional follow-up within the event envelope. The validator requires a substantial initial gap in the exact same bank edition and section, one to three distinct fresh answered items, and an independent source receipt digest. The reducer accumulates intervention counts and paired initial/follow-up facts separately at learner, class and edition/section level. Ordinary attempt counts, marks, concept lag and annual reconciliation are unchanged; a legacy envelope has no new field and retains its original digest. Missing follow-up evidence is not a measured zero. No automatic cross-edition equivalence or mastery conclusion is inferred.

The school export performs a full preflight and writes one atomic batch. See the [school archive bridge](../school/README.md) for the annual close constraint and permission-scoped UI. The v0.6.5 generated Apps Script runtime now passes simulated compatibility, recovery and dashboard tests for this extension; see [Sheets provider](sheets/README.md). The school export remains an offline SQLite-only batch; actual Sheets transfer and deployment are pending. Run `node --test tests/school-followup-archive.test.cjs tests/school-archive.test.cjs tests/cohort-rollover.test.cjs`.

### v0.6.6 — recoverable annual transfer

The fictional Sheets provider now freezes the full annual receipt manifest before accepting the first receipt, resumes in bounded batches, validates all expected routes/raw rows and blocks rollover until complete. See [Sheets recovery contract](sheets/README.md). The SQLite atomic export is unchanged. Actual workbooks, SSO, full-scale capacity and correction workflow remain unverified.

### v0.6.7 — whole-school capacity gate

The [capacity model and test report](../../docs/COHORT-CAPACITY-2026-12-30.md) models 2,000- and 3,000-student schools, exercises 6,680 fictional receipts through the existing transport codec, and identifies current manifest and route limits as blockers. Proposed term/group shards, segmented manifests and durable queue are not implemented. Run `node --test tests/cohort-capacity.test.cjs`. No live load testing or deployment.
