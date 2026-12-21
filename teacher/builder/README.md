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
