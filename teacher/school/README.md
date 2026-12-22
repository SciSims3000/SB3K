# School-wide access reference — synthetic only

This increment implements the 23/12/2026 multi-subject, shared-library and SSO design decision. Run `node --test tests/school-access.test.cjs` from the repository root.

- Students 10001 and 10002 are fictional. Both take SciL, MthL, PEL, HisL; they split into MusLa/MusLb and TASLa/TASLb. One code and learner key, multiple concurrent subject enrolments; a dated class change within a subject preserves historical attribution.
- The common subject bank is independent of each class's release schedule. The reference stores metadata and release rows, not full question bodies, and is not yet connected to the real scheduler or player.
- Staff assignment checks are server-side. Teachers get assigned classes; head teachers get their authorised subject; a permissions administrator does not automatically get student data. Students see only their own history and released sections for enrolled classes. A five-digit code is a linkage key, never a credential.
- Admin changes use a revision precondition and audit entries. Removing an assignment takes effect immediately; disabling staff invalidates previous sessions even after reactivation. Admin provisioning remains outside this interface.
- Verified identity is bound to the issuer and stable subject ID, not an email entered by a browser. `google-identity.cjs` demonstrates the server adapter for Google's official `OAuth2Client.verifyIdToken` (inject a configured client). It checks audience, issuer, verified email, hosted domain, expiry, nonce and one-time consumption. The fake provider in tests is not an authentication service. No HTTP routes, login cookies, OAuth client credentials, browser login or persistent session ledger are supplied.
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

This is an offline, in-memory access-policy reference, not a deployed authentication system or a replacement for the existing staging receiver.
