# Student revision menu — player v0.5.8

For independent, formative practice, choose a revision bank, enter the five-digit student code and class, and select the revision style:

| Style | Behaviour |
| --- | --- |
| Custom revision | Choose easy, standard, hard or progressive and 10, 20 or all eligible questions. |
| Recommended practice | Aim for roughly 60% targeted practice, with other questions for variety; mixed practice if evidence is insufficient. |
| Spaced revision | Revisit up to three due topics, aiming for roughly 60% targeted questions with broader revision. |
| Quick revision | Ten standard questions, untimed. |
| Topic focus | Choose a topic from the selected bank and practise at the chosen difficulty. |
| Mixed topics | Draw from different topics in the selected bank, prioritising variety. |
| Progressive challenge | Start with easy questions, then standard and hard (30/40/30 for 10 or 20 where available). |
| Timed challenge | Normal (30 s), Turbo (15 s) or Insane (5 s) per question. |

The student menu appears on non-fixed independent practice banks containing all three difficulty levels. Smaller topic/difficulty pools may contain fewer questions than requested; an empty pool prompts students to change the selection. The actual selected set is retained when an attempt resumes. Question selection prefers distinct question stems (including simple numeric variants) and less-exposed questions; mixed revision also considers topic coverage. It is not semantic duplicate detection or a mastery algorithm.

Fixed teacher assignments and homework keep their existing settings. Mixed revision currently works within one bank, not across subjects or banks. No receiver schema, deployment or identity rules change; staging continues to use fictional TEST codes only. The menu is for low-stakes revision, not exam security.


## Recommended practice

1. In any independent practice style, tick **Remember this attempt for future revision** on your own device.
2. Complete the activity. The browser remembers only aggregate marks and question counts by curriculum topic, with a session reference and completion date. No names, answer text or historical scores are shown in the recommended practice screen.
3. Next time, enter the same five-digit code and class, select the same bank, and choose **Recommended practice** with 10 or 20 questions. The selection prioritises up to three topics below 75%, with at least two questions and three available marks of evidence per topic, across up to five opted-in completed attempts within the last 30 days. Timed-out responses do not contribute to this recommendation.
4. Approximately 60% of each difficulty pool is targeted where distinct questions are available, with broad practice for the balance. If history is missing, stale, sparse or the selected difficulty has no suitable targets, the student receives mixed revision. All questions uses the full eligible pool.
5. Use **Clear remembered revision on this browser** on the result screen to remove the current code/class/bank's saved topic history. This does not delete submitted results or alter reporting. Unchecked attempts are not added. Expired records are pruned on access; closing a browser does not guarantee automatic deletion of site data.

This is optional, local-only formative support, not an authenticated student profile, cross-device synchronisation, or a definitive judgement of mastery. Five-digit codes are identifiers, not passwords. Do not enable remembering on shared devices; school deployment must review device/site-data arrangements. Staging remains restricted to synthetic identities. Homework, fixed teacher assignments and activities hiding final score or result feedback do not store personalised evidence. No reporting fields, receiver deployment or production settings changed.


## Spaced revision

On a personal device, tick **Remember this attempt for future revision** before completing any independent practice session. Topic-level evidence of at least two questions and three available marks starts a review schedule. Answering at least 75% of the available marks on a due review increases the next interval: 1, 3, 7, then 14 days (14 is the current maximum). A score below 75% resets the next interval to one day, even if reviewed early. Successful early practice does not extend the interval. Timed-out answers and insufficient evidence do not change the schedule.

Choose **Spaced revision** with 10 or 20 questions at your next visit. When topics are due, the three most overdue topics are prioritised for about 60% of eligible questions; the remainder offer variety. Where there are too few suitable questions or none are due, mixed practice remains available. All questions uses the full eligible pool. Remember each completed attempt to update the schedule; the result screen gives a next-review hint.

The schedule extends independently of the five-attempt recommendation window, but expires 30 days after a topic's last qualifying scheduled review or reset. The browser can reconstruct a starting schedule from recent opted-in v0.5.6 history. Clearing remembered revision removes both the local schedule and topic aggregates; no submitted results are affected. The intervals and threshold are simple formative defaults, not validated mastery estimates. No emails, reminders, student accounts or cross-device synchronisation are required or added.

## Continuous retrieval student preview

Open the [fictional continuous retrieval preview](../index.html?preview=continuous) from the teacher workspace. It is distinct from the existing single-bank revision modes: choose continuous, week, fortnight, term, year or all released learning; choose difficulty and 10 or 20 questions. Use fictional class TEST and code 00000–00099 only. Results are local to the current tab, and no mixed attempt is transmitted. See [release scheduler documentation](scheduler/README.md) for the pinned example and limitations.
