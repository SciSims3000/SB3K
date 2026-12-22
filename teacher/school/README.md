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

No GitHub access is required for the demonstrated teacher flow. This is a local paste/import approach, not a Google Drive spreadsheet connector. The browser interface is new source; this turn's environment prohibited binding a loopback port, so browser rendering could not be rechecked. In-process HTTP-handler tests cover authorisation, origin checks, publishing and marking, but are not a replacement for live browser/HTTP testing.
