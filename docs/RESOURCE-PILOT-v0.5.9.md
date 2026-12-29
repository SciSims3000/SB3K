# SB3K — targeted resource pilot v0.5.9

30/12/2026 | Synthetic preview only, not a production release.

## Try the pilot

Open the staging branch's student page with `?preview=continuous`. Enter any fictional code from 00000 to 00099 (class TEST), select **Start the 7.1 resource pilot**, then Start Activity. The pilot selects two questions from each of six eligible concepts (12 when all are released). The normal scope, difficulty and count controls are disabled for this focused pilot; deselect it for ordinary mixed retrieval. The normal mixed-preview results also support resource suggestions when matching evidence exists.

To see the difference between lunar phases and eclipses, answer both questions in each of those concepts incorrectly; the two resource links should be different. A recommendation requires at least two distinct, answered, missed questions in a reviewed concept and accuracy below 75%. At most three suggestions are displayed. This is a conservative prototype rule, not a validated diagnostic or mastery threshold. Zero attempts, one error, timeouts, duplicate responses, stale versions and other banks do not create recommendations. The engine recomputes correctness from the pinned question and answer.

## Resource linkage

Six fine-grained concept groups, five release units (7.1.1, 7.1.6, 7.1.7, 7.1.8 and 7.1.19), 26 explicitly reviewed source-question IDs from year7-universe-revision v1.2. The original banks, framework tags and question IDs are unchanged. There is a separate synthetic unit-release gate in addition to existing scheduler eligibility. Moonlight/phases and eclipses route separately. This is a partial concept map; other 7.1 concepts and other modules intentionally have no resource mapping yet.

Each suggestion provides a V2 module-book section/page reference and a public SciSims candidate with a task. The school workbook master, teacher notes, private resource catalogue, assessment material, private Drive URLs and student records are not included. Teachers must distribute only approved student copies and independently verify live links, resource rights, accessibility and student suitability.

Follow-up questions come from the same pinned concept, are currently eligible, and exclude all already displayed stem families. Up to five fresh items are offered, usually one to four in this small bank. No unseen items is an explicit state. The short check runs in memory, gives feedback, and does not modify the original score or submit/report/persist a new result. Later scheduled personal-target integration, teacher resource approval/override and authorised longitudinal storage remain separate future work.

## Verification and boundaries

Run `node --test tests/resource-recommendations.test.js`. Seventeen focused cases passed using the actual three pinned banks and existing scheduler/preview modules, including DOM-contract click tests. Script syntax checked. Browser smoke test could not launch Chromium in the available executor, and the separate browser could not reach the local server. A complete repository clone was unavailable; the full existing regression suite and real browser/DoE network tests remain required. No receiver, production path, student data, or permissions changed.

Next: confirm the student flow in a live staging browser, then add consented, identity-scoped retry evidence and personal targets to continual retrieval (without treating a link click as learning evidence).
