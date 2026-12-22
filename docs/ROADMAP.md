# SB3K development roadmap — v2.0
**Updated 22/12/2026** | [Design brief v2.0](DESIGN-BRIEF-v2.0.md)

## Baseline and status

| Component | Status | Evidence / limitation |
| --- | --- | --- |
| Core quiz player and question types | Built on draft | Player v0.5.7; seven activities validated |
| Teacher editor, quiz generator, library, bulk import and publishing planning | Prototype built | Existing browser-local authoring tools; teachers without GitHub still need a complete distribution route |
| Question-bank quality and curriculum mapping | Initial Year 7 pilot banks | Four expanded banks; continued review required |
| Google Sheets reporting | Synthetic staging | Apps Script receiver, queue/receipt safeguards; real DoE end-to-end deployment outstanding |
| Teacher dashboard, class intervention and progress views | Prototype | Descriptive data, private staging and synthetic examples; no cross-year identity continuity |
| Student revision modes | Built on draft | Quick, custom, focus, mixed, progressive, timed |
| Recommended and spaced revision | Prototype | Opt-in browser-local summaries, not a multi-year profile |
| Curriculum release scheduler | Synthetic prototype built | Class calendars, versioned subsection release rows, hold/archive, local draft and eligibility preview; no student serving integration |
| Cross-bank cumulative retrieval engine | Synthetic preview + receiver foundation | Weighted selection, scoped releases and tested snapshot-verified intake; student delivery and dashboard integration pending |
| Cross-year banks and longitudinal monitoring | Planned | Curriculum concept mapping, verified ZipGrade identity continuity, class-at-attempt and delayed retrieval evidence |
| Cohort annual rollover / background storage | Planned | Indexed annual workbooks and term/subject shards, annual delta and cumulative opening profiles |
| Simplified teacher spreadsheet authoring and distribution | Planned | GitHub-free, controlled class publishing |
| Live classroom pilot and production rollout | Pending | DoE network/device, load, privacy and school approval gates |

Latest implementation checkpoint: **255/255 automated tests passed**; seven activities validated, student player v0.5.7 and receiver source v0.3.20. Draft branch `audit/v0.4.9-stabilisation`; the mixed-bank receiver increment is synthetic only. Production remains untouched; deployed staging versions must be verified separately.

[Technical briefing set v2.0](specs/README.md): architecture, proposed packet/data contract, continuous retrieval, longitudinal analytics, cohort storage, teacher UI and security/privacy requirements. Review these before changing receiver/player contracts.

## Ordered work packages

1. **Release scheduler — synthetic prototype complete.** Define versioned class schedules, school calendar (term/week boundaries), bank/subsection mapping, teacher manual holds/releases and preview. Synthetic schedules and existing bank metadata are supported. Tests cover distinct class pacing, date boundaries including holidays, hold/archive, invalid dates, incompatible schema, stale bank versions, unknown bank IDs and backwards compatibility. [Teacher scheduler guide](../teacher/scheduler/README.md). Publishing and real class data remain out of scope.
2. **Cross-bank continuous retrieval engine — synthetic preview complete.** Decouple content scope from practice style; use globally unambiguous bank/question keys; implement teacher-adjustable 50/25/15/10 allocation, deterministic rounding, category redistribution, varied question families and no-history fallback. Use only released, permitted content; preserve attempt order and fixed assignment behaviour. Tests cover scope boundaries, empty and sparse pools, question-ID collisions, no duplicates, category allocation accuracy and release integrity. Teacher preview reports intended and actual allocations. Snapshot-verified mixed-bank receipt and report storage are now covered by synthetic fixtures; student delivery awaits work package 3.
3. **Versioned cumulative reporting and longitudinal foundations — in progress.** First increment complete: [mixed-bank data contract](specs/DATA-CONTRACT.md), synthetic receiver capability, immutable session-bound snapshot, validation fixtures, shared durable queue and separate mixed reports, retaining protocol 2 legacy compatibility. Next integrate controlled student delivery and private report projection; build longitudinal foundations only after the mixed-bank event provenance is verified. Introduce additive context metadata, migration/legacy handling, concept/edition mapping and matched-context retention comparisons; test mixed-bank response integrity, idempotency, correct topic marks, queue recovery, incomplete evidence, and comparison validity. Define verified school/cohort-scoped ZipGrade continuity, class membership history, question-count participation, delayed retrieval lag evidence and cross-year governance before any real records; do not merge unverified codes. Build synthetic annual rollover, source index and storage partition/summary model as specified in [cohort continuity addendum](COHORT-CONTINUITY.md). Test retry-safe rollover, annual delta vs cumulative totals, class-change comparisons, duplicate/missing evidence, scope permissions and dashboard retrieval without opening sheets.
4. **Teacher spreadsheet workflow and controlled distribution.** Implement an understandable template and validated import/preview/publish process covering question banks, curriculum mappings, release schedule, calendar and weights. A teacher should be able to copy a template, paste questions, resolve row errors, preview and share a student link without GitHub. Separate drafting from distribution; test published version pinning, unpublished content exclusion, permissions, rollback, and teachers teaching at different speeds.
5. **Cross-year retrieval pilot.** Add teacher-approved foundational concept mappings and year/stage scopes. Test synthetic cohorts transitioning classes and years using authorised mappings. Compare retention across varied questions and clearly label different contexts. Preserve historic results even when banks are updated or retired.
6. **Classroom readiness, controlled pilot and rollout.** Audit accessibility, mobile/DoE browser operation (no extensions/dev tools), end-to-end submission and interrupted writes, 30-student concurrency and scaled faculty usage, teacher setup time and student feedback. Enforce agreed privacy/security/retention requirements and school approval. Keep synthetic-only testing until those gates pass. Deploy only after explicit approval.

## Release gates

Every implementation step: regression tests, schema/bank validation, deterministic synthetic scenarios and documented known limits. Version changes and use a draft branch; do not alter live deployments or enable real student data as part of a documentation or prototype change. Reassess milestones against the eight design pillars and agreed parameters before moving to the next phase.
