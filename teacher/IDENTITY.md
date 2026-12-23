# Code-only identity contract — staging 0.4.12 / receiver 0.3.16

All new practice and homework attempts must supply a five-character ASCII decimal string and a class code. Codes such as `00001` are preserved as text and never coerced to a number. The name entry and name-based identity fallback are removed. The submission schema retains the historical `name` property as an empty string for compatibility; no names are collected in new attempts. The identifier is not an authentication credential.

In the isolated staging environment, only the class `TEST` and reserved fictional codes `00000` through `00099` are permitted. The public demo class manager uses separate fictional offline classes. Real student codes and class details must not be used in staging. The student UI, server validation, teacher assignment tool, editor defaults, all seven existing activity definitions, and teacher reports now use the code-only contract. Activity versions and all 506 questions are unchanged. Teacher reporting excludes invalid/legacy name-only identities from tracked completion; historical valid-code synthetic results can be read without exposing names. The old sheet columns and historical records are not deleted.

## Coordinated staging cutover and outstanding gates

1. Reconcile pending browser submissions from the older client and drain the existing synthetic staging queue first. Preserve historical receipts and workbook data. The receiver retains historical validation for already accepted immutable queue packets and exact digest-matched retries, not new submissions. A new or changed session must satisfy the strict code-only policy.
2. Update the staging receiver code only. Run its queue worker setup under the existing owner and confirm health returns `version: 0.3.16`, `submissionProtocol: 2`, `identityProtocol: five-digit-v1`, `environment: staging`, and `queueReady: true`. Never change production receiver access or configuration for this test.
3. Deploy the staging student player with the reviewed staging receiver URL in the deployed copy of `staging-config.js`. The committed config is intentionally empty. The new player refuses to POST unless the configured Apps Script receiver is ready, explicitly staging, and advertises this identity contract. Old local recovery keys are not reused; finish or reconcile old pending attempts before switching. Never add a production URL to the staging config.
4. Update the separate owner-only private reporting project with the reviewed Code.gs and generated Dashboard.html. Verify the new code-only reporting and original security gates; no real data.
5. Test both modes, rejected codes, first and repeat submissions, leading-zero persistence, assignment links and code-only completion with synthetic data on a school-compatible device before considering production promotion.

Five-digit codes identify a record but do not prove who entered it. Production rollout still requires validated class enrolment, approved access controls, retention, and school-device testing. No production deployment or data migration is authorised by these repository changes.


## Staging evidence — 21/12/2026

- The owner-only receiver and private teacher reporting dashboard were updated in Apps Script. Receiver v0.3.16 returned staging, submission protocol 2, identity protocol five-digit-v1 and a ready queue. Access was not broadened; production was not changed.
- An editor-run synthetic trial sent 30 code-only homework packets (00001–00030, TEST) to the actual staging receiver. All 30 were acknowledged and reported; the identical retry was accepted once, a four-digit code was refused, the queue drained and the dashboard showed 23/30 available marks.
- The trial exposed numeric coercion of Activity Version by Sheets. Receiver v0.3.16 formats Activity Version as text in all three reporting sheets. A fresh two-code regression preserved version 1.0 exactly and the private dashboard matched two completed codes and one outstanding code in its fictional sample roster (67% completion), with no queued or unmatched reports. The original trial and prior synthetic history were preserved; numeric legacy versions cannot be assumed to mean 1.0.
- Automated tests now include Sheets-like decimal coercion plus an integrated assignment link → real player logic (simulated DOM and network) → receiver queue → private report projection → class roster reconciliation. They distinguish pending, practice and other-version results from verified homework completion.

### Not yet verified (release blockers)

- A separately hosted staging player, configured only with the staging endpoint, must be tested from an authorised school-managed device. Verify HTTPS routing, authentication/access, CORS/network behaviour and actual browser results. Do not commit a deployment URL or enable a public receiver as a workaround.
- Generate a TEST homework link, use only fictional IDs 00000–00099, and submit through the student interface. Verify practice and homework, correct class and exact quiz version, refresh/retry recovery, and a pending-to-completed transition. Confirm the dashboard's roster and expected marks.
- Run a concurrent 30-client browser test on the approved school network; measure acknowledged submissions, duplicate receipts, queue drainage and reconciled report counts. The live editor-run trial and simulated contention tests are not evidence of concurrent browser access.
- Resolve the approved authentication, class enrolment, data access and retention requirements before using real student codes. Keep the draft release and production unchanged until these gates pass.

Run the full offline suite from the repository root: `node --test tests/*.test.cjs`.

## Offline cohort continuity — 23/12/2026

The [synthetic cohort model](cohort/README.md) tests stable internal learner IDs resolved from approved effective-dated five-digit code, year, school/cohort/subject and class. It handles class changes and later code reuse without merging distinct learners. Its separate fictional 9xxxx codes are reserved for offline fixtures only, not accepted staging submissions. This is not authentication or school approval; real roster and historical access policies remain pending.
