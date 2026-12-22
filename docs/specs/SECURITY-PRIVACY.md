# Security and Privacy Specification — v2.0
**22/12/2026 · Proposed requirements, not a declaration of school approval**

SB3K is low-stakes revision. Treat public student/browser inputs as untrusted and five-digit ZipGrade codes as identifiers, not passwords or authentication. Existing staging is fictional TEST / 00000–00099; private staging dashboard requires matching authorised owner identity, separate project and read-only sheet access. Synthetic class TEST-A/B previews are offline examples; they do not authorise receiver allowlist changes.

## Separation and authorisation

- Public player and approved revision assets, write-only results intake, restricted reporting/query service, teacher authoring/publishing and administrative storage are separate trust zones. Do not put credentials, raw student results, roster mappings or private spreadsheet links in GitHub Pages, public assets, URLs, fixtures or unauthorised browser storage.
- Authenticated school-approved teacher roles and class scope enforced at every backend query, export and drill-down, not just hidden buttons. Verify effective identity and entitlement; deny by default. Report viewer, author, publisher and administrator responsibilities may be distinct. Use least privilege; current owner-only staging must not be broadened to “Anyone”.
- Stable learner mapping uses verified school/cohort-scoped ZipGrade code (string, leading zeros), subject/enrolment history and collision/reuse resolution; never merge same codes from unrelated cohorts or trust a code/class claim as proof of identity. Class changes preserve historical class-at-attempt. Approve which new teachers may view earlier records; current class membership alone does not imply access to restricted prior records.
- Student result endpoint offers only bounded validation/acknowledgement for a submitted session. It must not allow querying other learners' histories via guessed code; real personalised reporting requires an approved identity/access pathway. Server-controlled catalogue and release eligibility where content is confidential; client-side filtering of public assets is not security.
- A proposed authoritative attempt snapshot ties metadata/marking to an approved bank and release context. Validate consistency, scope and schema; reject unexpected data, malformed/oversized packets and conflicting session retries. Preserve receipt/queue and idempotency. Prevent spreadsheet formula injection in all user-authored/response values and exports; keep audit logs free of unnecessary identities/answers/secrets. Limit resource usage, handle contention without disabling access controls.

## Data minimisation and retention

Collect necessary learning evidence only; no student names in new result packets (legacy empty property only), no invasive surveillance or exam lockdown, no public profiles or ranking. Review any legacy device fields and remove unnecessary collection in a versioned migration, never break old packet digest. Timeouts/response time are contextual learning evidence and not effort or misconduct measures.

Current optional browser-local topic history/schedule is short-term, opt-in and unauthenticated; shared devices should not remember personal history. Pending retry data has a distinct operational purpose; minimise its storage and support safe recovery/clearing. Do not use local browser storage as the cross-year profile or proof of identity.

The annual rollover retains compact verified evidence and restricted source lineage, not automatic six-year raw-answer retention. School must approve purpose, data access, retention periods, archival/deletion, corrections, backup/recovery, handling of transfers, export/sharing and incident response before any real records. Source unavailable/deleted is explicit, not fabricated evidence. Apply retention to indexes, caches, backups and archives as well as active files. Use approved Google Workspace environment and policy, not personal accounts for real school data.

## Required tests and deployment gates

- Synthetic auth failures, unsigned/other accounts, unexpected class/group/role, reused code, spoofed class and cross-cohort lookup, unauthorised direct endpoints and export, stale/held/unknown bank/snapshot, malformed packet, formula-like values, digest conflict and duplicate acknowledgement. Never expose a private identifier in an error response.
- Validate queue durability/recovery, partition routing and rollovers; authorisation rechecked on every report read and drill-down, even if cached. Logs and generated fixtures contain only synthetic or minimised data.
- School governance sign-off for implementation environment, authentication, teacher privileges and retention; actual DoE Chrome/Edge device/network tests, endpoint authentication/CORS routing, 30-client concurrent verified submission test and faculty workload projection; assess accessibility and teacher usability.
- Do not change production deployments or share access during draft work. No real students, privacy policy claims or production rollout until required approvals and explicit deployment permission. If the approved network or access path fails, stop and resolve with authorised staff rather than widen access.
