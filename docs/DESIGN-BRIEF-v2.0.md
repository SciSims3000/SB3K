# StudyBuddy 3000 (SB3K) — Design Brief v2.0
## Continuous learning and retrieval

**Agreed:** 22/12/2026 | **Implementation baseline:** student player v0.5.7 (212 automated tests passed; seven activities validated). This is the agreed direction for future development, not a claim that every feature is delivered.

The original SB3K Blueprint, Architecture Specification and UI Standards remain historical references. This document extends those principles and the existing prototype rather than replacing working functionality. The original Drive brief remains unchanged; its individual files were not accessible for this revision. The v2.0 decisions reflect Bill's confirmed requirements and the current repository.

## 1. Evolution and purpose

SB3K is a flexible, low-stakes, curriculum-aligned revision platform that supports understanding and durable recall. It is intended for repeated use throughout secondary schooling, not just immediately before an assessment.

| Original direction | Extended direction |
| --- | --- |
| Question banks | Expanding, curriculum-organised knowledge banks |
| Individual quizzes | Continuous learning and retrieval |
| Topic-based revision | Cumulative cross-topic revision |
| Student scores | Longitudinal evidence of learning and retention |
| Random selections | Weighted, varied question selection |
| Teacher-created activities | Teacher-controlled release of curriculum content |
| Immediate feedback | Immediate feedback plus future practice guidance |
| Revision before a test | Ongoing consolidation across weeks, terms and years |

**Non-goals:** SB3K is not a formal assessment platform, an exam lockdown tool, a surveillance product or an automated system for assigning grades, ability groups or diagnoses. It does not require students to access GitHub. No high-stakes decisions are made from revision data alone.

## 2. Eight design pillars

1. **Curriculum alignment.** Map questions to stable, meaningful syllabus content statements and finer concepts; maintain traceability to the curriculum edition.
2. **Progressive release.** Teachers determine when content becomes available to their classes.
3. **Continuous retrieval.** Earlier released learning stays in circulation; do not retire topics merely because a new unit starts.
4. **Adaptive revision.** Offer additional practice where sufficient evidence identifies learning needing consolidation.
5. **Spaced practice.** Revisit topics over increasing intervals, with flexibility when learners need more practice.
6. **Flexible participation.** Students choose the eligible content scope, practice style, difficulty, length and optional timing.
7. **Teacher accessibility.** Teachers create, manage, validate and distribute question banks and schedules using a simple spreadsheet workflow, with no GitHub or coding knowledge required.
8. **Formative learning.** Provide low-stakes feedback and actionable suggestions. Maintain student dignity, accessibility and teacher professional judgement.

## 3. Accepted configurable defaults

| Parameter | Initial default / rule |
| --- | --- |
| Current week's learning | 50% |
| Earlier learning in current term | 25% |
| Previous terms | 15% |
| Personal revision needs | 10% |
| Question release | Teacher-controlled dates or explicit release |
| Availability after release | Continues by default |
| Content scope | Subsection, topic, subject, year, stage; cross-year optional |
| Repetition | Prefer diverse question families testing the same concept; repeat when necessary |
| Student identification | Five-digit codes, including leading zeroes; identifiers, not passwords |
| Teacher interface | Spreadsheet-based |
| Cross-year retrieval | Optional, based on explicit curricular mapping and approved class context |
| Practice | Untimed by default for continuous retrieval; timers optional in appropriate styles |
| Difficulty and length | Existing easy, standard, hard, progressive; 10, 20 or all where appropriate |

The four percentages are initial, teacher-adjustable allocation targets, not scientifically prescribed ratios. Validate non-negative weights totalling 100%. Round to whole question counts deterministically (e.g. a 20-question session gives 10/5/3/2). Use mutually exclusive allocation slots: personal targets can be drawn from any eligible release period, but a question fills only one slot. Separate current/earlier/prior periods by the class-specific calendar and release date. Record the actual allocation when it differs from the target.

If a category has no eligible questions (first week, no prior term or no usable personal history), redistribute its share among other eligible categories in proportion to teacher weights; prefer broader previously taught material and avoid repeatedly drawing one question family. Never fill a quota with unreleased content. Explain unavailable scopes, short pools and zero-question states; never quietly broaden a student-selected scope. The all-questions option does not promise a weighted sample.

## 4. Teacher-controlled release model

