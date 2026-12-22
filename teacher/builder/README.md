# SB3K Quiz Editor — staging prototype

Open `index.html` in a browser. It is self-contained and does not connect to the results receiver, Google Sheets, GitHub or any other service.

- Start a new quiz, load the editable example or import an existing SB3K activity JSON file.
- Edit activity metadata and existing player settings; create, duplicate, move, search and delete questions.
- MCQs support 2–6 options; true/false is represented as a two-option MCQ.
- Set marks, correct answers, feedback, difficulty, curriculum IDs/names and optional diagram references.
- Try a question locally and resolve validation errors before exporting the JSON.
- Drafts are stored locally if browser storage is available. Export a backup before replacing a draft.

This is an authoring prototype, not a publishing system. Exports do not automatically update the activity manifest. Review exported activities, diagrams and curriculum mapping, use a new version when changing an existing activity, and publish through the established reviewed deployment process. Diagram references are shown as text in the preview; no external images are loaded. No real student data should be entered. The editor preserves compatible imported fields, but rejects unsupported or invalid activity structures.

Verification: `node --test tests/teacher-builder.test.cjs` covers all seven existing activity files (506 questions), validation, correct-answer editing, ordering, duplication, and simulated UI actions.

## Activity library (v0.2)

Use **Save revision** to add the current working draft to the library, or append a revision to the activity you opened. Unchanged drafts do not create redundant revisions. Incomplete activities can be saved, but cannot be exported as valid activities or prepared for publishing.

- **Activity library** searches saved activities and opens a selected revision. Opening an older revision creates an editable working copy; saving appends a revision rather than changing history.
- Archive activities to hide them without deleting revision history, and restore them when needed.
- Export a library backup to transfer drafts to another device. Import merges compatible entries and refuses conflicts; it never overwrites existing revisions.
- **Prepare for review** exports a package with the validated activity, intended repository path and compatible manifest entry. This is a review handoff, not a deployment. Existing published activities should receive a new activity version before release.

The library uses browser-local storage (not a cloud account). Clearing site data, switching browser profiles or using a different device can make drafts unavailable. Export backups regularly. Browser storage quotas may limit the number of revisions. No student results, credentials or publishing tokens are stored. Publishing still requires a separate authenticated, reviewed process.

Run `node --test tests/teacher-builder.test.cjs tests/teacher-library.test.cjs` to verify both authoring and library workflows.

For the authorised maintainer's staging submission process, see [teacher publishing](../publishing/README.md). The repository is public; review quiz content before pushing anything to GitHub.

Once a quiz is deployed to a checked student catalogue, use [Assignments](../assignments/index.html) to create homework links for one or more classes. Draft review packages are not available to students until deployed.

## Question-bank review

Choose **Review question bank** in Activity check before saving or preparing a review package. The review uses the current working draft, including unsaved and incomplete questions.

- Curriculum coverage lists the mapped question and mark counts per tag; overlapping tags are not additive. It flags inconsistent names for the same tag ID and unmapped questions, but cannot tell whether the entire syllabus is covered without a syllabus mapping.
- Difficulty counts include unspecified difficulty. Correct-answer position counts are separated by the number of options (2–6), so true/false questions are not compared to four-option questions.
- In fixed-option quizzes, the panel flags uneven position counts where there are at least as many valid questions as option positions. In fixed-question and fixed-option order, it flags runs of three or more identical answer positions. When options are shuffled, stored counts remain visible without claiming students see that order.
- Repeated question text (case and whitespace normalised), missing feedback, missing or ambiguous answers, and incomplete curriculum mapping are advisory. Select a question button to return directly to that question in the editor.

The review does not alter the activity, block exports beyond existing schema validation, or make claims about question accuracy, difficulty validity, distractor quality or conceptual coverage. It performs no network requests and needs no student data.

Run `node --test tests/teacher-builder.test.cjs` for the review calculations, all seven activity banks, and simulated review-dialog navigation checks.


## Bulk question-bank import

