# SB3K — Cohort continuity and longitudinal evidence
**Design brief v2.0 addendum · agreed 22/12/2026**

This is the architecture for future implementation, not a live student-data system. It extends the [design brief](DESIGN-BRIEF-v2.0.md) without changing the existing revision player, receiver or production deployment.

## 1. Annual rollover and storage

The primary teacher reporting interface is the authorised web dashboard. Google Sheets is a background storage layer; teachers do not need to open or manually extract the spreadsheets. The logical student history for a cohort is six connected annual workbooks (e.g. Year 7 2027 to Year 12 2032), with a cohort master index. If volume exceeds operating capacity, split raw records into term/subject/year-group shards, transparently indexed behind the annual view. Multiple tabs in the same file do not evade the spreadsheet cell limit.

The verified current Google Sheets limit is 20 million cells per file (Google Workspace announcement, 10/09/2026). This is a ceiling, not an appropriate operating target; also test Apps Script time/concurrency, storage size, dashboards and batch writes before production. A hypothetical cohort of 240 students doing one 20-question session per week for 40 weeks per year generates 57,600 submissions and 1,152,000 question responses over six years. The present receiver's 34 submission, 23 response, 16 curriculum, 2 receipt and 42 queue columns produce an illustrative 35.6–43.3 million populated/schema or allocated grid cells across six years, assuming five curriculum results per session and default minimum grid widths. Actual growth varies; use actual row/column grid dimensions and workload monitoring rather than this estimate for provisioning. One annual logical record can include multiple physical workbooks.

### Annual rollover workflow

1. Complete and reconcile the year's verified submissions, receipts and queue; resolve incomplete/duplicate records. Freeze a versioned annual reporting snapshot and record cut-off, coverage and source locations.
2. Aggregate only that year's new evidence into an **annual delta** by verified student identity and curriculum concept. Preserve class-at-attempt, reporting context and latest observed retrieval dates; generate class and cohort summaries.
3. Build a cumulative opening profile for the following year from the previous cumulative profile plus that year's verified delta, not by summing previous cumulative snapshots. Preserve the annual deltas separately so year-specific evidence and trend comparisons remain available.
4. Create or initialise the next logical annual workbook and register source links, versions, cohort, academic year, subject and physical shards in the restricted index. Carry forward the compact profile; do not duplicate every historical response. Pin sources, record rollover version/id and use idempotent write/reconciliation so a retry cannot double count evidence.
5. In the next year's reporting interface, expose current-year activity and the historical annual summaries, with authorised drill-down to earlier source records where retained. A later correction must be reconciled by versioned regeneration or a verified correction delta, not silently edit historical totals.
6. Archive or lawfully delete raw material according to approved school governance and access rules; no unapproved six-year retention guarantee. Ensure any source removal, retention limits and missing historical evidence are clearly labelled. Record access and failures; never expose raw links or student records to the public player.

### Summary schema (proposed)

| Field group | Examples |
| --- | --- |
| Identity and context | Verified school/cohort/ZipGrade identity, class-at-attempt or scoped enrolment history, subject, academic year/term |
| Concept | Stable curriculum concept ID and framework edition, scope and mapping version |
| Participation | Verified completed sessions, questions attempted, questions answered, timeouts separately, evidence count; distinct question/family counts where meaningful |
| Achievement | Earned/available marks, weighted percentage, question/difficulty/timing context |
| Delayed retrieval | Counts, earned/available marks by observed lag band, novel vs familiar question family, last qualifying retrieval date, unknown-lag count |
| Lineage | Annual vs cumulative indicator, reporting cut-off, source snapshot/shard links restricted to authorised backend, rollover version, evidence coverage and quality flags |

A question mapped to multiple concepts can contribute to each topic's learning evidence. Count the unique verified response only once in total participation so overlapping curriculum tags do not inflate question counts.

## 2. ZipGrade identity and class history

Use the school's verified five-digit ZipGrade identifier (stored as text so leading zeroes remain) as the preferred continuity identifier across classes and years. The user expects the same student's code to carry forward. The continuity key must be scoped to an authorised school/cohort namespace and verified against a roster or approved mapping, with distinct records for collisions/reused codes, transfers and corrections. It is an identifier, not authentication. Never automatically merge unverified records merely because codes match.

A student's **identity stays stable; their class membership changes**. Preserve class-at-attempt in historical events and retain authorised enrolment periods (class, effective start/end dates, subject and academic year). An enrolment change must not rewrite earlier records. The dashboard can display a continuous student journey with markers for class transitions and filters for the student's former and current classes. Do not disclose previous-class records to an unauthorised teacher; class/role access and transition permissions need review.

