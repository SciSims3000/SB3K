# SB3K teacher dashboard prototype v0.1

This isolated, read-only prototype follows the original SB3K Blueprint (formative assessment and conceptual understanding), Architecture Specification (modular analytics) and UI Standards (deep blue/teal, accessible, responsive, uncluttered). It complements, rather than replaces, the existing Google Sheet teacher reports.

Open `teacher/index.html` in a local browser with the adjacent files intact. It has no network requests, authentication, persistence, Apps Script endpoint or real student data. The deterministic fixture models three fictional classes with two existing activity definitions, repeat attempts and one pending queue entry. Nothing is submitted.

## How metrics work

- Filter by activity version, class and mode; default to latest completed attempt per student identity, class, activity version and mode. Choose all attempts to examine repeated practice. Class is part of identity; students recorded under different classes are not automatically merged.
- A completed report must have a unique summary and receipt, expected detail-row counts and consistent response marks. Pending queue rows are excluded; legacy rows with no queue entry must still satisfy these checks. This is a prototype integrity check, not authentication or a production reconciliation mechanism.
- Percentages are weighted by available marks, not averaged rounded percentages. Each tag includes marks from its associated questions; overlapping tags are not additive to the overall result. A below-50% signal is an illustrative reteaching prompt, not a mastery judgement.
- Question comparisons group by activity version and question ID. Common incorrect answers represent the included attempts, not diagnosed misconceptions.
- Student count is based on submitted identities, not enrolled students. No roster is available, so the dashboard does not claim completion rates or list missing students.
- Search filters only the displayed student table. CSV exports one row per included attempt, with basic spreadsheet-formula escaping; the synthetic dataset is the only available source.

## Before classroom rollout

Keep the public student app and teacher data separate. Add an authenticated, authorised read-only teacher data path with class scoping, approved retention and explicit permission controls. Never publish student identities or result data in GitHub Pages, fixtures, URLs or local browser storage. Validate the real sheet adapter, receipt digests and queue/report consistency; use synthetic staging only until the school-device, interrupted-write and data governance gates pass.

Run automated checks from repository root: `node --test tests/teacher-dashboard.test.cjs tests/receiver.test.cjs`.
