# SB3K teacher assignment manager — v0.1

Open `teacher/assignments/index.html`. It can also be reached from the quiz editor. Choose staging or production and enter the actual deployed **student player** URL, not the Google Apps Script results receiver. The production URL offered is the SB3K GitHub Pages location; a successful catalogue check is required before a link can be created. A staging catalogue must be separately deployed and isolated; a catalogue check does not establish receiver isolation or authorisation.

1. Check available quizzes. The tool fetches only the selected player's public activity catalogue, with no credentials or class data.
2. Select an available activity, enter one or more class codes (one per line) and optionally set a planning date.
3. Confirm the selected environment. Create links. The tool checks the selected activity file matches the catalogue and records its version at that point.
4. Copy individual links or all visible links into the approved teaching platform. SB3K does not distribute them automatically.
5. Search and archive saved assignments; archived links remain valid. Creating another assignment for the same environment, player, activity and class updates its record after confirmation, rather than claiming to create a distinct student attempt.

The generated query is the existing student player contract: `?activity=<id>&mode=homework&class=<class-code>`. Homework mode presets the class and requires a five-digit ZipGrade Student ID. Links do not authenticate students, pin a quiz version, restrict access, enforce a due date or record a separate assignment attempt. Class codes appear in URLs, so do not put names, email addresses, student IDs or other sensitive information in them. Staging should use synthetic class codes and student IDs only.

Records are stored locally in the current browser profile; there is no central teacher account, roster, cloud synchronisation, access-code enforcement, or class completion tracking. The tool cannot verify that the player points at a staging receiver, that school access has been approved, or that a link is reachable from a DoE-managed student device. It does not visit or submit to the results receiver. Production publication remains subject to the separate reviewed release process.

Run `node --test tests/teacher-assignments.test.cjs` for catalogue, link, environment, validation, local storage and simulated UI checks. Network calls in the tests are mocked.
