# School-wide access reference — synthetic only

This increment implements the 23/12/2026 multi-subject, shared-library and SSO design decision. Run `node --test tests/school-access.test.cjs` from the repository root.

- Students 10001 and 10002 are fictional. Both take SciL, MthL, PEL, HisL; they split into MusLa/MusLb and TASLa/TASLb. One code and learner key, multiple concurrent subject enrolments; a dated class change within a subject preserves historical attribution.
- The common subject bank is independent of each class's release schedule. Published fixture questions and versioned release rows are now connected to the existing scheduler and retrieval engine in this separate school workspace.
- Staff assignment checks are server-side. Teachers get assigned classes; head teachers get their authorised subject; a permissions administrator does not automatically get student data. Students see only their own history and released sections for enrolled classes. A five-digit code is a linkage key, never a credential.
- Admin changes use a revision precondition and audit entries. Removing an assignment takes effect immediately; disabling staff invalidates previous sessions even after reactivation. Admin provisioning remains outside this interface.
- Verified identity is bound to the issuer and stable subject ID, not an email entered by a browser. `google-identity.cjs` demonstrates the server adapter for Google's official `OAuth2Client.verifyIdToken` (inject a configured client). It checks audience, issuer, verified email, hosted domain, expiry, nonce and one-time consumption. The fake provider in tests is not an authentication service. No real OAuth endpoints, OAuth client credentials or persistent production session ledger are supplied; the local demo uses separate fictional profile cookies.
- `ingestVerified` is a trusted, in-process reference input for already verified fictional receipts, not an HTTP endpoint. It does not verify marking or cryptographic authenticity and must not receive untrusted payloads. Existing cohort processor remains subject-scoped; integration across subject partitions is future work.

## Real DoE integration gate

1. Obtain school/department approval and check which identity and hosting options are permitted. Use institutional ownership, not a personal account, and minimal scopes.
2. On the DoE environment, test a separate domain-restricted, empty Apps Script web app with two consenting approved staff accounts. Verify that the actual active identity is available and differs between accounts; do not log email/token or expose the deploying account's identity as the caller. If active identity is unavailable, deny access; do not infer identity from URL, typed email or effective executing user.
3. If a registered Google OIDC application is approved, configure the actual school/domain, official Google client and HTTPS callback; complete provider flow, state and nonce bound to a server session, atomic consumption, short-lived secure sessions, sign-out and expiry. Confirm issuer/subject registration from approved roster; same domain alone never grants school or class access. Test external, unassigned, revoked and switched accounts. An Apps Script identity probe alone is not proof of this architecture.
4. Keep question authoring/release and private results separated. Do not share the student-results spreadsheet with ordinary teachers; the authorised backend must filter every read/write. If executing as owner, explicitly test verified active identity availability and enforce server-side access. If executing as user, do not grant broad workbook permissions simply to make it work.
5. Integrate approved dated enrolment/staff registry, subject bank/version pins, real scheduler/receipt validator, persistent transactional audit and annual subject partitions. Verify cross-class and cross-subject denial, service-account ownership, retention, backup, privacy and load before any live student records.

References:
- https://developers.google.com/identity/openid-connect/openid-connect
- https://developers.google.com/apps-script/guides/web
- https://developers.google.com/apps-script/reference/base/session
- https://education.nsw.gov.au/policy-library/policies/pd-2024-0481-01

The access-policy reference is not a deployed authentication system or a replacement for the existing staging receiver.

## Local administrator preview

Requires Node.js 22.13+ with `node:sqlite`. From the repository root:

```sh
node teacher/school/server.cjs /tmp/sb3k-school-fictional.sqlite 8770
```

Open http://127.0.0.1:8770 and select the fictional administrator profile. Staff access, class creation, future same-subject transfers and recent audit history now use the access model and a transactional SQLite registry. Switch to a fictional teacher or student to see their scoped class list. Subject-scoped teacher results and student self-history are exposed through the authorised local APIs; no identity-provider API is deployed. The six subject categories and existing staff/student accounts are fixed fictional fixtures. Ordinary staff and students cannot retrieve the administrator register or mutate it, even through direct API requests. A disabled account must sign in again after restoration.

The web server is loopback-only; its selectable identity profiles are intentionally not authentication. Never expose it remotely or use real identities. SQLite saves state and verifies a checksum; optimistic revision and disk comparison reject stale writers, and a server detecting an external change requires restart. This is a single-process reference, not a production concurrent identity/record system. Audit is part of the local registry, not an independently secured audit service. Production still requires approved institutional authentication, secure HTTPS session management, durable identity registry, independent audit, backup/recovery and the student/teacher workflow integration.

