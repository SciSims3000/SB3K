# Receiver 0.3.8 — staging gate

Run from the repository root: `node --test tests/receiver.test.cjs`.

The suite uses in-memory Apps Script and Sheets doubles, synthetic identities, and all seven existing activity JSONs. It does not contact Google or write any student data.

The receiver validates internal result consistency, bounds request size, and records a SHA-256 digest in a new Submission Receipts tab before appending report rows. Identical retries can resume interrupted writes. A different packet using a reserved session is rejected. Older rows written before this change have no trusted digest; do not infer that legacy submissions have been authenticated.

This is not authentication or server-authoritative grading: a client can construct a self-consistent false packet. Do not use these results for high-stakes marking. Before production, establish teacher/class authorisation, data retention and access controls; verify the actual Apps Script deployment, redirects/CORS and acknowledgement, duplicate retry and interrupted-write behaviour using a separate synthetic-only spreadsheet. Load test gradually with concurrent synthetic submissions and verify counts in all four tabs. Test browser recovery and school-managed Windows devices. The current live endpoint and main branch remain unchanged.
