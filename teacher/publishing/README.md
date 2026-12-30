# SB3K teacher publishing — staging workflow

This workflow separates teacher authoring from repository write access. The browser editor never receives a GitHub token. The repository is public; do not include student details, assessment results, confidential exam material, school identifiers, or credentials in a review package or PR. Teachers must have an authorised repository maintainer submit the package; the process is not a self-service teacher cloud portal.

## 1. Prepare the quiz

In the [quiz editor](../builder/index.html), save a revision, resolve validation errors and choose **Prepare for review**. For an update to a previously published activity, increment its numeric version (e.g. 1.0 to 1.1). Select only reviewed repository-hosted diagram references. The file contains the activity and a proposed manifest entry, not student records.

## 2. Validate locally

An authorised maintainer uses a clean SB3K checkout on `audit/v0.4.9-stabilisation`, with Node.js and the authenticated GitHub CLI installed. Keep the package outside the checkout.

```sh
git switch audit/v0.4.9-stabilisation
git pull --ff-only origin audit/v0.4.9-stabilisation
node teacher/publishing/publish.cjs ~/Downloads/my-quiz-review.json
```

The default dry run makes no repository changes. It validates against the editor's schema, confirms the proposed manifest and path, blocks unrecognised fields, verifies local diagram paths, checks for duplicate IDs and requires a strictly newer version for replacements.

## 3. Submit for review

After checking that every question and asset is appropriate for public release:

```sh
node teacher/publishing/publish.cjs ~/Downloads/my-quiz-review.json --submit --confirm-public
```

This checks the expected repository origin, clean working tree, staging branch and up-to-date staging base; it creates a dedicated review branch and commits **only** the activity JSON and manifest, pushes that branch, and opens a **draft** PR against the stabilisation branch. It does not merge, publish to GitHub Pages, or modify the production receiver. If a later command fails, inspect the reported error and the local review branch before retrying; do not blindly rerun.

## 4. Approve and release separately

- Review question accuracy, curriculum alignment, image rights, and suitability for the public repository.
- Verify the diff contains the intended activity and manifest only; run the tests and exercise the student player on an isolated synthetic staging environment. Do not use the production results endpoint when testing.
- Mark the draft ready only when satisfied. An authorised maintainer can then approve/merge into staging through GitHub. The student activity path is `?activity=<activity-id>` once the updated manifest is actually deployed.
- Production promotion remains a separate reviewed release. This tool neither enforces repository branch protection nor verifies that a staging Pages site is deployed. Configure and verify required reviews/status checks before relying on them as a technical enforcement gate.

The initial workflow is a maintainer handoff, not a browser-based publishing service. It requires no Apps Script or DoE network changes. It cannot automatically identify every sensitive detail within free-text question content, so human review before a public push is essential.

Tests: `node --test tests/teacher-publishing.test.cjs`. The mocked submission tests do not use a live GitHub credential.
