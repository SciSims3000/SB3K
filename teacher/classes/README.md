# SB3K code-only class manager (synthetic prototype)

Open `teacher/classes/index.html` with its adjacent files intact. The public demo uses fictional five-digit codes and fictional TEST classes; the private staging dashboard has the same in-memory roster panel restricted to class TEST. Do **not** import real student data into either prototype.

## Code-only ZipGrade workflow

Use exactly five digits, including leading zeroes. No student names, external IDs, email addresses or other identifiers are required. Prepare a CSV containing only these columns:

```csv
ZipGrade ID,Class
00000,TEST
00001,TEST
00002,TEST
```

A one-column ID file is accepted if a synthetic class is selected. The prototype rejects extra columns instead of retaining names or other information. It does not log in to ZipGrade or fetch roster information automatically. ZipGrade supports numeric student IDs and CSV column mapping: https://support.zipgrade.com/hc/en-us/articles/201171309-How-do-I-import-a-CSV-file-of-students . Preserve ID text when preparing a CSV; an ID shortened by a spreadsheet will be rejected, not guessed.

## Completion

Import class-code memberships, select a class, activity ID and version (or enter an activity manually), and optionally filter by receipt date in Sydney. The roster may be merged or replaced per class. Matching is exact: five-digit text ID, class, activity ID, version and homework mode. The dashboard's verified completed attempts are the input; a repeat attempt counts once towards student completion, and the latest valid score is shown. Unknown IDs, numeric IDs whose zeroes were lost, other classes/versions, pending and invalid reports do not count. A code may belong to multiple classes. No verified completion does not imply the student has not started. An absent roster produces no completion percentage.

The roster is in memory only and cleared on page refresh. No roster is written to GitHub, browser storage, Google Sheets or ZipGrade. Copy outstanding codes for synthetic testing only. The start-date filter does not create a separate assignment ID or enforce a deadline. The underlying rehearsal remains synthetic; real code-only access still needs approved identity, data-retention, class-scoped permissions and device checks.

The generated private dashboard uses the existing owner-only staging read service and retains the in-memory roster on its own Refresh data action. Deploying that upgraded HTML in the existing private project is a future step; the public student receiver is unchanged.

Build the demo with `python3 teacher/classes/build-demo.py`; regenerate the private staging dashboard with `python3 teacher/apps-script/build-dashboard.py`. Run `node --test tests/teacher-roster.test.cjs`.
