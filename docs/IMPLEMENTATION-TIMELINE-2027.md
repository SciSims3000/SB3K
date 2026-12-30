# SB3K — 2027 Implementation Timeline and SSO Test Plan

**Revision 23/12/2026 | Draft milestone plan | Low-stakes revision, not formal assessment**

## 1. Current position

The 23/12/2026 full audit recorded 365/365 automated tests passing, seven structurally validated activities, 556 existing MCQs and 30 successful local concurrent sessions with no duplicate reports. These were synthetic tests, not live DoE sign-in or classroom performance. Leave the production deployment and real student data untouched.

[Full audit](FULL-AUDIT-2026-12-23.md) and [current roadmap](ROADMAP.md)

## 2. Agreed 2027 content and practice requirements

Provisional start-up target: 160 questions per major Year 7 bank (confirm this interpretation before authoring). Retain the existing questions and correct or replace weak items only with versioned changes. Four expanded banks currently contain 530 questions; the separate Working Scientifically bank will bring the target to 800 revision questions, with the legacy quick checks retained separately.

Observing the Universe: 120 → 160 (+40). Forces: 140 → 160 (+20). Cells and Classification: 130 → 160 (+30). Solutions and Mixtures: 140 → 160 (+20). Working Scientifically: new 160-question bank (+160). Total additional questions: 270.

Working Scientifically: cover the original Knowledge Framework areas: observing; questioning and predicting; planning investigations; conducting investigations; processing data and information; analysing data and information; problem-solving; communicating. Align the final categories and questions with the approved NSW syllabus and programme. Include graphs, tables, measurement, reliability, validity, variables and experimental reasoning; vary contexts rather than simply rewording questions.

For each four-option 160-question MCQ bank, aim for 40 stored correct positions each at A, B, C and D without artificial patterns or compromising wording. Review the legacy quick checks, notably Particle Model and Forces, which have all correct answers stored at A. Balance the bank, not every small session.

Random assortment: for revision, randomly sample eligible released questions without replacement, respecting teacher scope, difficulty, continuous-retrieval weighting, question-family diversity and available questions. Independently shuffle four-option MCQ choices; grade by stable answer identity rather than displayed position. Persist selected questions and option order for resume/retry. Honour fixed teacher-set order and unshufflable options (e.g. intentionally ordered choices). Review against the existing engine; test rather than assume the features are fully integrated.

## 3. Milestone schedule

### 23/12/2026–06/01/2027 — pause and preserve

Freeze the tested audit branch. No holiday feature development or production changes. Record preparation checklist and preserve source, test evidence and original briefing documents.

### 07/01/2027 — SSO feasibility test (agreed date)

Use the work device from home, via normal permitted DoE sign-in, in the existing work browser profile. Check whether institutional Google identity and Apps Script access are available off-network. Use an empty, separate, domain-restricted identity probe only if authorised. Confirm the signed-in account can be distinguished from the deployer, no identity returned means denial, and no student data or sensitive token is logged. Record a pass, restricted/blocked result or deferred network requirement. No public sharing or policy bypass.

### 08/01/2027 — decide next pathway (proposed)

Review the evidence. If successful, arrange a second consenting staff account when available and confirm differentiated results, unassigned/disabled access denial, and approved hosting and Google data ownership. If remote DoE access is blocked, defer institutional testing until return to school; do not weaken security. An approved Google OpenID Connect flow is an alternative if Apps Script alone cannot establish the active identity.

### 11–15/01/2027 — bank and randomisation work (proposed, subject to availability)

Review the 160-per-bank assumption, map Working Scientifically coverage to the school programme, expand and balance the revision banks, review legacy bank positions, and validate random question/option selection, marking, fixed-order exceptions, release scope and resume. This can be done offline with fictional data, but only if the holiday pause is lifted. Do not deploy.

### 18–22/01/2027 — authenticated vertical slice (conditional)

Following identity and institutional approval, build one connected Science workflow: two authorised teachers, two differently paced classes, two fictional learner identities, one approved shared question spreadsheet, controlled release, student practice and authenticated teacher summaries. Confirm no GitHub or manual results spreadsheet access is needed.

### 25–29/01/2027 — operational validation (conditional)

Run full code and bank regression, verify browser/device/accessibility, interrupted submissions and recovery, and 30 distinct fictional users on permitted school devices. Review branch divergence and deployment versions separately. Verify actual authorised Google Sheets writes, reconciliation, partition and annual rollover capacity, scoped archive reads and governance.

### Term 1, 2027 — restricted pilot (date to be confirmed)

Only after identity, security, privacy and institutional approval, use a small approved revision-only pilot with Science. Measure teacher setup under 10 minutes and student start under 30 seconds, question quality, participation and delayed retrieval. Expand to other classes/faculties after evidence and teacher feedback; not before.

## 4. SSO login management

Teachers use their usual school Google identity. SB3K never receives or stores staff passwords. The approved authentication provider confirms identity; SB3K's private authorisation registry determines exactly what the verified person can do. Identity alone does not grant access to records.

Register verified staff identities, roles, subjects, class assignments and effective dates in a school-owned restricted registry. Ordinary teachers see their assigned classes and shared subject bank; heads see authorised subject classes; an administrator manages grants but has no automatic access to student data. Changes can be revoked without issuing a new password. Stable provider IDs are preferred over email strings when supported.

Students retain five-digit ZipGrade codes as their learning-record identifiers, including leading zeroes; a code is not an authentication credential. For private personal history or trusted result attribution, bind the code to a verified school identity or another institutionally approved mechanism. Never permit guessed codes to retrieve results.

Use a separate school-owned private results store, accessible through a server-side scoped reporting service rather than direct sharing of the master sheet. The approved identity flow must validate the issuer, audience, signature, expiry and hosted domain where relevant, and bind the login to a secure session. Do not log tokens, disclose credentials or accept typed email as proof. If Apps Script cannot identify the active user, deny entry; executing as the owner is not proof of the caller.

Official references: [Google Apps Script Session](https://developers.google.com/apps-script/reference/base/session) | [Web app permissions](https://developers.google.com/apps-script/guides/web) | [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)

## 5. Acceptance and change control

07/01 is the only agreed calendar date. Later windows are proposed planning targets, dependent on availability, DoE access and approvals; they are not commitments to deployment. Keep the draft isolated, no real student data until approval, no hardcoded passwords, and no expanded permissions to overcome a failed test. Record each result and the decision to proceed, defer or redesign.

## 6. Expanded workstreams — agreed 24/12/2026

The 07/01/2027 SSO feasibility test remains fixed. Before/after that date, resource inventory may proceed independently when the old-drive locations and scope are confirmed; preserve originals, inventory only, and review rights/access. No holiday feature or production work is authorised by this addendum.

After institutional identity and storage approval: validate the three access zones (teacher question sources, approved student resources, restricted results); establish five-digit zero-free codes for new school allocation without rewriting legacy synthetic IDs; and demonstrate roster-complete authorised exports with zero-participation rows and blank accuracy where no attempts exist.

For the conditional January vertical slice, connect a Science subsection to one worksheet, one module-book section and one SciSim; test teacher-selected resource recommendations and appropriate release scope. Use fictional learners until institutional approval. The Term 1 pilot remains conditional on privacy, ownership, load and accessibility gates.

Detailed standards: [Institutional Storage and Security Architecture](INSTITUTIONAL-STORAGE-AND-SECURITY.md); [Curriculum Resource Library and Targeted Revision](CURRICULUM-RESOURCE-LIBRARY.md); [Student Identification and Longitudinal Reporting Standard](STUDENT-IDENTIFICATION-AND-REPORTING.md).
