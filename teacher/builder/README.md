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
