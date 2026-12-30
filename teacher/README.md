# SB3K teacher workspace and dashboard

Open [Teacher workspace](workspace/index.html) to access the quiz editor, activity library, question-bank review, assignments, class demo and learning analytics demo. The workspace reads only the existing browser-local authoring keys to display the current draft title and active activity/assignment counts. It writes no storage and does not fetch student records. The counts describe the current browser profile, not a cloud account.

The private staging dashboard remains a separate, owner-only Apps Script application. Paste its deployed HTTPS /exec URL into the workspace launcher to open it in a separate tab. The launcher validates the URL format only; it cannot determine whether the supplied deployment is the teacher dashboard or receiver, or whether access is authorised. It neither stores the URL nor embeds, fetches or publishes reporting data. No real student data is authorised in this prototype.

The public tools link back to the workspace. The library and review links open their existing editor dialogs without replacing a draft. The generated private reporting HTML intentionally excludes the public navigation.

## Synthetic dashboard prototype v0.1

This isolated, read-only prototype follows the original SB3K Blueprint (formative assessment and conceptual understanding), Architecture Specification (modular analytics) and UI Standards (deep blue/teal, accessible, responsive, uncluttered). It complements, rather than replaces, the existing Google Sheet teacher reports.

Open `teacher/index.html` in a local browser with the adjacent files intact. It has no network requests, authentication, persistence, Apps Script endpoint or real student data. The deterministic fixture models three fictional classes with two existing activity definitions, repeat attempts and one pending queue entry. Nothing is submitted.

## How metrics work

- Filter by activity version, class and mode; default to latest completed attempt per student identity, class, activity version and mode. Choose all attempts to examine repeated practice. Class is part of identity; students recorded under different classes are not automatically merged.
- A completed report must have a unique summary and receipt, expected detail-row counts and consistent response marks. Pending queue rows are excluded; legacy rows with no queue entry must still satisfy these checks. This is a prototype integrity check, not authentication or a production reconciliation mechanism.
- Percentages are weighted by available marks, not averaged rounded percentages. Each tag includes marks from its associated questions; overlapping tags are not additive to the overall result. A below-50% signal is an illustrative reteaching prompt, not a mastery judgement.
- Question comparisons group by activity version and question ID. Recorded timeouts are separated from other incorrect answers; all incorrect answers still contribute to the scored marks. Common wrong answers are not diagnosed misconceptions.
- Response timing uses only internally consistent numeric timing fields and the corresponding recorded normal (30 s), turbo (15 s) or insane (5 s) mode. Timeout percentage divides by validated timed responses only; the median excludes timeouts. Per-mode medians are shown separately; question medians can combine limits. Untimed, older and incomplete timing metadata are counted as unrecorded, not as zero time or zero timeouts.
- Difficulty compares weighted marks by teacher-assigned easy, standard, hard or unspecified labels, with timeout counts where available. These are descriptive comparisons, not adjusted difficulty estimates.
- Individual revision plans use only the selected completed attempts for that code and class, grouping curriculum ID/name and weighting by available marks. Up to three lowest-scoring areas below 75% are suggested: revisit below 50%, consolidate from 50% to below 75%. Evidence from fewer than two attempts or fewer than three available marks is flagged as limited. Missing or invalid curriculum evidence is not scored as zero. Timeouts are reported across the included attempts, not attributed to individual tags. Teachers choose appropriate practice; no automated assignments, mastery judgements or public student profiles are created.
- Student count is based on submitted identities, not enrolled students. No roster is available, so the dashboard does not claim completion rates or list missing students.
- Search filters only the displayed student table. CSV exports one row per included attempt, with basic spreadsheet-formula escaping; the synthetic dataset is the only available source.

## Before classroom rollout

Keep the public student app and teacher data separate. Add an authenticated, authorised read-only teacher data path with class scoping, approved retention and explicit permission controls. Never publish student identities or result data in GitHub Pages, fixtures, URLs or local browser storage. Validate the real sheet adapter, receipt digests and queue/report consistency; use synthetic staging only until the school-device, interrupted-write and data governance gates pass.

Run automated checks from repository root: `node --test tests/teacher-dashboard.test.cjs tests/receiver.test.cjs`.

Workspace verification: `node --test tests/teacher-workspace.test.cjs`. The tests cover local status, direct navigation, URL validation, no automatic requests and private/public separation.

## Targeted revision quiz handoff

For a student with flagged areas, the revision plan offers a read-only curriculum-tag list (up to three distinct IDs). Copy only that list to **Revision targets** in the quiz generator after opening a suitable bank. The teacher checks the matched tag names, previews an untimed practice quiz with immediate feedback, and saves it separately if appropriate. The generator requires every requested tag to be covered. No report, student code, class, marks or attempt identifiers are transferred, and no URL, cross-origin request or automatic publication is used.

## Class intervention groups

The intervention table derives from all usable curriculum evidence in the filtered individual revision plans, not just the top three suggested areas. Grouping is by class, exact curriculum ID and curriculum name. Each student/code-and-class identity counts once per concept, regardless of repeated attempts; one student can belong to several groups. Rows with flagged students are shown in class order, with the largest revisit needs first. Revisit is below 50%; consolidate is 50% to below 75%. The denominator is the number of students with usable evidence for that same tag, and the unassessed count refers only to students with included results in the class, not enrolment. Missing or invalid evidence does not create a low mark. Limited evidence is flagged as in individual plans. Open a group to inspect code-only members, marks, attempts and suggested teaching actions. Only the tag ID may be copied to the existing quiz generator. Do not infer mastery or assign permanent ability labels; the teacher decides what to do.

## Progress over time

The progress table uses all verified completed attempts matching the activity, class and mode selection, independent of the latest/all-attempts snapshot setting. Select all activities to include a targeted revision quiz alongside the original quiz. For each code/class and exact curriculum ID/name, it compares the earliest and latest usable dated report, not the best score. Valid observations with missing/unparseable receipt dates or tied earliest/latest timestamps cause that history to be excluded rather than guessed. One observation is insufficient. Dates represent receipt order, not necessarily assessment completion order.

Class summaries separate same reported context (matching activity ID/version, mode, recorded timer and available marks) from different reported context. Each paired student contributes equally to earlier/later means and percentage-point change, not pooled marks or an unpaired class-average difference. The counts show higher, unchanged and lower scores and limited evidence (fewer than three available marks at either endpoint). Inspect pairs, or open an individual student's progress, for marks, dates and quiz context. Even the same reported context may involve different question selections; scores do not establish mastery, equivalent assessment difficulty or causal intervention impact. No names, personal data, exports, persistence or automatic intervention decisions are added by this feature.

## Longitudinal retrieval progress (v0.6.1)

Open **Retrieval progress demo** in the teacher workspace, or `teacher/retrieval-progress/index.html`. The standalone demo projects the existing personal retrieval rules onto 12 fictional roster entries across two fictional classes. It distinguishes initial gaps, immediate practice and qualifying delayed recall, with class/date selection, code and due-only student filtering, concept-level due lists and individual histories. Mapped-answer effort excludes unmapped items; roster entries without practice are not scored as zero. The dashboard does not read browser history or real results. See [retrieval progress checkpoint](../docs/RETRIEVAL-PROGRESS-v0.6.1.md) for definitions and the school-device gate.
