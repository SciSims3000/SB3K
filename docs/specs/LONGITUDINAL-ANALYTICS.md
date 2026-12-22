# Longitudinal Analytics Specification — v2.0
**23/12/2026 · Synthetic implementation increment; cross-year reference model**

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


## Delayed retrieval prototype v0.3 (23/12/2026)

The private dashboard now computes an observed gap using receiver-verified mixed-bank, untimed MCQ practice only. It deliberately scopes concept identity to (class at attempt, five-digit code, source bank ID, bank version, curriculum ID and label). This prevents merging unapproved cross-bank concepts, editions, class changes or reused codes. Single-bank questions have no eligible mixed provenance for this increment and are excluded from lag (their normal scores and participation remain). Only answered responses contribute; timeouts are not encounters.

The owner-only projector reads queue columns A:D (session, digest, state, receipt timestamp) and the summary's optional client start, completion and duration. It checks exact queue/report receipt agreement, canonical ISO timestamps, start ≤ completion ≤ receipt, duration rounded to seconds consistent with those client times, at most four hours elapsed, and receipt within five minutes of claimed completion. These conservative prototype bounds are engineering assumptions, not educational thresholds. The raw client times/duration and digest are stripped; only the derived clock status and, for eligible records, start and server-receipt ISO timestamps reach the browser. Serial receipt conversions retain milliseconds. No new authorisation scope is added. Claims are not authenticated completion times.

Group each attempt's responses for a source-version/identity/concept; evaluate all against the previous completed encounter before advancing state. Sydney calendar dates of server receipt define same day, 1–7, 8–30, 31–90 and 91+ days. A first encounter is explicitly unknown. Any unverified/delayed clock, overlapping attempt or tied receipt makes that affected concept timeline conservatively unorderable, rather than silently skipping evidence; unrelated histories remain usable. Late-loaded promptly received records are re-sorted and recalculated on refresh. No inference about study outside SB3K is possible.

Compute lag against all authorised matching-identity history, even if a prior practice scope is not selected; report only current observations within the active activity/class/mode/scope filters, irrespective of Latest/All. For each band, show weighted marks, count of concept-linked responses, distinct attempts, same/different difficulty (relative to the immediately prior concept attempt) and seen item/normalised stem versus different stem or unknown stem. The stem heuristic normalises whitespace and numeric quantities; it is not semantic similarity or proof of transfer. A question tagged to two concepts contributes once to each relevant concept, but unique question counts are deduplicated by session and ordinal. Student details include per-concept/source-bank bands; empty results are not zero scores, small denominators are labelled limited. This is not an individual forgetting curve, mastery estimate or causal comparison.

The model is read-only and tested on synthetic receipts, including same-session questions, Sydney date boundaries and daylight saving, scope-hidden priors, cross-class/source/version isolation, same/different stems, missing/late/overlapping clocks, timeouts and replay of late-loaded records. 288 tests pass. Persisted last qualifying dates, approved concept/identity continuity, year rollover, authenticated publication and live school verification are outstanding.

## Offline cross-year checkpoint — 23/12/2026

The [cohort reference model](../../teacher/cohort/README.md) preserves annual participation and weighted marks, class-at-attempt totals, source-version concept totals and prior qualifying retrieval chronology across year boundaries. It resolves fictional approved dated enrolments and requires explicit historical scope grants for cumulative summaries. Ambiguous chronology flags the affected timeline and blocks subsequent lag classification; prior observed counts remain flagged. The model uses receipt proxies, does not implement approved cross-edition equivalence or matched difficulty/family comparisons, and now exposes an offline read-only teacher dashboard. A trusted-side fixture adapter is tested against mixed receiver report rows after private projection; real receiver and persistent storage connections remain pending.