Choose **Import question bank** in the editor or **Import bank** in the teacher workspace. Download the CSV template, fill it in using your spreadsheet application, then upload CSV / TSV or copy the header and cells directly into the import box. The template includes two editable examples; remove those rows if you do not want to import them.

Required headers: `Question, Option A, Option B, Correct`. Add `Option C` through `Option F` for additional consecutive options; leave unused trailing options empty. Specify the answer as A–F or 1–6 (one-based). Use two options for true/false. Optional headers are `Marks` (default 1), `Difficulty` (easy, standard, hard), `Feedback`, `Curriculum IDs` and `Curriculum Names`. For multiple tags, use paired pipe-separated values, for example SCI-1 | SCI-2 and Concept one | Concept two. Every ID must have its corresponding name. Headings are case-insensitive; unknown or duplicate columns are rejected.

1. Preview import to see the proposed questions, correct answers, marks, tags and advisory notes.
2. Correct all invalid rows before appending. Duplicate question text, absent feedback or unmapped questions are flagged as suggestions and can be reviewed in the editor.
3. Append the validated batch. Existing questions, metadata and library history are retained, new IDs are assigned, and only a single completely untouched starter question is removed. This is not a replace or publish operation.
4. Review the bank and save a revision before preparing a review package.

The import processes CSV quoting, escaped quotes, multiline cells, UTF-8 BOM and spreadsheet TSV. Each row must match the header column count. The importer permits up to 500 total questions in the working bank and at most one million input characters. Imported text is never executed, uploaded or published; keep real student data out of activity content. Other activity settings (including shuffling) are not changed.

Verification: `node --test tests/teacher-bulk-import.test.cjs`.

## Generate a quiz from a question bank

Open a validated bank in the editor, then select **Generate quiz from bank** (also available from the teacher workspace). Set a new ID and title, the question count (1–500), difficulty and optional curriculum tags. With no tags selected, all questions are eligible. Selecting tags accepts questions mapped to any of the selected tags.

Choose curriculum coverage to prioritise uncovered tags and then spread the selection across the bank. Random selection removes the coverage preference. Mixed difficulty balances labelled easy, standard and hard questions where possible, excluding unspecified difficulty. Coverage is best-effort: insufficient counts, overlapping tags and uneven source banks can prevent an even spread.

Preview the proposed questions, answers, marks, difficulty distribution and missing tags before saving. Reroll or adjust the criteria as needed. Save as a separate activity in the local library or download its JSON. The source bank and its active draft remain unchanged. The new activity starts at version 1.0; an existing library activity ID cannot be overwritten by the generator.

Generated activities set `settings.fixedQuestionSet: true`, which the v0.4.13 player honours by bypassing adaptive difficulty sampling. Normal presentation shuffling still applies if enabled. Review and publish through the existing staging-only workflow; generation does not publish or send results.

Verification: `node --test tests/teacher-generator.test.cjs tests/receiver.test.cjs`.

## Multiple-select questions (v0.5.0 staging)

In the question editor, select **Multiple select** in the question type menu. Enter 2–6 distinct options and check at least two correct answers. The JSON uses `"type": "multi_select"` and an `answers` array instead of the single `answer` field. Multiple-select marking is all-or-nothing: all correct options must be selected, with no additional options; order and option shuffling do not affect correctness. An unanswered question cannot be submitted. The preview allows selecting, deselecting and checking answers before exporting.

Changing back to MCQ clears an ambiguous multiple-answer key; reselect a single correct answer. Imported multiple-select JSON, local drafts, library revisions, question-bank review, generation and reviewed publishing all preserve the new type. Single-answer position distributions exclude multi-select questions. CSV/TSV bulk import still creates single-answer MCQs (including true/false).

The player sends selected and correct answer sets as sorted JSON-array strings, so the existing string-equality receiver and reporting schema remain compatible. Reports display the combinations as text (e.g. `["Cell wall","Chloroplast"]`); incorrect combinations are grouped as a whole, not analysed per distractor. This is client-side formative marking, not authenticated or server-authoritative grading. The staging receiver and deployment have not been changed. Only publish these activities to a compatible v0.5.0-or-newer player after review and live staging verification.

