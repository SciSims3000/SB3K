# Receiver 0.3.13 / client 0.4.11 — shortened intake candidate

**Not cleared for production.** The 0.3.12 live queue test passed recovery and integrity but failed the first-attempt gate at 10. The new candidate moves immutable legacy receipt lookup and schema checks before the script lock; checks the entire session ID column inside the lock; appends the queue row and flushes before acknowledgement. The worker stays separate. Older synchronous writers must remain disabled. The intake lock wait is bounded at 12 seconds, with an explicit retryable INTAKE_BUSY response. Non-identifying wait/critical-section times are logged for successful appends. The client now makes up to five automatic retries using broader bounded jitter (3–9, 6–18, 12–36, 24–72, 30–90 seconds) and resends the identical packet; manual retry is retained. Protocol 2 and the existing queue schema remain compatible.

Local in-memory suite: **43 passing** including simulated initial contention affecting 30 independent instances of the actual quiz client, with automatic recovery of all identical packets and exactly one report per session, busy lock ownership, and append grid boundary. This is simulated contention, not a Google concurrent test. Google Sheets append/lock reference: https://developers.google.com/apps-script/reference/spreadsheet/sheet#appendRow(Object) and https://developers.google.com/apps-script/reference/lock/lock. Live concurrency and grid-boundary behaviour have not yet been verified.

Staging upgrade: keep endpoint owner-only, confirm all existing queue entries DONE, replace Code.gs, run setupQueueWorker (existing owner trigger must be reused, not duplicated), then processSubmissionQueue to refresh version-bound heartbeat. Deploy a new private version. Use synthetic 1/5/10/30 progressive browser gates, log initial acceptance independently of automatic retry recovery, and verify report integrity and raw-packet clearing. Do not treat retry success alone as a first-attempt pass; stop escalation when a controlled gate fails. Restore owner-only access and remove any temporary test harness. Production unchanged.

Private staging deployment completed 21/12/2026: exact Code.gs verified after paste, setup and manual worker refresh completed, one owner minute trigger retained. Deployment version 4; authenticated GET confirmed v0.3.13, protocol 2, staging, configured=true and queueReady=true. One scheduled execution failed during the code/version registration transition (logs unavailable; cause unconfirmed); the subsequent scheduled execution completed. Owner-only access retained. Live POST and automatic-retry concurrency tests are still outstanding.

---

# Receiver 0.3.12 / client 0.4.10 — queued intake staging gate

**Not cleared for production.** The earlier 0.3.11 concurrent browser test failed the first-attempt gate, despite recovering every result. The queued candidate changes acknowledgement semantics: protocol 2, `saved: true` and `queueAccepted: true` mean the full digest-checked packet has been durably flushed to the Submission Queue; `reportingPending: true` means detailed reporting is not yet complete. Identical retries return the same durable acceptance; mismatched digests are rejected. The client labels queued results "Results received" and retains unsent packets while making up to four automatic jittered retries (manual retry remains available). Protocol 1 receivers remain supported by this client.

## Staging setup for the queue candidate

1. Confirm this is the separate synthetic-only staging project, with the existing staging spreadsheet ID and environment properties; keep the web app private. Save the new `Code.gs`.
2. In the editor, run `setupQueueWorker` **as the existing script/spreadsheet owner only**. It creates a private Submission Queue tab and registers exactly one owner time-driven trigger scheduled every minute. Review any new Apps Script trigger-management authorization. Do not create duplicate triggers from other accounts. Do not sort, delete rows in, or edit this queue.
3. Run `processSubmissionQueue` once in the editor; confirm the worker runs without errors and the trigger exists. The queue health flag is false until a registered worker has run, and false after a heartbeat becomes more than five minutes old. This is an intake gate, not proof all pending reports have completed.
4. Deploy a new version of the **staging** receiver only, retaining owner-only access. Verify health version 0.3.12, protocol 2, environment staging, configured true and queueReady true before synthetic submissions.
5. Temporarily enable anonymous staging access only for a controlled live test. Test one synthetic submission first, check queued receipt and eventual DONE report rows; then run bounded 5/10/30-student bursts. Verify all individual session counts across the queue, submission, curriculum, response and receipt tabs. Verify identical retries and recovery from partial writes. Restore private access after testing.
6. **Operational controls:** The worker uses a separate owner user lock to prevent concurrent report writers; intake uses a short script lock. The worker processes a maximum 20 packets and starts no new packet after 45 seconds of processing, then resumes on the next tick. Pending packets are retained on failures; inspect their Attempts/Last Error fields and Apps Script execution logs. Completed queue entries retain only session ID, digest, state, timestamps and attempts, and clear raw packet chunks after reports flush. Unfinished raw packets contain student details, so a retention and privacy plan plus operator monitoring must be approved before any real data. Do not run older synchronous deployments or direct legacy writers against the same sheet while the new worker is active.
7. Rollback: first stop intake and ensure queued entries are processed or preserved for recovery; then remove only the registered staging worker trigger if retiring it. Never delete pending rows, clear their packets or silently downgrade a queued acceptance into a lost result.