Each independently managed bank has a stable bank ID, version, subject, school year/stage, curriculum edition, title and question IDs. Each question includes its concept and curriculum mapping, difficulty, supported response format, answer, marks and feedback. Maintain provenance and rights for teacher-authored materials. Question IDs must be unique within the versioned bank; the selection engine uses a composite bank/question identity to avoid collisions.

Teachers use a release schedule per class or teaching group. Proposed input columns: class/group, year, term, teaching week, bank, subsection/concept, release date, status (planned/released/held), continuous-retrieval eligibility, optional priority, and notes. Define the class term and week ranges using its school calendar, including holidays. Use NSW local dates/time zone (Australia/Sydney) for the initial pilot; store unambiguous dates and a configurable school calendar for future use. A class may teach the same content at a different pace. A teacher can manually release or postpone content and preview what students can see. No schedule should infer release solely from a bank's existence.

Example (illustrative, not an imposed teaching sequence):

| Week | Newly released subsection | Total available questions |
| --- | --- | ---: |
| 1 | Nature of science | 30 |
| 2 | Practice of science | 60 |
| 3 | Space science | 90 |
| 4 | Aboriginal astronomy | 120 |
| 5 | Observing the Universe in context | 150 |

Released content stays available into later terms unless deliberately archived or held. Questions marked retired or invalid are excluded from future selection, not erased from historic evidence. Changes to schedules or banks do not change the content or order of an in-progress attempt. A teacher may preview an activity independent of the student release schedule.

Teacher-only draft banks, roster identities and permissions stay in an authorised environment. Student-facing revision bank distribution must contain only approved question content and appropriate release information, never private results or credentials. A client-side release filter is not an access-control boundary: if embargo or confidentiality matters, the serving path must enforce eligibility before delivering content. Private teacher question sources must not require a public spreadsheet or GitHub access.

## 5. Student content scope and practice style

Separate **what to revise** from **how to revise** to minimise choices and retain the current player.

- Content scope: this week, this fortnight, this term, this year, everything released (within authorised curriculum context), specific topic/subsection, or continuous retrieval. Fixed teacher activities retain their settings and resume semantics.
- Practice style: quick, custom, topic focus, mixed topics, progressive challenge, timed challenge, recommended practice and spaced revision. Where applicable, a style operates inside the selected scope. The UI prevents incompatible combinations and describes fallback.
- Continuous Retrieval Mode is a cross-bank sampling policy, not a separate marking engine. It weights recent and older learning using section 3. Include earlier content unobtrusively rather than inserting a large unrelated block.
- Existing recommended practice identifies low-scoring topics from optional local evidence; spaced mode prioritises due topics. Preserve these distinct modes. Continuous retrieval works with no personal history at all; personal evidence is an optional enhancement.
- Existing adaptive intervals (1, 3, 7, 14 days, maximum 14) and 75% threshold are prototype defaults, not a universal forgetting curve. Same-day correct practice does not extend an interval; weaker sufficient evidence resets it to one day. Timeouts and insufficient evidence are not treated as knowledge gaps.
- Personalised selection should distinguish recent learning, due review and foundational retrieval. Avoid repetitive numeric variants; sample varied contexts and gradually increase transfer/application demands. Old questions should be gently mixed in, not surprise students with unreleased material.

## 6. Cross-year retrieval and longitudinal monitoring

A Year 10 student could encounter important foundational knowledge from Years 7–9, selected from approved, previously released and relevant concepts. Over six years, the purpose is to support cumulative knowledge retention, not to assume that every old question is still appropriate. Teachers can select prerequisite concepts and disable unrelated or superseded material.

Longitudinal reporting is an important new development pillar. The present dashboard already provides descriptive progress over time, class intervention groups and topic-level evidence within code/class identities. Version 2.0 proposes an approved continuity model that enables evidence across class changes, terms and year levels.

The agreed [cohort continuity and longitudinal evidence addendum](COHORT-CONTINUITY.md) defines annual rollover, the background spreadsheet architecture, stable verified ZipGrade identity with changing class membership, participation measures and delayed retrieval reporting.

### Evidence model and reporting requirements