Verification: `node --test tests/teacher-multiple-select.test.cjs tests/receiver.test.cjs`.

## Short-answer questions (v0.5.1 staging)

Choose **Short answer** in the question type menu. Enter one accepted alternative per line (1–10 alternatives, each 1–200 characters). The JSON is `{"type":"short_answer","answers":["cell membrane","plasma membrane"]}` with the usual question metadata, and no `options` or singular `answer`. Marking is exact after Unicode NFC normalisation, trimming, collapsing whitespace and lowercasing. Spelling variants, synonyms and optional units must be explicitly listed; no fuzzy matching or AI marking. Blank answers cannot be submitted. Changing from short answer to a choice type resets the answer options/key so the teacher can create a new valid question.

Short answers work in previews, imported JSON, local drafts, the activity library, quiz generation and reviewed publishing. They are excluded from MCQ answer-position statistics. CSV/TSV bulk import remains MCQ-only.

Results store the normalised response in a one-item JSON-array string and the sorted accepted alternatives as a JSON-array string (both safe from leading spreadsheet formula interpretation). Receivers must advertise `shortAnswerProtocol: 1` (receiver v0.3.17+). The client retains results locally instead of posting short-answer packets to an older receiver. The receiver checks matching and mark consistency; it is not server-authoritative grading. Reports show response text and accepted alternatives without adding new sheet columns. Free-text responses can contain identifying information; students must not type personal details. Use only synthetic TEST responses in staging, and obtain approved data governance and live school-device testing before classroom use.

Verification: `node --test tests/teacher-short-answer.test.cjs tests/receiver.test.cjs`.

## Numerical-answer questions (v0.5.2 staging)

Choose **Numerical answer**, then enter the expected number and its absolute tolerance (zero means exact). The JSON uses `"type": "number", "answer": 9.8, "tolerance": 0.1` with the usual question metadata and no `options` or `answers`. In this example 9.7 through 9.9 inclusive earns full marks, including 9.8 entered as `9.8e0`. The student must enter a number only: give the expected units in the question prompt. Commas, units, expressions, hexadecimal, non-finite values and blank responses are not accepted.

The number and tolerance must be finite, with at most 15 significant decimal digits and nonzero absolute magnitudes between 1e-300 and 1e300 inclusive; negative tolerance is invalid. The same inclusive decimal comparison is applied in the editor preview, player and receiver, without floating-point subtraction at the tolerance boundary. No partial marks, relative tolerance, automatic unit conversion, or significant-figure scoring are implied. Switching to/from numerical type resets incompatible answer fields.

Numerical questions work in imported JSON, drafts, local library, generation and reviewed publishing. Answer-position statistics exclude numerical questions. CSV/TSV import still creates MCQs only.

Results encode the numerical response as `[value]` and the key as `[expected,tolerance]` in existing answer text columns; the receiver validates the canonical numeric arrays and mark consistency. Receiver v0.3.18 advertises `numericAnswerProtocol: 1`; the player does not POST numerical responses to an older receiver and retains results for retry. Marking is still client-side formative assessment; the receiver checks consistency, not authenticity. Real data and production use remain gated.

Verification: `node --test tests/teacher-numerical.test.cjs tests/receiver.test.cjs`.

## Timed challenge modes (v0.5.3 staging)

In activity settings choose **Question timing**: Untimed (default), Normal (30 s), Turbo (15 s) or Insane (5 s). The teacher controls the fixed mode through optional `settings.timerMode` (untimed/normal/turbo/insane); missing settings preserve the old untimed behaviour. Quiz generation copies the bank's chosen setting. Use untimed copies for students needing more time. The countdown starts when the question is displayed, continues across tab changes and browser recovery, and stops while feedback is shown. Each new question receives a fresh full interval; refreshing the current question does not restore time. A submission on or after the deadline earns zero regardless of unsubmitted selections. After expiry the learner sees a timeout notice; the usual feedback settings still determine whether correct answers or explanations are shown.

