# Data Specification — mixed-bank result contract v2.0
**22/12/2026 · Synthetic receiver increment implemented; full contract remains planned**

This contract extends existing schemaVersion "1.1" / receiver submissionProtocol 2; legacy records retain their original shape and digest. The existing code uses unique plain questionId and curriculum ID, so a mixed-bank packet needs a distinct validation path instead of representing multiple banks as one source activity.

## Version and scope

- Health retains submissionProtocol: 2 (durable acknowledgement), identityProtocol: five-digit-v1 and existing response-type feature flags; add mixedBankProtocol: 1 only when mixed-bank queue processing and verification are ready.
- Mixed packets use schemaVersion: "2.0", a session kind "mixed-bank-practice" and an immutable approved snapshot. Existing single-bank practice/homework remains schema 1.1. The implemented synthetic packet fields are specified below.
- Mixed bank is formative practice initially, not a retroactive change to fixed assignments or homework. Staging continues accepting only TEST and fictional codes 00000–00099. TEST-A/B offline modelling does not authorise new receiver identities.
- Dispatch by explicit supported schema and kind, never by missing fields or a relaxed uniqueness check. A capability-disabled client does not send mixed packets. Schema 2.0 may be additive structurally but is semantically incompatible with old mixed validation, hence explicit feature negotiation.

## Logical record fields

| Record | Required semantics for mixed attempts |
| --- | --- |
| Session | immutable session ID, client start/completion timestamp (claimed), duration with validity, server receipt and completion timestamps, snapshot ID/reference, kind, schema/platform version |
| Identity | five-digit code as text, current class code at attempt, empty legacy name if needed, identification method; restricted backend resolves verified internal learner/cohort/enrolment ID, never trusts claimed authority |
| Selection context | approved publication and schedule version, group/class scope, as-of release date/time, content scope, revision style, difficulty/length, timer mode, requested weights and quota, actual count by category, shortfall reason, ordered selected item keys |
| Question response | session ID and contiguous one-based ordinal, source bank ID/version, source question ID, source curriculum edition/concept IDs, question family/version reference, release date/week, allocation category, response type, selected answer, verified expected mark/answer rules, marks available/earned, correctness and optional validated timer metadata |
| Curriculum result | canonical concept ID + edition/mapping namespace, name as display metadata, weighted marks earned/available, correct/total responses and derived percentage; distinct local tags are scoped to bank/edition where required |
| Submission summary | totals, response counts, curriculum count, weighted percentage, actual category counts, scope/timing context and reporting state |
| Provenance | immutable approved catalogue/snapshot reference, receipt/digest, source/shard identifier and reporting version; not expose privileged data to the browser |

### Identity keys and integrity

- Session uniqueness is global within the authorised environment/store (one immutable packet/digest per ID). Retry of same digest succeeds; changed content for same ID conflicts. Partition routing uses the first accepted route, never a mutable current class.
- Response row key is (session ID, ordinal). The composite source item key is (bank ID, bank version, question ID) with unambiguous encoding, not concatenated ambiguous separators. No duplicate source item in a single sampled session unless a future explicitly versioned policy permits it. Different banks may both contain q1.
- Concept aggregation key is (curriculum namespace/edition, stable concept ID). Where a fine-grained bank tag is local, include bank namespace and documented mapping. A shared canonical tag may legitimately aggregate across bank versions if the mapping is approved, but inconsistent concept names/versions must not silently merge. Display label changes are not a new identity when a verified mapping explicitly permits them.
- A multi-tag answer contributes its marks once to each verified mapped concept, but once only to overall session/participation totals. Never sum tag-level question counts to get effort or sum percentages to get accuracy.

## Validation rules and server authority

The receiver must check permitted staging identity, accepted schema/kind, snapshot existence and authorisation, exact selected order, source version, release/eligibility, response size/count bounds, response type and value shape, timer invariants and consistent question marks. For controlled publication, compare selected question/answer rules and context against the authorised source snapshot rather than trusting a client-provided correct answer or claimed bank. Browser-derived scores are provisional until verified; this is formative integrity, not cheating prevention. Synthetic fixture validation can use immutable local catalogue snapshots until the serving path is available.