Local in-memory tests: **40 passing**. Coverage includes 30 distinct enqueued sessions drained in bounded batches (not a live load test), interrupted report processing, identical and conflicting retries, stale heartbeat, missing/mismatched trigger, queue write/uncertain flush failure, packet digest tampering, Unicode chunking, legacy receipts, queue-aware browser status/reload, protocol compatibility and bounded retries. The actual trigger schedule, latency, readback and concurrency remain unverified until the live staging gate is run. Production remains unchanged.

---

## Historical receiver 0.3.11 / client 0.4.9 evidence

# Receiver 0.3.11 — staging gate

Run from the repository root: `node --test tests/receiver.test.cjs`.

The 26-test suite uses in-memory Apps Script, Sheets and browser doubles, synthetic identities, and all seven existing activity JSONs. It also exercises the production quiz client with intercepted fetch calls, including lost acknowledgements, unavailable protocol and reopening a pending homework result. Fresh sheets expand to fit the 32-column submission schema without overwriting existing data. It does not contact Google or write any student data.

The receiver validates internal result consistency, bounds request size, and records a SHA-256 digest in a new Submission Receipts tab before appending report rows. Identical retries can resume interrupted writes. A different packet using a reserved session is rejected. Older rows written before this change have no trusted digest; do not infer that legacy submissions have been authenticated.

This is not authentication or server-authoritative grading: a client can construct a self-consistent false packet. Do not use these results for high-stakes marking. Before production, establish teacher/class authorisation, data retention and access controls; verify the actual Apps Script deployment, redirects/CORS and acknowledgement, duplicate retry and interrupted-write behaviour using a separate synthetic-only spreadsheet. Load test gradually with concurrent synthetic submissions and verify counts in all four tabs. Test browser recovery and school-managed Windows devices. The live production client and endpoint remain unchanged.

## Isolated deployment checklist

1. Create a new blank private spreadsheet named SB3K STAGING — synthetic only. Do not reuse or modify the production sheet.
2. Open Extensions > Apps Script, replace the default code with this branch's `Code.gs`, set script properties `SB3K_SPREADSHEET_ID` to the new staging sheet's ID and `SB3K_ENVIRONMENT` to `staging`. Deploy a separate web app with the minimum access necessary. Google requires spreadsheet access for `openById`; a web app does not have an active spreadsheet. The code will only open the configured target. Do not change the production deployment.
3. Open the staging `/exec` URL and confirm `version: 0.3.11` and `submissionProtocol: 1`, `environment: staging` and `configured: true`.
4. Locally serve this branch and replace `RESULTS_ENDPOINT` in the local test copy of `script.js` with the staging URL. Do not commit this endpoint or use a public production build for the test.
5. Complete an activity using class `TEST` and a name beginning `Synthetic` (or the reserved homework-only ID `00000` without a name) and then check all four tabs: Submissions, Curriculum Results, Question Responses, and Submission Receipts. Compare totals to the displayed result. Test same-session retries, lost acknowledgement and browser recovery; no duplicate rows should appear.
6. Only after the isolated deployment and school-managed browser tests pass, decide whether to promote. Actual student data must remain excluded until authorisation, access controls and retention are established.

Live staging editor test: identical synthetic submissions successfully created one summary, one response and one receipt; the 32-column header expanded correctly. Google Sheets coerced the test ID `00000` to 0. Receiver 0.3.11 sets new identity and answer ranges to plain text before writing. Repeat the test with a new session and confirm the ID and numeric-looking answers remain text before promotion.

## Live browser staging evidence — 21/12/2026

- Receiver 0.3.11 deployed separately to the private synthetic-only staging spreadsheet; health check confirmed protocol 1 and staging configuration.
- Direct editor test: identical retry acknowledged; conflicting same-session packet rejected. Fresh text-formatted cells preserved synthetic ID `00000` and answer `00001` exactly.
- Temporary isolated GitHub Pages test used v0.4.9 branch client, bundled demo activity/CSS, isolated storage keys, fixed synthetic identity and staging-only health guard. Receiver URL supplied at runtime via fragment, not committed. Ten-question 7.1 quiz completed (3/10, 30%, five curriculum categories). With receiver private, the client displayed “Results not yet confirmed”, retained the packet and enabled retry. After temporarily enabling anonymous access, retry of that same session returned “Results sent”. Reload retained the confirmed result.
- Sheet readback after reload: exactly one summary (3/10, 30%, 10 attempted), five curriculum rows, ten response rows, and one matching digest receipt. No duplicates observed. Both production quiz and production receiver unchanged.
- Restored and verified owner-only staging access. Temporary test page removed from main (cleanup commit `6d3376cc8d721f7c619f6aeeb93494f559154b6d`; Pages propagation asynchronous).
- Still outstanding: school-managed Windows browser tests, concurrent-load/interrupted-write testing against Google Sheets, authorisation and approved data retention/access arrangements before use with real students. This test used synthetic data only and is not a production release approval.