Run all three targeted suites with `node --test tests/school-{access,admin,workspace}.test.cjs` when the environment allows loopback sockets. The prior administrator increment passed 13 tests; this increment passed 17 selected tests without binding a socket (the full HTTP socket test could not run in this environment).

## Teacher and student workspace

Switch to an existing fictional teacher. The Library tab lists shared subject banks. Copy the template into a spreadsheet, paste TSV/CSV, validate and explicitly publish. Teachers can copy other teachers' published editions; only the owner can publish a new edition of that bank. Release schedule pins one edition per bank per class; choosing another edition requires explicit replacement of all the previous rows for that bank in that class. Preview is read-only, publishing checks the revision again. Status and continuous inclusion use the existing scheduler. Four illustrative teaching weeks are not an official calendar. Seed questions are original demonstration items, not quality-reviewed curricula. The release selector supports week, fortnight, term, year, all and continuous modes; personal retrieval targets are not yet populated.

Switch to a student to see their classes and choose a revision mode. The backend selects from permitted released banks using the existing continuous retrieval engine, saves the attempt snapshot, hides answers until submission, marks server-side, and stores the fictional result in the same local transaction. Identical retries are idempotent; another account or changed answers are denied. Class progress shows attempts, questions, marks and accuracy by student code, filtered to assigned class. The result rows are basic practice aggregates, not yet connected to the full verified receipt / annual-cohort analytics pipeline.

No GitHub access is required for the demonstrated teacher flow. The original manual paste/import remains as an alternative. The separate registered-source workflow below adds a simulated spreadsheet reader and a reference Google API adapter.

## Registered subject spreadsheet import

Teachers edit questions in a school-approved spreadsheet (Questions tab, exact 12 template headings in A1:L1, at most 500 data rows). In SB3K they select **Read & review spreadsheet**, inspect all questions/answers and validation errors, then **Publish reviewed sheet**. No manual copying. The source-managed bank has a stable ID per subject and any currently authorised teacher of that subject can publish a new immutable edition; ordinary manual bank edits cannot change it. Identical content does not create another edition. Existing class plans keep their pinned versions. The administrator can enable/disable a registered source without removing its already-published editions.

Publishing requires a ten-minute, one-use, session-bound review token. The server rechecks the current grant/source state and latest edition, re-reads the sheet, and compares content digest and source version before publishing. Concurrent reviews for the same old edition cannot both publish. No arbitrary Drive file IDs or URLs are accepted through the browser; the six demo source IDs are fixed fictional entries.

`sheet-sources.cjs` contains a read-only Google adapter for an approved server-side Drive v3 and Sheets v4 client. It checks exact file identity, spreadsheet MIME type, shared drive, immediate parent, non-trashed status, tab name and numeric tab ID; reads only A1:M502 (12 columns plus overflow sentinel, 500 questions plus overflow sentinel), using user-entered/effective cell values to reject formulas/computed cells, and checks Drive metadata version before and after. The template region is bounded; cells beyond the requested sentinel are not read, so real source provisioning should protect the template structure and enforce its range. A review digest covers the normalised questions, not the full workbook.

The deployed school connection is **not** configured: the loopback server intentionally uses simulated Google data, the access reference only accepts the fixed fictional registry, and the Google adapter was unit-tested against mock API responses. Production needs an approved persistent source register, authorised institutional read-only Google client and real permissions, and tests of actual Sheets/Drive responses. Do not share student results with the question-authoring reader.

References: [Sheets spreadsheets.get](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/get), [Drive files.get](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/get).

23 automated tests passed across school access, workspace, Sheets adapter and persistence; one existing socket test could not bind an ephemeral port. Local fixed-port browser preview was available and verified with a fictional Science teacher: read/review three questions and publish edition 1.0. No actual Google files or permissions changed.

## Individual student summaries and longitudinal evidence

In the teacher workspace, Class progress includes current and former class members even with no completed practice. Select **View summary**, or open **Student summaries**, then choose a class, student code and reporting scope. The server checks the selected class and that the student has a dated enrolment there. The default scope is the selected class; the optional subject scope includes only the teacher's currently authorised classes in that subject/cohort. A head teacher with the subject grant can see class transitions across those classes. No other-subject or unauthorised-class evidence, including prior exposure dates, is used in any summary. Administrators have no implicit access.

