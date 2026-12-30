# Continuous Retrieval Specification — v2.0
**22/12/2026 · Existing teacher preview plus integration requirements**

## Selection contract

Separate content scope from practice style. The existing release model and pure selection engine in teacher/scheduler/scheduler.js and retrieval.js supply a synthetic preview. They do not publish or enforce private content access. Production-style delivery must recompute/verify eligibility from an approved, immutable schedule and question catalogue at start. Student sees eligible content only.

Required class/calendar fields: authorised group, curriculum context, calendar timezone (initial Australia/Sydney), unique calendar year/term/week dates, bank/version, subsection/concept, effective release date, scheduled/manual release/held/archived, continuous inclusion and schedule revision. Validate overlaps, duplicate keys, missing/unknown tags, version mismatch and dates. Manual release uses explicit effective date; hold/archive excludes future starts without erasing history. Question with multiple fine-grained tags requires every relevant tag released; latest effective release is age origin. Untagged/retired/disabled items excluded. Fine bank-local tags precede broad canonical tags, with explicit mappings.

Scope options (existing preview semantics):

| Scope | Eligibility |
| --- | --- |
| Continuous | Only released questions whose relevant rows permit continuous retrieval |
| This week | Release dates inside current configured teaching week |
| Fortnight | Current and previous configured teaching week; may span a break |
| Term | Release dates from first to last configured week in current term |
| Year | Release calendar year equal to selected year/date |
| Everything released | All released questions in authorised scope |
| Topic | Released questions matching selected bank/version and fine tag |

Outside a configured teaching week, week/fortnight/term are empty; continuous mode treats available content as older. Explain this behaviour and holiday gaps, never silently widen explicit scope. Scope is distinct from mixed/easy/standard/hard/progressive difficulty and quick/timed/recommended/spaced practice styles. Existing fixed assignments are pinned and remain unaffected. Prototype currently supports mixed/individual difficulty, 10/20/all in preview; student integration must explicitly support or disable incompatible options.

## Weighting and sampling

For continuous sampled practice only, defaults: current week 50%, earlier current term 25%, older released learning 15%, personal targets 10%. Teacher can change nonnegative whole-percent weights totalling 100; zero excludes that category, not a question that also qualifies for a positively weighted category. Teacher weights currently preview-only; plan version must carry approved defaults/overrides when publishing.

Allocate whole counts via largest remainder, deterministic ties in documented category order. Reserve personal slots first because they may overlap age categories; each question fills exactly one slot. Prefer varied normalised question families across all pools, topic coverage and lower exposure where usable data exists. Numeric-normalised family heuristic is not semantic duplicate detection. Redistribute unavailable slots proportionally among positive-weight eligible categories, prioritising unused families; allow repetition of families where necessary but not duplicate composite question selection. If all positive categories exhaust, report shortfall; no unreleased filler. All eligible ignores weighting and still applies scope/difficulty/continuous eligibility.

Personal targets use a verified concept/bank mapping, optional local opt-in evidence where supported or authorised backend summarised evidence in a future version. No usable history → remove personal allocation and redistribute. A target cannot add content outside eligible scope. Never expose past marks in public UI merely because someone guessed a code.

## Attempt snapshot

At start, pin attempt/schedule/catalogue version, class, date/scope, exact ordered composite source items and per-item allocation/release context, requested/actual weights/counts, marking rules, feedback, timer/difficulty and valid identity context. Keep immutable across refresh/resume and delivery retries. A schedule or bank edit affects future attempts only; security takedown may explicitly stop an invalid attempt without silently replacing questions. Interleave selected items, not blocks of category labels, and minimise distractions in student mode. Record actual allocations; don't imply that approximate weights were achieved if sparse pools differ.

## Acceptance criteria

- 20 eligible items across 3+ banks: 10/5/3/2 when pools permit; without history 11/6/3/0 with adequate age groups. Test rounding, all-eligible, zero-weight categories, family duplicates, sparse scopes, release holds/versions, calendar boundaries and no-history fallback. Confirm requested and actual counts agree with selected snapshot.
- Cross-bank duplicate local IDs resolved; no repeated composite item, authorised eligibility rechecked, class-specific pacing works. Teacher preview uses fictional groups and no submissions.
- Student E2E supports selected scope and style; refresh/retry preserves snapshots. No mixed posting without explicit capability; no fixed-assignment regression. Marking, timing, feedback and accessibility remain intact.
- Route every mixed result through [Data contract](DATA-CONTRACT.md), not an ordinary single-bank fake ID.