## Concurrent staging gate — 21/12/2026

- Live, bounded GitHub Pages POST harness modelled concurrent completion of the ten-question demo quiz (five curriculum tags) using five distinct synthetic TEST names and one preflight GET, matching the browser's 20-second POST timeout. It did not simulate separate devices or simultaneous client GETs. Staging receiver v0.3.11 only; production untouched. The endpoint was supplied in-session, not committed.
- Initial five-request concurrent burst: **2/5 acknowledged** (11.081 s, 19.211 s); three receiver rejections (11.598 s, 11.671 s, 12.176 s). Total elapsed 19.212 s. Escalation to 10 and 30 deliberately stopped at the first failed burst.
- Three unchanged packets were retried sequentially: all acknowledged (8.208 s, 9.168 s, 6.401 s). An identical already-confirmed packet was acknowledged again (5.834 s).
- Verified actual staging sheet: 5 distinct summaries, 25 unique curriculum rows, 50 unique response rows, 5 receipt rows; each session had exactly 1/5/10/1, respectively. No duplicates or missing details after retry. All 26 local automated tests passed.
- Restored owner-only access; verified after reloading the Apps Script editor. Temporary harness removed from main (`b23e30c0b649f9120ffe876324c5ea551faedaf4`); Pages propagation asynchronous.
- **Gate FAIL for concurrent first-attempt submissions; integrity/retry PASS.** The timings are consistent with the 10-second global lock wait and lengthy synchronous Sheets writes; the receiver's generic error does not identify the exact failure. Do not promote the receiver for an entire classroom yet. Next: reduce synchronous critical-section work and design durable intake/queued reporting with explicit acknowledgement semantics, bounded automatic retries with jitter, and progressive synthetic 5/10/30-concurrency acceptance tests. Do not treat retry alone as evidence of classroom readiness.


## Live queue staging gate — 21/12/2026

- Separate staging receiver v0.3.12, deployment version 3, configured protocol 2 and queueReady true. Exactly one owner-controlled minute trigger installed; manual setup and worker run successful. Live trigger processed the synthetic packets without manual intervention.
- Temporary isolated GitHub Pages harness sent ten responses and five curriculum tags per synthetic TEST session, one health GET per burst, 20-second POST timeout. Endpoint supplied in-session via fragment; not committed. No real student data, no change to production quiz or receiver.
- Single submission: **1/1 queued** (4.159 s), then DONE automatically; one summary, five curriculum results, ten responses and one receipt verified before scaling.
- Five concurrent: **5/5 first-attempt queued**, 3.012–10.119 s, improving on 0.3.11's 2/5. Ten concurrent: **7/10 first-attempt queued**, 2.635–12.031 s for acknowledgements; three rejected around 11.5–11.7 s. Stopped escalation at this gate; 30 not attempted. Rejection timing is consistent with intake lock contention but does not establish the exact cause.
- All three unchanged packets recovered on sequential retry (2.672, 3.207, 3.866 s); identical completed-packet retry returned ACK COMPLETE (2.497 s). **16/16 distinct sessions acknowledged**.
- Actual spreadsheet readback: 16 DONE queue entries, each processed exactly once with no Last Error; 16 summaries, 80 unique curriculum rows, 160 unique question responses and 16 matching digest receipts. Every session has exactly 1/5/10/1 report rows. Raw queue chunks cleared on completion. Queue-to-DONE elapsed 35–81 seconds.
- Owner-only web app access restored and verified after reloading. The recurring staging worker remains installed. Temporary test harness deleted from main (cleanup `2cebbeadc6e1248296ba4786ecad8fef329d9bca`); GitHub Pages deletion propagates asynchronously.
- **First-attempt concurrency gate FAIL at 10; recovery, worker and integrity PASS.** Next investigate shortening intake critical section / retry semantics and validate using the actual branch client's automatic jittered retries under bounded load. Do not promote to production. This browser harness does not represent separate school-managed devices; Windows/browser recovery, classroom scale, authorisation and student-data governance remain outstanding.
