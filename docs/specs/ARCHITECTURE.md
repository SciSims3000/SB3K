# Architecture Specification — v2.0
**22/12/2026 · Proposed integration design**

## Baseline and objective

The draft has player v0.5.7, receiver source v0.3.19, single-bank packet schema 1.1 / submission protocol 2, private staging dashboard and 231 passing automated tests. The scheduler and cross-bank retrieval engine are synthetic teacher previews. The live Apps Script version and network readiness must be verified separately. The objective is a low-stakes, curriculum-aligned continuous retrieval system with teacher-first reporting, not an examination system.

## Components and trust boundaries

| Component | Responsibility | Boundary |
| --- | --- | --- |
| Teacher workspace | Author, validate, schedule, preview and request publication | Authenticated school-authorised workflow required for real content/data |
| Bank catalogue and release service | Versioned approved question banks, schedules, class eligibility and immutable attempt snapshots | No private draft or confidential unreleased material served to public clients |
| Student player | Scope/style, presentation, feedback, stable attempt order, code-only entry and durable retry | Public practice assets; student/browser inputs untrusted |
| Results intake | Validate schema, authoritative context, eligibility and consistent marks; durable intake acknowledgement | Separate write path, no reads of other students' results |
| Queue worker | Materialise verified rows and reconcile receipts | Restricted backend; pending, DONE and error states |
| Storage adapter/index | Resolve session shard, class/cohort/year, versioned source and annual summaries | Private; provider-specific Google Sheets details hidden |
| Analytics/teacher query API | Authorised student/class/concept summaries, retrieval trends, drill-down | Access-scoped requests; no public reporting API |
| Teacher dashboard | Primary reporting interface, class or student summaries and interactive filters | Authenticated; never embed workbook credentials or public result links |

Flow: teacher enters content/schedule → validates and approves a version → release service resolves eligible questions for a group → student receives only an allowed attempt snapshot → player records responses → intake acknowledges only after durable queue write → worker reconciles and writes summary/detail/receipt → backend makes verified evidence queryable → dashboard displays authorised reports and suggestions.

Public static bank assets and client-side date filtering are not an embargo/security mechanism. A controlled serving path is required where release confidentiality or private teacher content matters. Current previews use existing public banks only. Public/front-end code never opens private Sheets directly, stores privileged tokens or accesses reporting projects.

## Integration sequence

1. **Contract-first synthetic work:** introduce mixed-bank packet capability and validation, canonical composite question and curriculum provenance; generate synthetic mixed-bank attempts from the existing scheduler/retrieval snapshot. Establish invariant tests without touching live deployments.
2. **Student integration:** separate content scope from practice style; consume an approved/versioned schedule, pin the question order and definitions, adapt the existing marking engine. Reject unavailable or unapproved content; retain all fixed-assignment and single-bank behaviours. Initially test one synthetic TEST class compatible with receiver allowlist. TEST-A/TEST-B schedules and class change scenarios remain offline fixtures until an explicit reviewed staging mapping is available.
3. **Reporting integration:** extend queue worker and private reporting projection additively; preserve durable acknowledgement, retry idempotency and legacy data. Dashboard supports mixed-bank metadata and descriptive context.
4. **Longitudinal foundations:** implement authorised identity mapping/event chronology, storage adapter/index, annual delta and cumulative snapshot, retrieval-age/participation measures, then class and year transitions via synthetic tests.
5. **Teacher workflow:** spreadsheet template and validated import, preview, versioned publication and rollback; class-specific controlled distribution. Dashboard reads indexed summaries and restricted source details. Validate author/publisher/report viewer permissions separately.
6. **Pilot:** school approval, approved authentication, deployment and device/network validation, queue reconciliation, real concurrency/load tests, data handling and accessibility. No production until an explicit approval.

## Compatibility and release strategy

Retain submissionProtocol 2 for the existing durable-queue acknowledgement contract. Proposed mixedBankProtocol 1 is a separate advertised capability; it is absent on old receivers. A new client must verify explicit mixed support before posting any mixed-bank packet and otherwise preserve the unsent immutable attempt locally with a clear status. Existing clients currently demand submissionProtocol === 2, so do not make an incompatible global protocol bump. A newer receiver must continue accepting valid existing single-bank submissions and digest-matched retries, including immutable older accepted packets handled through strict historical paths. Separate packet-schema dispatch rejects unsupported schemas; malformed mixed packets must never be reinterpreted as legacy.

Changing Apps Script sources or a branch does not deploy them. Coordinate additive reporting headers, receiver health, queue worker version, private report projection and player capability in isolated staging after draining/reconciling older pending entries. No production URLs in source control. A rollback must preserve already accepted packet processing and receipt lookup; do not simply remove decoder support while a queue has new-format entries.

## Acceptance gates

- Full existing regression suite remains green; distinct new versioned tests for mixed sessions and legacy replay.
- Synthetic end-to-end: approved schedule → exact selection → question rendering across mixed banks → result packet → durable ack → report rows and private dashboard; one physical response per ordinal; correct concept totals and actual allocation; no cross-bank ID collision.
- Simulate interrupted writes, lost acknowledgement, retry conflict, duplicate receipt, stale/held release, changed bank/schedule, incorrect provenance, storage unavailable and unsupported protocol. Failure is explicit; never report pending as completed.
- Source/draft separation and read/write service separation verified. School-device concurrency and permission gates remain unverified until live approved testing.
- Technical details are owned by [Data contract](DATA-CONTRACT.md), [Continuous retrieval](CONTINUOUS-RETRIEVAL.md), [Cohort data management](COHORT-DATA-MANAGEMENT.md) and [Security and privacy](SECURITY-PRIVACY.md).
