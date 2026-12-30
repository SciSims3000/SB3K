# SB3K — SSO and reporting verification gate

Prepared 30/12/2026 for the planned 07/01/2027 school-device session.
Draft only. Use consenting approved staff accounts and fictional records. School/department approval and permitted hosting/identity choices must be confirmed before real data. No passwords handled by SB3K; the actual provider authentication flow remains independently approved and tested.

## Before connecting data

- Keep GitHub-hosted student code/public examples separate from private results; no real records or OAuth secrets in the repository.
- Verify whether the institution permits an Apps Script domain-restricted identity probe and/or registered Google OIDC app. A probe tests identity availability, not class authorisation. Existing owner-only private receiver/reporting deployment stays restricted.
- If approved, configure the chosen server-side authentication approach and exact institutional account registry; do not require ordinary staff to access the result workbook. Use the existing school reference's issuer/subject and dated class/subject grants as the access contract. The local selectable profiles are NOT SSO.
- With the approved identity provider, verify two staff can sign in separately and the backend obtains the actual caller identity, not the owner's inferred identity. Missing, external/unassigned or unverified identity must fail closed. Confirm expiry, sign-out, revocation and permissions without recording passwords or tokens.

## Synthetic permission matrix

| Test identity | Requested report | Expected |
| --- | --- | --- |
| Science class teacher | Own assigned class | Only that roster and verified evidence |
| Science class teacher | Music or another unassigned class | Denied |
| Authorised Science head teacher | Assigned subject class | Permitted, separate class scope |
| Permissions administrator with no teaching grant | Student results | Denied |
| Student / unknown / signed-out account | Teacher results | Denied |
| Disabled / expired / revoked teacher | Formerly allowed class | Denied on next request |
| Teacher of newly transferred student | Current class | Only evidence attributed to this class |
| Former class teacher | Former class | Historical class evidence only, not actionable due totals |
| Any requester | Spoofed teacher identity or supplied result payload | Denied |

## Verify and record

1. Check successful and denied requests at the server even when the interface is bypassed.
2. Confirm no student browser history, raw answers, tokens or unrelated classes are forwarded to the retrieval report; test no-store responses and sign-out/switching.
3. Use fictional practice with a known two-question gap, a later due check, repeated and missing evidence, and zero returns. Confirm effort, initial gap, delayed recall and uncertainty are distinct. Also complete a server-issued same-day follow-up on fresh question IDs; verify it remains separate from delayed recall, and that it is denied after release hold or a changed receipt. Confirm no fresh questions produces no intervention. Verify the offline SQLite annual archive can carry parent-bound follow-up evidence separately; the v0.6.5 generated Sheets runtime now passes simulated optional-field recovery and reporting tests. v0.6.6 adds simulated school-to-Sheets annual manifest transfer, interruption recovery and reconciliation. Verify actual provider operation, source completeness, capacity, correction workflow and live SSO separately.
4. Verify approved Google Sheets/Drive adapter, class/year enrolment mapping, access isolation, retention, audit, backup, network reliability and throughput before any live records.
   See [whole-school capacity gate](COHORT-CAPACITY-2026-12-30.md): offline capacity modelling identifies the current manifest/route limits and synchronous write path as blockers. No live capacity gate passed.
5. Keep the branch in draft if any check fails or institutional policy blocks the identity flow. No permission broadening or real deployment as a workaround.

References: existing [school access reference](../teacher/school/README.md); [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect); [Apps Script web apps](https://developers.google.com/apps-script/guides/web); [Apps Script Session](https://developers.google.com/apps-script/reference/base/session).