A possible teacher view:

| Period | Recorded class | Attempted questions | Weighted quiz accuracy |
| --- | --- | ---: | ---: |
| Before change (four weeks) | 7A | 80 | 62% |
| After change (four weeks) | 7B | 120 | 76% |

Illustrative figures: 14 percentage-point increase and 50% more attempted questions. Compare equivalent durations, concept coverage, timing mode, difficulty, bank/version, familiar vs novel material and participation. Report denominators, evidence coverage and uncertainty. Class transition is a contextual event, not proof that a class/teacher caused improvement or decline; maturation, more practice, different teaching or question difficulty may contribute. Do not use these data to rank teachers, assign permanent ability labels or automate consequential placement decisions.

## 3. Participation and effort indicators

Question count is a useful proxy for participation and persistence. Show both **questions attempted** and **questions answered**, unique questions/families where possible, number of completed sessions, activity frequency and relevant timeouts. Present alongside weighted accuracy and delayed retrieval. Counts are observable behaviour, not direct measurements of effort, motivation or homework compliance; access, accessibility, difficulty, time and voluntary practice differ. Avoid rewarding mindless repetition or punishing pupils with fewer opportunities. The dashboard should allow a teacher to see a student doing substantial practice even when accuracy is still developing. No public leaderboard or automated effort grade.

## 4. Delayed retrieval performance

Separate immediate learning performance from how well a concept can be retrieved after a gap. This is a key research and development focus for continuous retrieval.

- Define a delayed retrieval observation as a verified response to a mapped concept after a gap from the student's last qualifying **recorded** retrieval of that concept. Use previously completed attempts only, not earlier questions in the current session; use the pre-attempt state for all questions in an attempt. Track release age separately (time since teacher release is not the same as time since individual practice).
- Measure the difference in calendar days or elapsed time consistently from verified timestamps; store the chosen method and context. Class changes and yearly rollover do not reset the last qualifying date for an authorised mapped concept. Include the last observed date in the cumulative opening profile. If a student practises outside SB3K it is unobserved; the metric cannot measure the exact time since their actual last learning.
- Initial configurable lag bands: same day, 1–7 days, 8–30 days, 31–90 days and over 90 days. First or unknown prior evidence is separate, not labelled delayed retrieval.
- For each band show weighted percentage (earned/available marks), eligible answered-question count and date/coverage. Record timeouts separately and exclude them from adaptive knowledge-gap/retention signals. Preserve scored marks for ordinary results. Track same question/family vs novel context and difficulty/mode so repeated memorised answers are not mistaken for transfer.
- Compare matched concept and question context where sufficient evidence exists, e.g. immediate practice vs a later comparable question after 14 days, and optionally Term 1 vs Term 3. Show sparse/no evidence instead of a misleading 0% or universal forgetting curve. Do not infer forgetting or mastery from unmatched samples.
- Longer gaps are useful evidence for choosing future retrieval opportunities, but teacher-adjustable default intervals are hypotheses, not personalised scientific estimates of memory decay.

Research rationale: Roediger & Karpicke (2006), https://doi.org/10.1111/j.1467-9280.2006.01693.x ; Cepeda et al. (2008), https://pubmed.ncbi.nlm.nih.gov/19076480/ ; Dunlosky et al. (2013), https://doi.org/10.1177/1529100612453266 . These support retrieval and distributed practice; the suggested bands are SB3K design choices, not prescribed thresholds.

## 5. Development and acceptance gates

Additive versioned mixed-bank reporting and verified event provenance come first. Then implement a synthetic cohort and annual rollover pipeline with a storage abstraction, partition registry, compact annual and cumulative aggregates, authenticated dashboard query API, and simulation of a student changing classes and years. Preserve existing queue/receipt semantics; ensure idempotency across rollover retries, reconcile late records, fail closed on missing or mismatched source data, ensure class-level authorisation, test code collisions, verify no double counting, and test missing/invalid timestamps and repeated questions within the same session. Test storage headroom, query performance and concurrency. No real identities or production deployment until school-approved privacy, access and retention arrangements and the live DoE technical gates pass.

Storage reference: Google Workspace Updates, 10/09/2026, https://workspaceupdates.googleblog.com/2026/09/doubled-cell-limits-in-google-sheets-now-generally-available.html ; Google Apps Script quotas, https://developers.google.com/apps-script/guides/services/quotas .
