# SB3K full project audit — 23/12/2026

## Executive verdict

**The draft is a mature, regression-tested revision prototype, not a production-ready school application.** The next meaningful milestone is a complete institutionally authorised pilot workflow, not another standalone prototype or a larger question catalogue.

This audit extends the [original-brief audit and holiday checkpoint](AUDIT-2026-12-23.md). The previous audit traced all seven original Drive documents to the [expanded design brief](DESIGN-BRIEF-v2.0.md), [cohort continuity addendum](COHORT-CONTINUITY.md) and [technical specifications](specs/README.md). This follow-up adds materially broader fresh verification. Scope: exact draft baseline `8c189bffe0eb7e5f927300edb1e9791311a6c364`, branch `audit/v0.4.9-stabilisation`. Player source v0.5.8; Apps Script receiver source v0.3.20. Neither source version is asserted to be deployed. No real records, production deployments or sharing settings were accessed or changed.

## Evidence

| Check | Result | Boundary |
| --- | --- | --- |
| Branch integrity | Audit baseline unchanged at start | Main diverged: 175 draft commits ahead, 11 behind; 130 changed paths in comparison. Merge review required, not an automatic merge. |
| Reconstructed source | 124 files fetched from pinned commit and verified against Git blob hashes (119 source/test/other files, five raster assets) | 34 test files are all the test paths exposed by the branch comparison; not a complete Git tree enumeration. A stale local faculty model path was absent from the remote revision and excluded. |
| Automated regression | **365 passed, 0 failed, 0 skipped** across 34 test files | Local Node v26.15.0; tests include actual loopback HTTP, VM mocks and SQLite, not real institutional cloud calls. Prior checkpoints: 313 and 56 targeted tests are historical, not additive. |
| Content validation | **7/7 catalogue activities passed** Python validator | Initial failure was missing five raster files in reconstruction; all five exact-revision images retrieved, hash-checked and validator rerun successfully. Structural validation is not content certification. |
| Local concurrent HTTP smoke test | 30 distinct practice sessions, 30 successful submissions, 30 successful identical retries, exactly 30 report rows (60 question responses) | Fresh local SQLite database; two fictional learner accounts alternating across 30 separate sessions, two released MCQs each. Not 30 unique learners, browser UI tests, Apps Script, Sheets throughput or DoE latency. Batch login 37 ms, start 55 ms, submit 81 ms on one run; not benchmarks. |
| Six-year storage | Previously verified synthetic cohort simulation: 57,600 fictional attempts, 1,152,000 responses, 6 annual records and 12 logical partitions | Offline SQLite/simulated Sheets architecture, not live data nor proof of actual cloud capacity. |

Reproduction: from a complete checkout of the pinned revision, run `node --test tests/*.test.cjs` and `python3 scripts/validate_activities.py`. The extra local smoke check starts the loopback school server with a new temporary registry, signs in fictional Science teacher, releases Intro sections, creates 30 concurrent sessions alternating fictional learners A/B, starts practice concurrently, submits valid choices concurrently, retries identical submissions concurrently and checks the scoped teacher report has exactly 30 rows. Never point it at a real store. The temporary smoke-test database was deleted. No source changes were needed for these checks.

## Requirements traceability

| Component | Readiness | Evidence / outstanding work |
| --- | --- | --- |
| Student revision player | Strong draft | Configurable styles, question count, difficulty, timing, review/feedback, session recovery and receiver protocol gating tested. One consolidated school student experience and browser/device accessibility remain. |
| Content engine | Strong draft, limited content | Data-driven MCQ, multiple-select, numerical and short answer paths verified; true/false can be represented by two-choice MCQ. Catalogue itself entirely MCQ. School worksheet import currently MCQ only. |
| Curriculum bank | Partial | 556 questions across seven Year 7 activities; four expanded banks total 530. Structural and diversity checks pass. Author review of syllabus mapping, varied retrieval, distractors, explanations, cultural accuracy and other subjects/years outstanding. |
| Teacher editor/import | Working synthetic | Builder, bulk import, generator, library, publishing, roster and assignments tested. Registered source preview/publish, digest, stale review and version pinning tested using simulated Google responses. Real school-owned shared sources, expanded question-type import and independent usability not validated. |
| Progressive release | Working synthetic | Sydney date boundaries, class calendar, release/hold/archive, separate class pace, version pinning and no out-of-scope fallback tested. Configure real calendars/data without hardcoded fictional registry. |
| Continuous retrieval | Working synthetic | Weighted 50/25/15/10 defaults, deterministic quotas, redistribution, family diversity, scope and no unreleased fallback tested. Full authorised production player-to-receipt workflow not connected. |
| Spaced and adaptive retrieval | Partial | Local recommendations and spaced mode; delayed retrieval evidence in reporting. Persisted, authorised personal targets across years and mapped concepts not wired. No fixed decay curve or mastery claim. |
| Identity and multi-teacher permissions | Working synthetic | Stable five-digit codes, dated enrolments, simultaneous six-subject scenario, subject/head/class grants, deny-by-default, revoked users and archive scope checks. Live institutional SSO and roster provisioning not implemented/verified. |
| Results intake | Strong synthetic | Queued durable acknowledgements, idempotency, contention/retry and interrupted mixed-report writes in VM mock. Current source production legacy identity validation does not bind five-digit code to authenticated learner; mixed-bank intake is staging-only. No production credibility until authenticated attribution, verified delivery/marking and cloud load validation. |
| Individual/class reporting | Working synthetic | Code-only scoped results, class history, effort counts, weighted marks, observed lag and bounded data projection; no causal claims. Real authenticated school data and UI teacher acceptance outstanding. |
| Annual storage and continuity | Working synthetic | Transactional local receipts, correction/rollover, linked yearly records, explicit archive grants, mock Google provider. Live institutional Sheets receipt/reconciliation/rollover workflow and physical partition monitoring missing. |
| School operating model | Not pilot-ready | Approval, service ownership, staff onboarding, student identity binding, logs, backups, retention/deletion, accessibility, support and production recovery unverified. |

