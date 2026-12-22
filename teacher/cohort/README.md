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

This is a memory-backed reference implementation, not persistence or real authorisation. A trusted-side offline adapter now imports verified mixed-bank staging-shaped reports into fictional enrolments; no live Sheets connection exists. Its synthetic digest verifies fixture integrity, not the actual receiver's receipt. Identity approval, live source verification against completed receiver rows, global cross-scope receipt routing, provider transactions/locking, bounded storage queries, retention and real permissions all remain open. Corrections to existing receipts are not supported; late new evidence can be incorporated via explicit regeneration. The annual cut-off follows the verified receipt's Sydney calendar date in this model; a real session spanning a class/year change requires an approved routing policy.

The evidence model retains bank/version/concept identity rather than assuming equivalence between editions. The prior qualifying receipt is a proxy for retrieval time; ambiguous clocks or overlapping attempts block further lag classification for the affected concept timeline. Prior observed counts remain flagged, not recomputed as exact gaps. Timeouts do not advance retrieval history. No matched difficulty/family charts, causal claims or live class-transition analysis are implemented here.

No production or staging receiver settings, Google Drive files or deployment URLs have been changed. Real student data must not be used until school governance and classroom release gates are met.

## Longitudinal teacher dashboard — v0.1 (23/12/2026)

Launch from the repository root: `node teacher/cohort/dashboard-server.cjs`, then open http://127.0.0.1:8768/ and use fictional codes 90000–90011. The local server constructs committed summaries for 12 fictional learners, including class changes and missing early-year evidence. The dashboard provides an annual trend, weighted cumulative marks, participation, class-at-attempt totals, and versioned concept-specific observed lag bands. It sends only a selected code and year to the loopback service, which reads committed summary versions, not raw responses. Unauthorised historical scope, ambiguous code assignment, and invalidated versions fail closed. No real access control or persistence is claimed.

The separate trusted-side report adapter runs the existing private staging report projector against offline mock receiver rows, only emits supported schema 2.0 mixed evidence, preserves source receipt digest in the internal normalized event and requires explicit dated TEST-to-fictional enrolment mapping. Legacy rows cannot provide reliable item-level concept mappings and are excluded. Import outcomes include rejected, pending, legacy and unmapped counts; callers must reconcile them before committing any rollovers. Mapping conflicts, overlapping partition routes and edited receipts fail closed. The demo uses generated cohort facts; the integrated test exercises receiver → verified report → adapter → annual rollover → query. No database, real school account, Apps Script deployment or Google Sheets changes are involved. A persistent restricted provider, server-owned enrolment/permission mapping, correction and pending reconciliation procedures, query pagination and release approval remain outstanding.