The summary reports attempts, questions attempted, active practice days, marks-weighted accuracy, date of last practice, recorded annual totals, dated enrolments, class-at-practice totals, recent practice days (last 90 observed days) and version-specific question-bank sections. No evidence is represented by empty counts and null accuracy rather than a failure grade.

Question-level facts are reconstructed only when a server-marked attempt snapshot, its immutable bank edition, submitted choices and aggregate receipt agree. Aggregate-only receipts still count towards effort and overall accuracy but do not supply invented concept or delayed retrieval evidence. The existing cohort `computeDelta` reducer supplies section-specific marks; the workspace currently records calendar dates, not authoritative start/receipt times. Its separate date-only retrieval measure groups by exact bank edition and section, uses a prior distinct observed practice day, and excludes ambiguous multi-attempt days, first observations and intervals with aggregate-only receipts. No same-day order is inferred. Gap bands use 1–7, 8–30, 31–90 and 91+ days, and report question-observation counts/marks, not a prediction of forgetting or a causal teacher-effect measure. Different editions are not automatically equated. These are section-question observations, which may overlap if multi-tagged in future.

The school workspace is still a synthetic 2027-only registry. Annual summaries show years actually represented by its authorised enrolments; no future or inaccessible years are imputed. The separate six-year cohort/archive provider and school workspace are not yet joined into a live longitudinal store. Cross-year verified receipt bridging, approved class/subject/year mappings, archive access grants and real data storage are next.

29 selected automated school access, Sheets, analytics and persistence tests passed, including in-process API checks. The local environment refused the fixed loopback port this turn, so the updated browser interface was not visually verified. A separate fictional preview database with four Science sessions for student 10001 was generated locally; no real records were used.

## Six-year archive bridge (separate read-only demonstration)

The individual subject summary now accepts an optional, server-injected `ArchiveBridge` backed by the existing verified SQLite cohort store. It requires an explicit school/cohort/subject binding, exact roster digest, one-to-one immutable school learner ID ↔ archive learner ID/internal code mapping, approved class-year mapping, and separately dated actor/class-year archive grants. School display codes such as 10001 are not credentials or inferred archive identities. Current school class/subject permissions are checked before the archive is called. Class-only views never request archive data; subject scope requests only explicitly authorised archives. A missing grant on any enrolment of a particular year (even an enrolment without results) withholds that whole year. Reopened/uncommitted years are unavailable. Annual totals and historical class labels are returned only for authorised committed years. Cumulative archive totals/section evidence require every preceding year and class to be authorised and committed. Current visible year totals are combined only when disjoint from archived years; no double counting or zero imputation. Archived retrieval gaps use the verified archive model; the current workspace keeps its date-only measure separate.

`exportSchoolYear` is a trusted **offline** adapter (not an HTTP endpoint). It reconstructs server-marked school item facts, checks both registries' dated enrolments, scope and stable identity/class mappings, constructs a deterministic receipt, and sends up to 1,000 rows in a transactional/idempotent batch. Aggregate-only or inconsistent receipts fail the entire preflight; no question facts are invented. School date-only receipts use a synthetic date anchor and explicitly unknown clock; they do not contribute qualifying timestamp-based lag. Reconciliation and annual close/commit remain separate, explicit provider operations. Production export needs approved records, larger batches/chunk reconciliation, and a cross-year class/subject registry; no automatic real-data migration or archive sharing is provided.

Run a **new, separate** fictional Year 12 preview (does not overwrite earlier local databases):

```sh
node teacher/school/archive-demo.cjs /tmp/sb3k-sixyear-new-demo 8770
```

Select fictional `head-science` → Student summaries → Sci12L → 10001 → **All my authorised classes in this subject** → View student summary. The 2027 record is generated by actual school practice, exported and committed in the existing SQLite provider. 2028–2031 are generated fictional verified archive fixtures; 2032 is a current-year aggregate-only school record. Student 10001 has 146 questions across 16 sessions, 118/146 marks (80.8%). The read-only browser demonstration is not Year 12 question serving; mutating routes are disabled and no school credentials or real records are used. Normal 2027 preview remains unchanged. The source registry supports the bounded fictional years for this demonstration, but live year rollover/subject changes still need approved configuration and end-to-end integration.

36 selected tests passed (school access, workspace, Sheets, analytics, archive and persistence), including export retry/conflict, archive mapping, partial grant, revoked grant, corrections invalidating later years and read-only HTTP handler. The fixed local port was refused this turn, so the new archive browser view was not visually verified; the six-year profile was verified from the durable provider directly. No real Drive or production changes.
