# Longitudinal Analytics Specification — v2.0
**22/12/2026 · Proposed**

The existing private prototype reports descriptive progress within code/class; the future system tracks authorised learner continuity, curriculum concepts, participation and retrieval across changing classes and academic years. [Cohort continuity](../COHORT-CONTINUITY.md) describes the agreed educational purpose.

## Evidence admission and metrics

Only unique, verified completed submissions with matching receipt, expected responses, curriculum counts and consistent marks feed evidence. Show pending/failed/legacy unavailable separately. Do not count retry receipts as attempts. Incomplete records are not zero marks. Distinguish receipt/completion/client-claimed timestamps and exclude unusable time information from lag comparisons.

| Metric | Definition |
| --- | --- |
| Participation | Distinct completed sessions; unique response ordinals attempted; answered responses vs timeouts; unique composite items and numeric-normalised families where meaningful |
| Weighted accuracy | Sum earned / sum available for the included context; show counts/denominator; percentage-point difference, not percent change |
| Concept evidence | One validated mark contribution per mapped concept; overlapping tags not additive to overall participation |
| Revision need | Illustrative <75% with minimum evidence, timeouts excluded from adaptive knowledge-gap signals; no evidence distinct from low score |
| Context | Class at attempt, date, scope, release age, difficulty, timer mode, edition, bank/version, familiar/novel question family; unknown fields explicit |
| Retention | Weighted earned/available marks on eligible answered responses by observed prior-retrieval lag, with evidence counts and context |

Question attempts are a participation proxy, not a direct measure of effort or motivation. Display volume alongside improvement rather than rank students for repeated clicking; accessibility, time and opportunity vary. Do not infer a formal grade, mastery, teaching effect or permanent ability.

## Delayed retrieval algorithm (proposal)

Use a verified learner/concept identity and chronologically prior qualifying **completed** attempt to calculate the observed gap. For each current attempt, read the pre-attempt state; all responses to the same concept in that attempt use the previous qualifying timestamp. Do not advance lag using questions within the same attempt. Exclude timeouts from adaptive/delayed-performance evidence. A first observation or ambiguous/missing time is unknown, not a zero-day or delayed result. Time gap is since recorded SB3K retrieval, not the exact last time a pupil studied elsewhere. Release age is separate.

Initial configurable bands use difference in school-local calendar dates: same day, 1–7 days, 8–30 days, 31–90 days, 91+ days. For synthetic reporting, use trustworthy server-observed receipt chronology only where receipt is a reasonable proxy for completion and no relevant delivery delay/ambiguity is present; label the method. If delayed submission, invalid chronology, tied/ambiguous ordering or offline recovery makes the gap unreliable, flag unknown rather than infer a precise interval. Establish concrete timestamp acceptance rules and tests before live use. Store provenance/method and last qualifying date in the opening profile so an annual rollover or class change does not reset a verified history. When late records arrive, replay affected concept deltas/lag metrics or mark pending recomputation, rather than silently count them in the wrong interval.

Compare matched concept/context where possible; separate familiar from novel family and note difficulty/timing/coverage. Show each interval's evidence count and available marks. These proposed bands are not a universal forgetting curve or psychometric scale; examples in the brief are illustrative.

## Identity and class transitions

Use verified school/cohort-scoped ZipGrade continuity, preserve class-at-attempt and approved effective enrolment periods. Show before/after transition windows of comparable duration, including question counts, accuracy, available marks, matched concept/difficulty/timing context and uncertainty. A transition marker provides context, not proof that a teacher or class caused improvement. Do not merge codes across cohorts without validated mapping, and do not grant historical class access solely because a student's current class changed.

## Teacher dashboard queries and acceptance

Requests scope by authorised cohort/class, student, period, curriculum concept, context and reporting version. Backend returns minimal aggregated records, bounded paginated authorised details, coverage/exclusion counts and snapshot timestamp. UI shows student and class summaries, previous terms/years, delayed retrieval bands, participation, class-change markers and suggested revisit areas. No public leaderboard or automated ability labels, no automatic high-stakes ranking.

Synthetic cases: same code in two cohorts remains separate; verified identity changes classes; unknown identity unresolved; comparison yields +14 percentage points and +50% practice volume from a 62→76%, 80→120 question fixture (equal windows); repeated tags and retries do not inflate attempt totals; unequal context labelled non-comparable; multiple same-session concept questions share the prior gap; timeout and unknown lag excluded correctly; year rollover carries prior last-reviewed time, late arrivals trigger recompute; permission tests prevent cross-class drill-down. Verify projected totals against verified response facts and annual delta, not cumulative snapshot summation.

## Implementation checkpoint (23/12/2026)

Private dashboard v0.2 now counts verified question responses across matching history for each code/class identity, and displays retrieval-category marks separately from participation. Mixed attempt source keys and selection scope are preserved. Legacy release context is unknown; mixed release categories indicate age of teacher-released content, not the gap since the student last retrieved the concept. Do not treat the current breakdown as a forgetting curve or a delayed retrieval metric. Actual personal lag, verified continuity across classes and years, annual deltas/opening profiles and authorised class-history comparisons remain to be built.