Recompute mark totals and concept aggregates from validated response rows; actual allocation from ordered selected item categories; counts from unique ordinals. Reject mismatches, unexpected category, missing/inconsistent required provenance, duplicate keys, unknown/held question, unapproved schema or excessive size. Optional legacy fields remain unknown if absent. Explicit dates use ISO 8601, local release dates ISO YYYY-MM-DD and Australian display DD/MM/YYYY. Validate chronology; distinguish server-observed/captured time from client claims, and do not use untrusted timestamps for high-stakes inference.

## Storage and migration

Add reporting fields without reordering/deleting old headers; preserve text formatting for identifiers and versions. Existing Queue headers are fixed-width and checked; prefer versioned payload decoder storage behind the same durable contract, not casual queue-column migration. Keep old packets byte/semantic digest-compatible and never rewrite accepted payloads to add context. Reserve immutable session source route; batch append, reconcile expected row keys/marks and receipt before DONE. The private projector admits verified complete records only; label legacy missing provenance as unknown, do not manufacture source/lag/category/class transition metadata.

The first implemented increment is documented below; the broader logical record fields above remain requirements, not claims of deployed functionality.

## Acceptance tests

- Valid mixed attempt from at least three banks, repeated local question IDs, distinct composite source IDs, consistent shared curriculum concept, multi-tag response, correct totals and allocation.
- Legacy valid single-bank packet + repeat/partial-row recovery unchanged; new version retry digest unchanged; changed same session rejected.
- Unknown schema, duplicate ordinal or composite item, forged source/answer/category, stale snapshot, unreleased question, inconsistent totals, invalid concept mapping or timing rejected before acknowledging.
- Interrupted append, lost ack, queue restart, route mismatch and duplicate receipt reconcile idempotently, report pending until fully verified. Mixed and legacy packets may coexist without losing old report rows.
- Leading zeroes preserved, hidden or unsupported report context labelled unknown, no new staging class or real data authorised.


## Implemented synthetic increment — receiver source v0.3.20

This is an owner-provisioned fixture path, not a public student delivery API. Only staging, class `TEST`, empty name and five-digit codes `00000–00099` are accepted. Only untimed single-answer MCQ practice is supported. No live deployment or real student data is authorised.

- Schema discriminator: `schemaVersion: "2.0"`, `session.kind: "mixed-bank-practice"`, `activity.id: "mixed-bank-practice"`, `activity.activityVersion: "2.0"`, `activity.mode: "practice"`. Existing packet schema 1.1 (and historical schema 1.0/absent) remains separate.
- `selection`: `snapshotId`, `publicationId`, positive integer `scheduleRevision`, `asOf` (ISO local date), `scope` (continuous/week/fortnight/term/year/all/topic), `difficulty` (any/easy/standard/hard), integer `requested` (1–500, at least response count), and `weights` / `actual` objects with current, earlier, previous, personal. Weights sum to 100; actual counts sum to response count. Shortfall is derived.
- Each legacy response row adds `source: {bankId, bankVersion, releaseDate, category}` and required `difficulty`. Composite IDs are distinct even when plain local IDs coincide; question order, text, source, curriculum, key, selected option, marks and difficulty must match the approved snapshot. Mark and curriculum totals are independently checked by the existing validator. IDs are bounded ASCII identifier strings (snapshot/publication 120, bank/question 100, version 40, concept 200); release dates must be valid ISO dates no later than asOf.
- Private owner/test function `registerSyntheticMixedSnapshot_(snapshot)`: snapshot schema 1, exact `sessionId`, `studentCode`, `group`, `selection`, and ordered `items` with questionId, source, questionText, options (2–6 unique strings), correctAnswer, marks, difficulty and curriculum (non-empty id/name pairs, names consistent across items). One snapshot is bound to one session. The owner must establish release and concept eligibility from trusted catalogue/schedule data before registering; the receiver does not independently publish or authenticate a real student.
- Registry uses `Mixed Attempt Snapshots` with immutable SHA-256 digest and chunked payload. Registration enables `SB3K_MIXED_SYNTHETIC_READY=1`; health advertises `mixedBankProtocol: 1` only in staging with queue readiness and this property. Disable new mixed intake by setting the property to 0. Already accepted identical retries and worker recovery remain available. No registration web route is exposed.
- Existing durable queue and shared receipt storage are unchanged. The worker revalidates snapshot integrity and writes separate `Mixed Submissions`, `Mixed Question Responses` and `Mixed Curriculum Results` with additive provenance columns; the separate reporting tables are projected together by private dashboard v0.2, preserving source and release context. Report schema preserves IDs and versions as text, requested/actual allocation, derived shortfall and explicit source bank/version/item/release/category. This avoids misattributing mixed attempts to a single source bank.
- Automated fixtures in `tests/receiver.test.cjs` cover three real banks sharing q1, shared multi-tag evidence, actual retrieval-engine selection of 20 items from three banks, eligibility and forgery rejection, production exclusion, session binding, unchanged legacy reporting, exact retry, interrupted writes and corrupted snapshot recovery. The receiver increment passed 255 tests; the student preview increment passes 261 tests, and all seven banks validate.

