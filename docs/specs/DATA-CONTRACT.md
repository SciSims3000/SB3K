# Data Specification — mixed-bank result contract v2.0
**22/12/2026 · Proposed, not implemented**

This contract extends existing schemaVersion "1.1" / receiver submissionProtocol 2; legacy records retain their original shape and digest. The existing code uses unique plain questionId and curriculum ID, so a mixed-bank packet needs a distinct validation path instead of representing multiple banks as one source activity.

## Proposed version and scope

- Health retains submissionProtocol: 2 (durable acknowledgement), identityProtocol: five-digit-v1 and existing response-type feature flags; add mixedBankProtocol: 1 only when mixed-bank queue processing and verification are ready.
- Mixed packets use schemaVersion: "2.0", a session kind "mixed-bank-practice" and an immutable approved snapshot. Existing single-bank practice/homework remains schema 1.1. Choose naming during implementation only with explicit schema documentation and version tests.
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

Before implementation, define exact JSON field names, maximum lengths, version discriminator and canonical digest tests using schema fixtures. Record the agreed concrete examples in a versioned test fixture, not by retroactively altering accepted historical packets.

## Acceptance tests

- Valid mixed attempt from at least three banks, repeated local question IDs, distinct composite source IDs, consistent shared curriculum concept, multi-tag response, correct totals and allocation.
- Legacy valid single-bank packet + repeat/partial-row recovery unchanged; new version retry digest unchanged; changed same session rejected.
- Unknown schema, duplicate ordinal or composite item, forged source/answer/category, stale snapshot, unreleased question, inconsistent totals, invalid concept mapping or timing rejected before acknowledging.
- Interrupted append, lost ack, queue restart, route mismatch and duplicate receipt reconcile idempotently, report pending until fully verified. Mixed and legacy packets may coexist without losing old report rows.
- Leading zeroes preserved, hidden or unsupported report context labelled unknown, no new staging class or real data authorised.
