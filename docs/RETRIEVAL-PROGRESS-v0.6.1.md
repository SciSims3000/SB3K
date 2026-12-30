# SB3K v0.6.1 — teacher retrieval progress checkpoint

30/12/2026 · Draft · Fictional data only

## Purpose
Make continual retrieval visible to teachers without direct spreadsheet inspection. Separate evidence of effort, an initial gap, immediate follow-up and delayed recall. The student preview's existing six reviewed concepts and scheduling rules are reused, rather than inventing a parallel scoring algorithm.

## Demonstration
Open `teacher/retrieval-progress/index.html` from the teacher workspace. The fictional roster contains 12 code-only learners in TEST-A and TEST-B; the reserved zero-prefixed codes are test identities, not the proposed real five-digit allocation. Dates are simulated from 12/05/2027 to 30/06/2027. At 02/06/2027, 10 learners have participated in 20 attempts; 43 mapped practice answers and 9 immediate follow-up answers are recorded. There are 9 learner-concept targets, 6 due reviews across 5 learners, 4 successful latest delayed reviews out of 6 completed learner-concept checks, and 1 partial pending check.

- Class and date determine report scope. Code search and due-only affect the student list, not cohort metrics.
- A no-return roster entry is not a zero mark. Unavailable/invalid history is separate from no practice. Mapped answer counts are only a subset of effort, not all SB3K responses.
- Initial and immediate evidence are not retention evidence. A qualifying delayed review uses at least two distinct question IDs after the due date is reached. All correct extends the interval (7, 14, 28 days); any incorrect resets it to 7 days. Latest completed checks and pending evidence are separate.
- A delayed check denominator is a checked learner-concept pair, not all learners. Class comparisons are descriptive, not teacher effectiveness measures. No causal inference, mastery judgement or assessment usage is implied.

## Verification and boundaries
Run `node --test tests/resource-recommendations.test.js tests/personal-retrieval.test.js tests/retrieval-progress.test.cjs`. The tests cover fixture validity, counts, identity isolation, date/class/code filters, invalid histories, delayed evidence, no mutation, script/link resolution and simulated DOM interactions.

The report uses fixed, fictional data with no network, persistence or private sheet integration. Do not pass real histories to this public demo. Production and the receiver are unchanged. Real reporting requires a separate approved authenticated, class-scoped server-side data path, school-device SSO testing planned for 07/01/2027, schema/data governance checks, and review of access isolation. No assessment resources or student records were used.
