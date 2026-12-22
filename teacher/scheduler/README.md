# Curriculum release scheduler — prototype v1

Open the Teacher workspace and choose **Plan releases**. The scheduler uses the existing public practice-bank catalogue, but does not publish, change student eligibility or call the receiver yet.

1. Load the fictional example (TEST-A and TEST-B) or add a synthetic Year 7 group.
2. Add teaching-week start and end dates for each term; leave holidays and weekends as gaps where appropriate. The example is illustrative, not an official NSW calendar.
3. Select question bank and subsection, set an effective release date, select **Scheduled** or **Manual release**, and choose whether the subsection participates in continuous retrieval. A manual release takes effect on its explicitly entered date; to release immediately, use today's date. Hold or archive a row to exclude it.
4. Choose a preview date and class. The table shows when content becomes available and how many questions are eligible for cumulative retrieval. Earlier releases remain eligible through holidays and later terms. Questions with multiple fine-grained tags require every relevant subsection to be released; items without tags or marked retired/disabled/archived are excluded. Bank-specific fine tags take precedence over broad canonical tags, matching the current student topic selector.
5. Save local schedule or export a synthetic JSON draft. A saved revision increments on changes. The plan is browser-local only, not a teacher account or published schedule.

The pure model provides validated class/calendar schedules and an eligibility snapshot containing versioned bank ID, question ID, topic IDs, effective release date (latest required topic), teaching week, continuous-retrieval flag, schedule revision and as-of date. The next work package will consume this model for weighted cross-bank selection, without modifying existing fixed assignments.

Unknown/mismatched banks, duplicate rows, overlapping weeks, incompatible schema, unknown class and invalid dates fail closed. A bank version change requires reviewing and saving its release row again. The preview uses Australia/Sydney for the default date and explicit calendar dates for classification. It is not access control: public question assets are already public. Future publishing and private source content require a controlled serving path. No real class/roster/student data is accepted in the synthetic prototype, and no live deployment or reporting fields are changed.

Validation: `node --test tests/release-scheduler.test.cjs tests/teacher-workspace.test.cjs`.