## Content and learning design observations

| Activity | Questions | Stored A/B/C/D |
| --- | ---: | --- |
| Observing the Universe Quick Check | 10 | 6/3/1/0 |
| Particle Model Quick Check | 6 | 6/0/0/0 |
| Forces Quick Check | 10 | 10/0/0/0 |
| Observing the Universe Revision | 120 | 30/30/30/30 |
| Forces Revision | 140 | 35/35/35/35 |
| Cells and Classification Revision | 130 | 33/32/33/32 |
| Solutions and Mixtures Revision | 140 | 35/35/35/35 |

The four expanded revision banks are now near-perfectly balanced in stored answer positions and pass the initial normalised-stem diversity test. Older [content audit](../teacher/QUESTION-BANK-AUDIT.md) describes a historical pre-correction baseline, not current counts. The three legacy quick checks remain positional-skewed; Particle Model and Forces have all correct answers stored first. Review and rebalance these before teacher pilot (don't silently reassign historical IDs). Optional option shuffling reduces position cues but does not replace bank-quality review. All four extended banks have initial syllabus tags, not an independently validated teaching programme. Expand content after the workflow is proven, prioritising varied retrieval rather than repeated templates. Keep participation, accuracy, evidence denominators, interval and scope separate; do not interpret a correlation after changing class as causal teacher impact.

## Risk register and decisions

| Priority | Finding | Required mitigation / acceptance |
| --- | --- | --- |
| P0 | Real SSO and institution-approved data access not proven. Local selectable profiles are deliberately fake; five-digit codes alone are not credentials. | Test approved separate restricted identity probe with two staff accounts; verify denied access for unassigned/revoked users and authenticated learner attribution. No real data until approval. |
| P0 | Separate legacy player/receiver and school reference workspace; no complete institutional path from bank to release to practice to report. | Build one shared Science bank, two classes/teachers with different pacing, server-pinned release and marking, verified receipt and authorised dashboard. Test failure/retry and direct endpoint denial. |
| P0 | Production/branch and deployed versions may differ; 175 ahead, 11 behind main. | Inspect divergence, full tree and CI, review integration/rollback; do not merge or deploy merely because tests pass. |
| P0 | Real Sheets permissions, ownership, retention, privacy and operational support not approved. | Institutional admin sign-off; no public results, arbitrary source links, broad sharing, permanent raw-record retention or secrets in GitHub. Test authorised report scope, archiving/deletion and recovery. |
| P1 | Local school registry serialises entire state into a single SQLite record with a 5 MB checked limit; single-process reference and bounded fictional roster. | Production storage must partition data by cohort/year/subject and use efficient indexed writes; reconcile receipts; simulate realistic multi-subject workload and actual approved storage. |
| P1 | Classroom-scale performance not proven beyond local 30-session smoke and prior offline simulation. | Test 30 distinct fictional learners via browsers on approved school devices; measure losses, retries, report latency and workbook load, then scale gradually. |
| P1 | First-use teacher/student experience and latest archive UI not reverified visually. | Live workflow walkthrough, keyboard/mobile/contrast/error/recovery tests; original targets <10 min teacher setup and <30 s student start. |
| P1 | Cross-year personal adaptive practice and curriculum mapping incomplete. | Teacher-approved stable concept/edition mappings and sufficient authorised evidence; separate delayed retrieval observations from inferred retention. |
| P2 | Mixed question modalities not exercised by real banks; old quick checks have answer-position skew; content scope limited. | Rebalance legacy quick checks and demonstrate typed formats gated by compatible deployed receiver; teacher authoring/content QA after pilot slice. |

## Ordered restart milestone

1. Confirm the full checkout and CI at the frozen audit revision; resolve any branch differences without modifying production.
2. On return to the DoE environment, obtain approval and validate restricted sign-in and institutional cloud ownership with consenting staff accounts; never use student code as sole authentication or widen sharing for convenience.
3. Demonstrate the integrated two-class Science workflow against a fictional institutional source, with no GitHub or manual reports-sheet access for ordinary teachers.
4. Prove reliability under concurrent browser sessions and real authorised background storage, including annual rollover and loss/retry/correction.
5. Conduct a small, authorised revision-only pilot. Observe teacher effort, student start time, accessible interactions, feedback and ongoing retrieval. Expand across faculties only after acceptance.

**Release recommendation:** keep draft isolated. All known regression suites and catalogue validation are green, but the institutional integration gates are open. No production deployment, no real student information and no unapproved data-sharing changes. The original audit remains the requirements baseline; this document supersedes only its test-coverage checkpoint.
