# SB3K — Institutional Storage and Security Architecture

**24/12/2026 | Proposed implementation standard**

## Purpose and scope

Extension to the 2027 design brief, agreed 24/12/2026. Preserve the public SciSims/SB3K interface and teacher-friendly authoring while keeping restricted content and all student records inside an approved institutional environment. This is a proposed architecture, not a deployed or approved service.

## Architecture and trust boundaries

GitHub Pages hosts only the public application shell, non-sensitive code and approved public assets. It does not authenticate or protect private records. Use school-approved Google SSO (or a permitted institutional identity pathway) and a trusted backend to validate identity, establish a secure session and enforce authorisation on every private request. Never ship credentials, tokens, answer keys for restricted material, rosters or results in public repositories or URLs.

## Institutional storage

Separate three access zones: (1) faculty-editable, teacher-only source question banks and unpublished resources; (2) approved student-readable worksheets, module books, released resources and practice content, exposed through authorised delivery or institutionally approved read-only links; (3) restricted results, identity mapping, staff grants, audit and archive records. Prefer school-owned shared drives where available, with separate membership or limited-access folders; use separate drives where necessary to prevent inherited access. Ordinary teachers need not open results workbooks. Only the backend may query the master data and return scoped summaries. Do not assume a shared folder itself makes a system secure.

## Staff authorisation and student identity

Use verified institutional accounts and an approved private registry for dated subject/class assignments. Teachers see their assigned classes; Heads of Faculty see explicitly granted faculty scope; administrators manage grants without implicit student-result access. Revoke and expire access server-side. Five-digit student codes identify learning records but never authenticate or authorise private history. Bind codes to a verified identity by an approved method.

## 07/01/2027 SSO gate

On the work device from home, use an approved empty restricted identity probe, no real student data. Verify actual caller identity versus deploying identity, no identity means denial, and no token leakage. When a second consenting account is available, verify differentiation, unassigned and revoked access denial. If remote access or approval is unavailable, defer until school access; never relax sharing or bypass restrictions. Confirm Google/DoE permits the application before any real-data pilot.

## Acceptance criteria

Direct unauthorised requests fail closed; teacher cannot obtain another class or private sheet/source links; source editions remain immutable and release-controlled; student-readable content excludes unpublished/teacher-only assets; revoked access stops; export scope is enforced server-side. Validate institutional ownership, retention, backup, deletion, incident response, logging and approved storage before production. Existing synthetic-only draft and production settings remain untouched.

## References

[GitHub Pages visibility](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site) | [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect) | [Google shared drive access](https://support.google.com/a/users/answer/12380484) | [NSW DoE technology use procedures](https://education.nsw.gov.au/policy-library/policies/pd-2024-0481-01)
