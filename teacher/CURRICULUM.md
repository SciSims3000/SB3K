# SB3K Year 7 curriculum alignment — 22/12/2026

Source: [original SB3K Knowledge Framework](https://docs.google.com/document/d/1DW2xoMvHbLovUTwmNWjqkc5Y0fKdzKdYTF1xB2vlDH0/edit). This is a project-framework crosswalk, not an independent NESA syllabus coverage certification. Counts are question instances across the seven published bank files (including repeated questions), not unique assessment items. A question may contribute evidence to more than one tag; do not add tag scores to obtain the overall mark.

| Framework ID | Framework topic | Question instances |
|---|---|---:|
| SCI-7.1.1 | Nature of science | 8 |
| SCI-7.1.2 | Practice of science | 54 |
| SCI-7.1.3 | Space science | 21 |
| SCI-7.1.4 | Aboriginal and Torres Strait Islander Peoples’ Cultural Knowledges of astronomy | 7 |
| SCI-7.1.5 | Observing the Universe in context | 40 |
| SCI-7.2.1 | Forces in action | 130 |
| SCI-7.2.2 | Magnets in everyday life | 12 |
| SCI-7.2.3 | Simple machines in everyday life | 10 |
| SCI-7.2.4 | Forces in context | 5 |
| SCI-7.3.1 | Classification of living things | 24 |
| SCI-7.3.2 | Cells | 48 |
| SCI-7.3.3 | Cells and classification in context | 10 |
| SCI-7.4.1 | Properties of matter | 38 |
| SCI-7.4.2 | Properties of water | 10 |
| SCI-7.4.3 | Solutions | 64 |
| SCI-7.4.4 | Separating mixtures | 24 |
| SCI-7.4.5 | Solutions and mixtures in context | 10 |

Mapping decisions:

- Existing 7.1 codes and labels are unchanged; the historical short label “Aboriginal astronomy” is retained for SCI-7.1.4 so exact ID/name reporting joins remain stable.
- Forces tags retain balance, gravity and contact subtopics; all map to Forces in action. Two explicit magnetic-force questions receive 7.2.2 (introductory magnetic evidence, not full everyday-life coverage); parachute, braking, lubrication and tyre examples also receive 7.2.4.
- Cells tags retain structures, microscopy, classification and Working Scientifically. Structures/microscopy map to Cells; classification maps to Classification of living things. The 48 generic Working Scientifically questions remain local skills evidence; the original brief does not assign canonical skill IDs.
- Mixtures: separation maps to Separating mixtures; solutions, concentration/saturation and identifying insoluble mixtures map to Solutions; conservation of mass maps to Properties of matter. Particle model maps to Properties of matter.
- Merely mentioning water or applying an equation in a classroom example does not establish a distinct water-properties/context assessment. The five priority areas now have ten new, distinct questions each in the revision banks. All 17 framework IDs are represented; contextual force coverage remains sparse. Counts are indicative, not a judgement of mastery or complete syllabus coverage.
- Five activity versions were incremented because reported tags changed; existing question IDs, answers, settings and original tags are preserved. Historical reports remain unchanged and do not retroactively gain canonical tags. Exact-version and exact-tag reporting remains in place, so new and historical data may have different coverage.

## Targeted expansion

50 new four-option MCQs were appended without changing any of the previous 506 questions, including their IDs, answers, feedback or tags:

- Forces revision v1.3: +10 magnetic applications and +10 simple machines (140 total).
- Cells and classification revision v1.2: +10 contextual applications (130 total).
- Solutions and mixtures revision v1.2: +10 properties of water and +10 contextual applications (140 total).

Each new set contains 3 easy, 4 standard and 3 hard questions with explanatory feedback. Correct positions across the additions are A=13, B=12, C=13, D=12. The 556 question instances include earlier repeated questions; they are not 556 unique items. Teachers can select the five targeted framework IDs in the existing generator; ordinary revision selection may not include all topics in a short quiz. Quick checks and the manifest are unchanged.

## Student player v0.5.4

- Allow back navigation is implemented as read-only review of previously submitted answers, not answer editing. The active question and any ongoing timer are unchanged. Deferred feedback stays deferred.
- Show final score controls student-visible numerical score, percentage and performance; curriculum breakdown and revision priorities require both final-score and results-screen feedback to be enabled.
- Results-screen feedback independently controls the submitted-answer review. Correct answers and explanations honour their own toggles; per-item marks/correctness on the results screen are suppressed when final score is hidden. If teachers explicitly enable correct answers or explanations, students may infer their performance. These settings are presentation controls, not security restrictions: marking and submission still take place.
- Production and deployed Apps Script are unaffected by these source-only changes.