Timed responses record the mode at activity level and each question's time limit, elapsed milliseconds and timeout flag. A timeout uses the response marker `[Time expired]` and is included in scored-question and incorrect totals so curriculum denominators remain intact. It is not a conceptual misconception by itself. The receiver v0.3.19 adds Timer Mode and Timed Out Questions to Submissions, and Time Limit (Seconds), Response Time (Milliseconds) and Timed Out? to Question Responses. Existing headers are retained; untimed/legacy rows leave the new columns blank. The existing teacher dashboard still shows its original aggregate measures, not timing analytics; the timing fields are available in the results sheets after the receiver is updated. Timed packets require `timedAnswerProtocol: 1`; unsupported receivers are not posted to and results are retained locally for retry.

This is a formative challenge, not an invigilated or tamper-proof timer. Client clocks and packet data are not independent verification, and the timer is not an accessibility accommodation. Test on actual school-managed devices before real use.

Verification: `node --test tests/teacher-timer.test.cjs tests/receiver.test.cjs`.

## Classroom quiz presets (teacher workflow)

Open **Quiz generator & presets** from the teacher workspace, or **Generate quiz from bank** inside the editor. Select a starting preset:

| Preset | Questions |
|---|---:|
| Quick check | 10 |
| Lesson review | 20 |
| Topic revision | 30 |
| Extended revision | 50 |
| Custom assessment | Teacher-selected |

Named presets propose a distinct activity ID and title, curriculum coverage selection, any difficulty, untimed play and immediate feedback with answers and explanations. Existing curriculum-tag selections are retained. Adjust the question count, difficulty, selection strategy, curriculum filters, timing and immediate feedback independently; editing any field changes the preset label to Custom and invalidates the previous preview. Choosing Custom leaves the currently configured fields intact. The generator never silently shrinks a preset when too few eligible questions are available.

Custom generation can inherit the bank's timing and feedback settings or explicitly override them for the new quiz only. Withhold per-question feedback disables immediate feedback; it is not an exam-security setting. The preview displays the effective timing, feedback and maximum answer time (excluding feedback, navigation and loading), plus the existing selected questions, marks and curriculum coverage. Source metadata, settings, questions and library revision history remain unchanged. Saving creates a separate local activity; publishing still follows the authorised review workflow. Timed quizzes require a compatible player and receiver.

Verification: `node --test tests/teacher-presets.test.cjs tests/teacher-generator.test.cjs`. This is an authoring update; the student player and receiver versions are unchanged.

## Targeted revision from the dashboard

Open the appropriate bank in the editor. In a student revision plan, copy the **Curriculum tag IDs only** list (a JSON array of up to three distinct IDs). Open **Generate quiz from bank**, paste into **Revision targets**, and choose **Apply revision targets**. Confirm the displayed tag names match the intended concepts. The editor proposes up to ten matching questions (or the available count if smaller, explicitly displayed), curriculum coverage selection, untimed practice and immediate feedback with answers and explanations. Every generated question must match at least one target, and every target must have at least one selected question. Missing or inconsistent bank tags, insufficient coverage, stale previews and invalid inputs block generation or saving; nothing falls back to the whole bank silently. Adjust the count or other options, preview, and save the reviewed quiz as a new library activity. The original bank remains unchanged. Clear revision targets to return to manual generation.

The handoff is intentionally manual and carries only curriculum IDs, never student codes, class names, scores, attempt IDs or a student-level report. Do not paste personal data into the editor or put student identities in quiz titles/IDs. No automatic assignment, publishing, identity transfer, storage of the raw tag list or receiver changes occur. The generated activity follows the existing reviewed publishing workflow; school data governance and testing gates remain in force.

Verification: `node --test tests/teacher-generator.test.cjs tests/teacher-dashboard.test.cjs tests/teacher-staging.test.cjs`.
