# SB3K technical briefing set — v2.0
**22/12/2026 · Design baseline for work package 3**

This set operationalises the approved [Design Brief v2.0](../DESIGN-BRIEF-v2.0.md) and [Cohort Continuity addendum](../COHORT-CONTINUITY.md). It supplements the original Blueprint, Architecture Specification and UI Standards without overwriting the historical Drive files (their contents were not available through the current connection). Existing code, protocol and deployment documentation remain authoritative for features already implemented. These specifications describe the proposed implementation contract and gates, not deployed functionality.

| Specification | Owns |
| --- | --- |
| [Architecture](ARCHITECTURE.md) | System boundaries, integration phases, deployment and capability negotiation |
| [Data contract](DATA-CONTRACT.md) | Versioned mixed-bank packet, context, validation, keys and migration |
| [Continuous retrieval](CONTINUOUS-RETRIEVAL.md) | Eligibility, scopes, sampling and attempt snapshot |
| [Longitudinal analytics](LONGITUDINAL-ANALYTICS.md) | Participation, observed retrieval gaps, class transitions and matched comparisons |
| [Cohort data management](COHORT-DATA-MANAGEMENT.md) | Storage adapter, annual delta, rollover, partition registry and retrieval |
| [Teacher UI standards](TEACHER-UI-STANDARDS.md) | Dashboard, low-tech teacher workflows, accessibility and state feedback |
| [Whole-school access and subject libraries](../../teacher/school/README.md) | Concurrent subject enrolments, staff grants, verified identity and SSO gates |
| [Security and privacy](SECURITY-PRIVACY.md) | Threat boundaries, code continuity, authorisation, data minimisation and rollout |

Use [roadmap](../ROADMAP.md) to sequence implementation and test each proposed requirement. Design decisions that still require an approved school policy (authentication model, retention, role scope, real identity continuity, serving environment) must be resolved before processing real records. Nothing here authorises changes to production, access permissions, or the staging class/code allowlist.