- Preserve existing per-attempt, question-response and curriculum-result reporting and receipt/queue integrity. Add versioned metadata for release snapshot, selection scope/style, actual category allocation, curriculum edition, bank/question identity, and date/context. Maintain backwards compatibility for legacy results; unknown metadata stays unknown.
- Capture only necessary learning evidence: weighted available/earned marks, number of attempted questions, elapsed time only when relevant, completion date, curriculum/knowledge concept, question version/family and release age. Never treat unattempted or missing evidence as incorrect.
- Display longitudinal concept trajectories with date, evidence count, selection context and change in weighted marks. Compare like with like where possible; distinguish timing mode, difficulty, bank/version, question familiarity and curriculum changes. Provide context for sparse or non-comparable observations rather than a false precision score.
- Teacher dashboard views: individual topic progress, class and cohort trends, recently learned vs long-term retrieval, recurring learning needs, practice participation, evidence coverage, and suggested revisit opportunities. Show trends in retention over days, weeks, terms and optional years; do not infer causation or grade a student from practice scores. No public leaderboards of identifiable students.
- Use stable curriculum concept IDs with explicit mapping between syllabus editions and prerequisite relationships; do not merge unrelated content based on name alone. Distinguish question familiarity from transfer to a novel context.
- Across-class/year continuity requires an authorised, school-managed identity mapping. A five-digit code alone cannot establish a unique person over six years; do not automatically join matching codes across classes or cohorts. Keep any stable internal identifier/mapping private, access-scoped and reviewed. The existing code-plus-class grouping remains until this is implemented and approved.
- Teachers need a quick view of retention, not a permanent ability label. Maintain the distinction between a learning signal and a mastery judgement. Exclude timeouts from adaptive knowledge-gap evidence, and flag limited evidence. Teachers make professional decisions and may correct or disregard inappropriate suggestions.

### Privacy and operational boundaries

The current staging environment accepts fictional TEST identities only. The browser-local optional topic history and schedule expire for use after 30 days; it is not an authenticated cross-year record and must not be mistaken for longitudinal infrastructure. Shared school devices should not enable this local remembering feature. Long-term evidence requires approved data governance, access controls, retention/deletion policy, secure storage, identity continuity and a school-authorised purpose before any real student records are processed. Six years is an educational aspiration, not an approved retention period.

Keep public student revision assets separate from restricted results, rosters and analytics. The production receiver, shares and access policies remain unchanged during development. No personal/student data in GitHub, public files, public URLs or teacher example datasets. Validate DoE devices and network behaviour before piloting with students.

## 7. Educational rationale and evaluation

The design combines retrieval practice, distributed practice, cumulative retrieval and interleaving. Research supports repeated retrieval and distributed learning for retention; the optimal timing depends on learning material, learner and desired retention period. A forgetting curve is a useful conceptual model, not a fixed prediction of every student's memory. The 50/25/15/10 allocation and 75% threshold are configurable design hypotheses to be evaluated through formative use, not prescriptions from the literature.

Pilot evaluation should consider delayed retrieval on varied questions, accuracy and improvement by concept, participation, student experience, coverage of older content, teacher setup time, data integrity and equitable accessibility. Compare matched learning contexts where possible and avoid equating higher scores with an intervention's causal effect.

References:
- Roediger, H. L. III & Karpicke, J. D. (2006). Test-enhanced learning: Taking memory tests improves long-term retention. Psychological Science, 17(3), 249–255. https://doi.org/10.1111/j.1467-9280.2006.01693.x
- Cepeda, N. J. et al. (2008). Spacing effects in learning: A temporal ridgeline of optimal retention. Psychological Science, 19(11), 1095–1102. https://pubmed.ncbi.nlm.nih.gov/19076480/
- Dunlosky, J. et al. (2013). Improving students' learning with effective learning techniques. Psychological Science in the Public Interest, 14(1), 4–58. https://doi.org/10.1177/1529100612453266
- Murre, J. M. J. & Dros, J. (2015). Replication and analysis of Ebbinghaus' forgetting curve. PLOS ONE, 10(7), e0120644. https://doi.org/10.1371/journal.pone.0120644

## 8. Roadmap and change control

See [Development roadmap](ROADMAP.md) for the current baseline, work packages and acceptance gates, and the [Technical briefing set](specs/README.md) for the proposed integration contracts and verification requirements. Implement the release scheduler and cumulative selection engine before simplifying spreadsheet publishing, so teacher workflows are built around continuous retrieval rather than a static quiz model. Preserve the existing student player, receiver, question bank validation, fixed homework, reporting and teacher tools; verify each change against the regression suite. Keep draft development separate from production.