Still required: authorised publication and server-side selection/serving, real identity/enrolment authorisation, concept edition mapping governance, timed/other response types, longitudinal metrics, annual rollover, load testing on actual Sheets, DoE connectivity and approval. Release dates are verified against an owner-approved fixture, not independent school timetable authentication. This is not a high-stakes assessment or an anti-cheating system.

## Student preview v0.5.8 (23/12/2026)

The explicit `index.html?preview=continuous` route uses a version-pinned fictional TEST schedule, the real retrieval engine and the existing player. It supports continuous/week/fortnight/term/year/all scopes, difficulty, 10/20 questions, exact same-tab resume and local result review by retrieval category. A local schema 2.0 packet and matching fixture snapshot are generated, but never sent to the receiver. Automated tests privately register the exact fixture in a mocked staging workbook and verify the actual player packet through the durable receiver. The browser has no provisioner route, mixed network submission is explicitly disabled, and normal single-bank schema 1.1 remains unchanged. This is an isolated visual/behavioural preview, not trusted server-side selection.

## Private mixed reporting v0.2 (23/12/2026)

The separate owner-only Apps Script dashboard reads queue state/digest, receipt digest and the six report tabs; never snapshot contents or queued payload. It projects both report families only for unique DONE sessions with matching receipts, rejects cross-family conflicts and duplicate mixed snapshots, and checks mixed provenance, scope, allocation, release dates, response ordinals and composite keys, strict fictional identity and marks/curriculum reconciliation. Missing optional report tabs supply no rows, so incomplete records are excluded; invalid sheet schemas stop the refresh. This is a structural reconciliation of trusted receiver-written report rows, not an independent cryptographic proof against owner edits to the workbook. No new scopes are required. The browser receives minimal selected fields, never digests, and uses source bank/version/question keys for mixed item grouping. Question participation is counted from response rows across all matching verified attempts, including retakes; category performance follows the selected attempts. Same-context comparisons remain conservative for mixed samples. No actual elapsed time since personal recall is inferred from release dates. Tests cover receiver-written mock sheets, malformed mixed rows, legacy coexistence, scope filtering, participation and UI drill-down; 275 tests pass.

## Retention clock projection v0.3

Private reporting now reads queue A:D, including Received Timestamp, plus optional Session Started/Session Completed/Duration (Seconds) summary fields. The same queue/receipt completion gate remains. For mixed attempts only, derive Lag Clock and, where the clock qualifies, Lag Start/Lag Receipt (canonical ISO UTC). Raw client completion and duration are not exposed. Missing timestamps, mismatched receipt, invalid ordering/elapsed duration or a delay above five minutes yield unknown lag without invalidating ordinary marks. Only receiver-verified mixed MCQs and consistent intervals enter the prototype; see the [longitudinal specification](LONGITUDINAL-ANALYTICS.md). All 288 tests pass.
