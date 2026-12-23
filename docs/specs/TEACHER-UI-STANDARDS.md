# Teacher UI Standards — v2.0
**22/12/2026 · Proposed extension to existing SB3K workspace**

## Experience

The teacher dashboard is the primary reporting interface; Google Sheets is the background store, with spreadsheet access reserved for approved administration or advanced analysis. No teacher needs GitHub or a developer console to use routine workflows. Preserve existing deep navy/teal visual family, uncluttered responsive layouts, plain Australian English, readable type and existing feedback/marking affordances. Prefer tables and charts that answer a teaching question; no decorative badges, redundant headings or filler copy.

### Teacher workflow

1. Sign in through an approved school-authorised path. Select one of their permitted classes/cohorts; no guessable code-only teacher access.
2. Create or import a question-bank spreadsheet using a simple template (content statement, question, answer/options, type, marks, feedback, difficulty and stable IDs where needed).
3. Select class and configure calendar/release dates, manual holds, approved weights and scope. Preview eligible questions and actual allocation before publication; distinguish draft, approved, published, held and archived states.
4. Validate errors by row, explain the correction and preserve the draft. Preview as student with fictional data; publish approved snapshot, issue student link, show version and rollback controls. Do not require public spreadsheet sharing or GitHub.
5. Review learning in the private dashboard: select class/period/student/concept, see summaries and meaningful drill-down. Export only authorised summaries if school policy allows; no raw IDs in shared report examples. No direct spreadsheet interaction required.

## Dashboard view requirements

- **Student summary:** authorised display label/code, enrolment history markers, unique sessions, attempted and answered counts, weighted marks/accuracy and denominator, progress change, concept strengths/revision signals, lag-band evidence, sparse/unknown data state, date range and actual context. Label counts as participation rather than measured effort. No public ranking.
- **Class/cohort summary:** denominator based on authorised roster where available, completion vs verified participation, topic evidence, intervention/revisit groups, coverage across terms and retrieval age. If no roster, label observed submitters not class completion.
- **Curriculum summary:** canonical concept and edition, question evidence counts, weighted marks, difficulty/mode context, prior-term comparisons. Overlapping topics may not be summed into overall counts.
- **Longitudinal view:** annual deltas and cumulative opening profile explicitly distinguished; date/transition markers and matched comparison filters. Delayed retrieval bands show percentages and evidence counts; unknown lag separate. A class transition is descriptive, never labelled a teacher effect or causal improvement.
- **Operational status:** last refreshed, selected class/date/snapshot, pending reporting vs verified complete, partial or excluded records and clear retry/refresh. Never call a locally saved plan published or a queued receipt delivered to the dashboard.

## Accessibility and interoperability

WCAG-informed keyboard navigation, visible focus, semantic fields/labels, contrast, responsive layout for common laptop and mobile widths, no reliance on colour alone. Charts have textual summaries and accessible evidence tables. Use DD/MM/YYYY in display, preserve five-digit identifiers as text, show plain status descriptions and useful actions. Do not require browser extensions, dev tools or unsafe workarounds on DoE-managed PCs. Confirm Chrome/Edge compatibility on actual approved school devices before live use.

## Acceptance

A low-tech teacher with no GitHub access can copy a template, enter questions, resolve validation errors, preview a class release and generate an authorised link with minimal guidance. Teacher sees only authorised classes and can retrieve a student summary without opening Sheets. Verify empty/loading/error/unauthorised/delayed report states, refresh preservation of permitted filters, large cohort pagination, device widths, chart/table meaning and no personal data in public workspace. Test with fictional fixtures and observe setup time, errors and feedback in an approved pilot.
