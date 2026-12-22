# SB3K question-bank quality audit

Date: 22/12/2026. Audited source: [fe4e051](https://github.com/SciSims3000/SB3K/commit/fe4e05180b00b3ac570c2b6a9a5a8bb839118854), stabilisation branch, player v0.5.4. Source framework: [SB3K Knowledge Framework](https://docs.google.com/document/d/1DW2xoMvHbLovUTwmNWjqkc5Y0fKdzKdYTF1xB2vlDH0/edit); see the [curriculum crosswalk](CURRICULUM.md). This is a formative-assessment design audit, not a NESA content-descriptor certification, a psychometric validation or a live classroom test.

## Executive finding

All seven activities are structurally valid, all 17 framework areas are represented and 184 automated tests pass. There are 556 question instances but only 535 distinct literal stems and 250 distinct number-normalised stems across the seven banks. Cross-bank repetition is sometimes intentional (quick check versus revision); identical text with a different image can also be a distinct item. Numeric variants can be educationally valuable for fluency. The normalised figure is therefore a screening measure, not a definitive count of unique learning objectives. The major problem is the concentration of near-identical questions within the revision banks, especially where the correct answer does not change.

| Activity | Instances | Distinct literal stems | Number-normalised stems (within bank) | Correct in position A (stored) | Hard items / distinct normalised hard stems |
|---|---:|---:|---:|---:|---:|
| Universe Quick Check | 10 | 10 | 10 | 6 | — |
| Particle Model Quick Check | 6 | 6 | 6 | 6 | — |
| Forces Quick Check | 10 | 9 | 9 | 10 | — |
| Universe Revision | 120 | 120 | 53 | 116 | 40 / 13 |
| Forces Revision | 140 | 139 | 74 | 125 | 46 / 19 |
| Cells Revision | 130 | 130 | 64 | 123 | 43 / 21 |
| Mixtures Revision | 140 | 140 | 53 | 125 | 46 / 17 |
| All banks (instances) | 556 | 535 globally | 250 globally | 511 | 175 / 70 within revision banks |

Method: lower-case each stem and replace standalone integers and decimals with a single placeholder; group within bank and across banks. No semantic paraphrase matching was performed. The original activity JSON files matched the audited remote blob hashes; the local manifest differed in formatting only, with the same seven entries. Counts are calculated from the actual banks.

## Findings and priorities

### High — excessive repetition

There are 287 excess number-normalised stems within banks (51.6% of instances). Of these, 113 excess instances in repeated numeric-stem groups also repeat the exact correct answer. Examples:

| Bank / question IDs | Pattern | Why it matters |
|---|---|---|
| Universe q51–70 | identify “cm” in 20 different shadow measurements | the number is irrelevant; the answer never changes |
| Universe q71–92 | subtract shadow lengths | useful fluency, but 22 items test one operation |
| Universe q93–120 | multiply a difference by a model scale | 28 items labelled hard; little conceptual variation |
| Forces q51–75 | read a magnitude and direction that are already given in the stem | assesses literal reading rather than diagram interpretation |
| Forces q93–120 | same three-force balancing operation | arithmetic fluency but limited conceptual transfer |
| Cells q25–40 | counts are quantitative observations | 16 entries have the same answer |
| Cells q97–104 | field-of-view calculation | numbers change but answer is always 0.2 mm |
| Cells q105–120 | five random fields versus one field | answer always the second method |
| Mixtures q9–24 | identify salt/sugar as solute | alternating substance and irrelevant quantities |
| Mixtures q25–40 | visible sand grains indicate an insoluble mixture | 16 variants, same reasoning and answer |
| Mixtures q49–64 | cup A has same solute in half the water | answer always Cup A |
| Mixtures q89–104 | amount above solubility limit | answer always 5 g |

Recommendation: preserve useful fluency variants as such, but replace most low-value variants with distinct concepts, scientific reasoning, data interpretation and examples. Keep at most 3–4 variants of each routine calculation initially. Add question-family metadata and make short revision quizzes prefer distinct families before drawing another member of the same family. Existing selection uses question ID exposure and difficulty, not family diversity. Teacher-generated coverage mode operates on tags, not family diversity.

### High — cognitive difficulty is overstated

Across the four revision banks: 175 easy, 180 standard and 175 hard; 26 quick-check questions are untagged. Hard is not the same as long wording or a different number. For example:

- Cells q1, q41 and q81 all ask for the nucleus from essentially the same function. Their labels range from easy to hard.
- Cells q49–56 and q89–96 present effectively the same classification clues and identical options in a different frame.
- Mixtures q1–8, q41–48 and q81–88 ask for the same separation technique. A failed first step is added in the hard version without a meaningful reasoning requirement.
- Universe q93–120 and Forces q93–120 provide a useful repeated calculation but dominate the hard pool.

Proposed rubric: easy = identify/recall/one direct reading; standard = apply a concept to a new situation, interpret one representation or perform a routine calculation; hard = compare evidence, identify an assumption, solve a multi-step or unfamiliar problem, evaluate a method or justify a decision. Difficulty is initially a teacher judgement; validate with synthetic/user acceptance tests and anonymised classroom item analysis later, not assumptions about student capability.

### High — uneven topic sampling

All 17 framework codes appear, but representation is not depth. For example Forces in action has 130 instances (including quick-check overlap), while Forces in context has five, including overlapping tags. Universe revision includes just six Nature of science and five cultural-astronomy instances versus 52 Practice of science and 38 context instances. Solutions revision includes 64 Solutions versus ten each for Properties of water and Solutions and mixtures in context. A short difficulty-based quiz can therefore miss some areas entirely. Existing targeted teacher generation can specify tags; ordinary student revision needs greater diversity.

Recommendation: sample deliberately across framework areas in general revision while retaining explicit topic-focused practice. Expand the sparse areas through replacements, not bulk additions. Cultural content should remain respectful and be linked to approved community-specific materials; do not fabricate cultural knowledge or present all communities as identical.

### Medium — distractor design and accuracy/precision

Stored correct-option positions are dramatically unbalanced: A 511 (91.9%), B 18, C 15, D 12. All seven activities have shuffleOptions enabled and the player actually shuffles the options, so the stored bias is not evidence that students see A 91.9% of the time. However, raw banks, previews, unshuffled exports or future settings can expose it. The latest 50 additions are balanced (13/12/13/12). Reorder existing options by bank without changing correct answer text; test that answer keys and marking survive.

96 items have a correct option strictly longer (by character count) than all alternatives. This is a cue worth reviewing, not proof of bias. Prefer distractors drawn from plausible student misconceptions rather than obviously absurd choices. Some older questions include choices such as gravity switching off or changing the colour/shape of equipment.

Representative items requiring editorial review:
- Universe/demonstration q4: specify one independent variable changed, relevant controlled variables held constant and suitable measurement; merely changing one variable is not a complete fair-test definition.
- Mixtures q2, q42, q82: both evaporation and distillation can leave salt behind; ask for the simplest method when only salt is required and make distractors mutually exclusive.
- Mixtures q1, q41, q81: sieving may also separate sand if the mesh is fine enough. Specify fine suspended sand, appropriate filter paper and clear filtrate as the goal.
- Forces revision q33: tyre traction depends on terrain, tyre design and conditions; avoid implying width alone consistently increases grip.
- Cells q6, q46, q86: use “storage of cell sap and maintenance of turgor” to distinguish vacuole from the supporting cell wall.
- Mixtures q121: use particle mobility to ask about liquid conforming to container shape, rather than the awkward phrase “shape of the base of a container”.
- Mixtures q130: floating ice and its insulating effect both matter; include explicit insulation in the selected explanation if asking why liquid can remain beneath.

No systematic numerical key errors were found in the checked legacy templates: 208 magnitude calculations recalculated (208 correct), and 70 force-direction checks passed. These checks cover universe q71–120; force revision q51–120; cell q17–24, q57–80, q97–104 (excluding q81–96); mixtures q65–80, q89–120 (excluding q81–88). Representative stems, distractors and answers for each normalised family were reviewed. This is not a guarantee that every answer or feedback statement is scientifically or pedagogically ideal.

### Medium — limited question modalities

All 556 questions are four-option MCQs. The platform already supports multi-select, short answer and numerical answer, but no bank uses them yet. Only ten question instances use a diagram, representing five distinct images, all in Forces. Vision and accessibility review of the actual images was outside this audit; image references passed validation and alt-text was checked on the named force examples.

Use diagrams, classification keys, data tables and graphs where the information is needed to answer the question. Add numerical responses where students should calculate rather than recognise an answer. Use multi-select for multiple evidence statements and brief constrained short responses where exact answer matching is fair. Do not change deployed receiver protocols; typed questions must remain gated until the compatible deployed receiver and end-to-end classroom environment are verified.

## Recommended next stage

1. Conduct a controlled content pilot on Solutions and Mixtures, the largest within-bank repetition problem. Replace 25–30 low-value variants and improve ambiguous separation items, with stable old question IDs retained only for the *same* content; assign fresh IDs to genuinely new items and increment the activity version.
2. Repeat on Cells, Universe and Forces, preserving a subset of labelled calculation families for fluency. Target at least 70% distinct number-normalised stems per revision bank as an initial screening goal, not an educational validity metric.
3. Review difficulty, correct-answer positions, parallel option wording, feedback, context and content coverage as part of bank CI. Add a regression test for fair stored A–D distribution, not an arbitrary forced pattern.
4. Implement family-aware, topic-diverse student revision selection and check that ten-/twenty-question sets don't over-sample the same family. Preserve fixed teacher-generated assignments, question IDs, session recovery and historical reports.
5. Re-run schema validation, automated tests, sample student sessions and reporting reconciliation. Teacher-review approved curriculum and culturally specific examples against the actual programme; later collect de-identified item difficulty and distractor statistics using the authorised DoE environment.

## Release decision

Question banks are suitable for **synthetic staging development**, not yet a release-quality balanced assessment bank. Do not remove intentional practice or silently change previously reported questions. No questions, production branches, deployed Apps Script, real records or access permissions were changed by this audit.
