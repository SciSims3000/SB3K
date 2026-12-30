# SB3K — Student Identification and Longitudinal Reporting Standard

**24/12/2026 | Proposed implementation standard**

## Purpose

Extension to the 2027 design brief, agreed 24/12/2026. Establish simple, stable five-digit ZipGrade-style identifiers and consistent teacher reporting across subjects, class changes and six years of schooling.

## Code format and capacity

New school codes are five-digit strings using digits 1–9 only (no zero anywhere). Start at 11111 and allocate the next valid unused code in numeric order. There are 9⁵ = 59,049 available codes. The illustrative 10234 contains a zero and does not meet this stricter format. Existing reserved zero-containing synthetic staging identifiers and historical records remain valid under their existing contracts; do not silently rewrite them. Enforce the new format only in an approved, versioned school allocation workflow.

## Allocation and continuity

Allocate initial codes in alphabetical surname order within an approved cohort or enrolment intake, with a deterministic tie-breaker within the private roster. New students receive the next valid unused code; never renumber existing students to maintain alphabetical order. Keep the same code across classes, subjects and Years 7–12. Use a separate stable internal learner identifier with a secure verified code mapping. Codes are identifiers, not passwords. Maintain a private allocation register with status, effective dates, school/cohort, and uniqueness checks.

## Reuse and retention

59,049 codes provide ample capacity for a school of about 2,000 students. Avoid recycling during the life of any associated records or archives. Any future reuse requires an approved retention/deletion decision and proof that identity history cannot be conflated; prefer non-reuse. Class-at-attempt and enrolment history are retained according to approved policy, not assumed indefinitely. Do not join records solely because a visible code matches.

## Complete roster-based reporting

Generate the report from the authorised roster, left-joining verified receipts in the requested class, subject and period. Sort numeric codes ascending. Every authorised enrolled student appears even if no attempt exists; attempts, questions attempted, marks earned and activity counts are zero, while accuracy/percentage and recent retrieval dates are blank/not available. A student who attempts questions and gets zero correct has a genuine 0% accuracy. Exclude unassigned codes from teacher reports; an administrator-only allocation register may show explicitly reserved unused codes separately if needed. Do not output invented rows or records.

## Teacher workflow and access

Teacher class filters operate within server-enforced class, subject and historical archive grants. No whole-school spreadsheet is handed to an ordinary teacher and hidden by a filter. Head Teacher permissions, class moves, subject swaps and annual rollover use dated enrolments. Export only necessary fields; include code, authorised class/subject, reporting period, attempts, questions, correct/available marks, accuracy when denominator is positive, and evidence coverage. Names, if approved, are joined only in the private authorised view. Missing evidence is not a failure grade.

## Acceptance criteria

Test uniqueness and next-valid allocation, reserved/test code compatibility, duplicate enrolment rejection, code persistence through class moves and year rollover, numeric order, complete zero-participation rows, real 0% versus blank accuracy, scope filtering, revoked teacher denial and archive joins without double counting. Use fictional records only until institutional approval.
