# Question source check: summary (2026-12-13, per question)

The site stays in `contentMode: "preview"`; nothing was published or sent anywhere. Per-domain lists, with each question's own note and supporting pages, are in `review/`. All checks so far are Claude's; the site owner hasn't spot-checked them yet. Every question was written with AI, and the site says so on each one.

## Counts

| Hub | Questions | Sourced | Answer reviewed, no direct source | Held for the site owner | Dropped |
|---|---|---|---|---|---|
| Claude Associate (CCAO-F) | 245 | 102 | 143 | 0 | 0 |
| AWS Cloud Practitioner (CLF-C02) | 16 (new) | 16 | 0 | 0 | 0 (16 placeholders replaced) |

An earlier pass (same day) called 241 Claude questions "checked". That overstated it: sources had been assigned by topic, not per question. The reviewer caught it, and every question was checked again on its own.

### Claude hub by domain, with balance against the guide's weights (report only, not rebalanced)

| Domain | Questions | Sourced | Reviewed, no direct source | Held | Share of bank | Guide weight |
|---|---|---|---|---|---|---|
| 1. Task Definition and Prompting | 30 | 15 | 15 | 0 | 12.2% | 15% |
| 2. Output Evaluation and Quality Control | 56 | 12 | 44 | 0 | 22.9% | 20% |
| 3. Capability, Model, and Context Selection | 30 | 24 | 6 | 0 | 12.2% | 15% |
| 4. Workflow Design and Integration | 43 | 14 | 29 | 0 | 17.6% | 18% |
| 5. Configuration and Knowledge Management | 47 | 25 | 22 | 0 | 19.2% | 15% |
| 6. Responsible Use, Data Protection, and Governance | 39 | 12 | 27 | 0 | 15.9% | 17% |

Domain 2 is the most under-sourced: most of its answers are sound review practice that no Anthropic page states for the case. Domain 5 is over its weight, and Domains 1 and 3 are under theirs.

### What public mode shows (Claude hub)

| Set | Questions | Sourced | Reviewed, no direct source |
|---|---|---|---|
| Full exam 1 | 70 | 30 | 40 |
| Full exam 2 | 70 | 30 | 40 |
| Test 1 | 14 | 5 | 9 |
| Test 2 | 14 | 6 | 8 |
| Test 3 | 14 | 6 | 8 |
| Test 4 | 14 | 7 | 7 |
| Test 5 | 14 | 6 | 8 |
| Test 6 | 14 | 8 | 6 |
| Test 7 | 14 | 4 | 10 |
| Test 8 | 14 | 6 | 8 |
| Test 9 | 14 | 6 | 8 |
| Test 10 | 14 | 6 | 8 |
| Warm-up: easy | 35 | 17 | 18 |
| Warm-up: medium | 35 | 16 | 19 |
| Warm-up: hard | 35 | 9 | 26 |

On Dec 13 the site owner chose to show the reviewed questions publicly with a label ("Label and reword"), so every set keeps its full length. Each question carries one of two labels: "AI-generated · answer backed by the linked official page" (sourced) or "AI-generated to follow the official exam guide · not yet backed by an official source" (reviewed). The label never says a reviewed question is verified. The mock exams page also says every question was generated with AI.

## How a question is recorded
- `status`: `checked` = sourced; `reviewed` = answer reviewed, no direct source; both show in public mode with their AI-generated label (`qTag` in assets/js/ui.js). Under a sourced answer the site lists its pages as "Supported by"; under a reviewed one, as "Background". `needs-review` = held for the site owner, hidden in public mode (none left).
- `source`: the guide by name and heading, for example "CCAO-F exam guide v1.1 (effective Dec 7, 2026), Domain 5: Configuration and Knowledge Management, “Project Configuration”". It has no link (`url: null`): the site no longer links the guide PDF anywhere, and the site shows heading names in place of task numbers.
- `evidence`: the Anthropic pages that support the answer (Claude Help Center, Claude docs, the Usage Policy, Claude Academy). Empty for questions with no direct source.
- `review`: `result`, `on`, and a `note` written for that question. Changed questions keep their earlier text (`review.originalWhy` for explanation fixes, `review.original` for rewrites).

## Explanation fixes (answers unchanged)
easy-26, hard-16, hard-25, t1-04, t4-04, t6-10, t10-07. Each relies on separate Projects to keep clients or people apart. The memory help article says a Project's memory is fully separate only when "Use account memory" is turned off, so the explanation now says so.

## Rewritten so they no longer follow the guide's sample questions
t1-01, t2-01, t1-14, hard-31. The reviewer found these close to the guide's samples (t1-01 and t2-01 to sample 2; t1-14 and hard-31 to sample 3). Each got a new scenario on the same heading; the old version is in `review.original`.

## The Drive rule
A question was held if its right answer needed Google Drive files as knowledge in a shared or team Project. The Help Center says the Drive connector can add files only in private Projects ("This option will be disabled for shared projects"). The four held ones were reworded after the site owner's decision; see below.

| Question | Outcome | Note |
|---|---|---|
| medium-14 | not held (sourced) | Drive is read through the connector in chat (documented), research finds public benchmarks, and code does the comparison. Drive rule: no shared Project, so not held. |
| hard-13 | not held (sourced) | Skills share a procedure, the Drive connector reads the live clauses in chat, and Projects keep deals apart. Drive rule: the answer doesn't need Drive files in a shared Project, so not held. |
| medium-22 | not held (sourced) | Create and edit files covers code for calculations; the Google Workspace article covers reading Drive files. Drive rule: no shared Project, so not held. |
| hard-26 | not held (answer reviewed, no direct source) | Keeping only current, owned Docs in the Project is sound practice; the Google Workspace article confirms Docs from Drive keep syncing, but no Anthropic page states the curation advice. Reworded with the reviewer's guidance (Dec 13) so it no longer assumes a connected folder of archives, which the docs don't describe. The earlier version is kept in review.original. |
| t5-04 | not held (sourced) | The Google Workspace article says a Google Doc added to a private Project's files from Drive keeps syncing with the latest version, which is why the Drive Doc beats monthly uploads. Reworded with the reviewer's guidance (Dec 13) so it claims only what the Google Workspace article says: a private Project, and a Google Doc that stays in sync. The earlier version is kept in review.original. |
| t7-04 | not held (sourced) | The Google Workspace article says Google Docs added from Drive to a private Project keep syncing, so the maintained profile and insurance Docs should come from Drive. Reworded with the reviewer's guidance (Dec 13): a private Project, and the maintained facts kept as Google Docs, since only Google Docs sync from Drive. The earlier version is kept in review.original. |
| easy-27 | was held, reworded (sourced) | The Google Workspace article says Docs added to a private Project's files from Drive keep syncing with the latest version, which is the right answer here. Reworded after the site owner's decision (Dec 13), with the reviewer's guidance, so the Project matches the Help Center: Google Docs from Drive sync into Project knowledge only in private Projects. The earlier version is kept in review.original. |
| t2-08 | was held, reworded (sourced) | The Google Workspace article says Claude reaches only the Drive data of the account each person connected and mirrors that person's permissions; the connectors article says the same of connectors generally. Reworded after the site owner's decision (Dec 13), with the reviewer's guidance, so each colleague reads Drive through their own connection in chat, not through Drive files in a shared Project's knowledge. The earlier version is kept in review.original. |
| t9-02 | was held, reworded (answer reviewed, no direct source) | The Google Workspace article says Drive files can't be added to a shared Project's files; keeping one valid version everywhere is sound practice that no Anthropic page states. Reworded after the site owner's decision (Dec 13), with the reviewer's guidance: the Project stays shared with staff, and the Help Center says Drive files can't be added to a shared Project's knowledge, so the Project works from an uploaded copy. The earlier version is kept in review.original. |

## The 4 held questions, reworded after the site owner's decision (Dec 13), with the reviewer's guidance
- **easy-27** (sourced): The Google Workspace article says Docs added to a private Project's files from Drive keep syncing with the latest version, which is the right answer here. Reworded after the site owner's decision (Dec 13), with the reviewer's guidance, so the Project matches the Help Center: Google Docs from Drive sync into Project knowledge only in private Projects. The earlier version is kept in review.original.
- **t2-08** (sourced): The Google Workspace article says Claude reaches only the Drive data of the account each person connected and mirrors that person's permissions; the connectors article says the same of connectors generally. Reworded after the site owner's decision (Dec 13), with the reviewer's guidance, so each colleague reads Drive through their own connection in chat, not through Drive files in a shared Project's knowledge. The earlier version is kept in review.original.
- **t9-02** (answer reviewed, no direct source): The Google Workspace article says Drive files can't be added to a shared Project's files; keeping one valid version everywhere is sound practice that no Anthropic page states. Reworded after the site owner's decision (Dec 13), with the reviewer's guidance: the Project stays shared with staff, and the Help Center says Drive files can't be added to a shared Project's knowledge, so the Project works from an uploaded copy. The earlier version is kept in review.original.
- **t3-04** (answer reviewed, no direct source): The Google Workspace article says Claude searches Gmail with natural-language queries; that standing tender details in the instructions beat asking Claude to judge bids is sound reasoning no Anthropic page states. Role text changed with the reviewer's guidance (Dec 13): the Gmail connector reads each person's own account, not a shared inbox; the old role is in review.originalRole. Reworded after the site owner's decision (Dec 13), with the reviewer's guidance: removed the step that limits Claude to one Gmail label, which no Anthropic page confirms, and put the tender details in the Project instructions. The earlier version is kept in review.original.

The coordinator suggested a private Project with invited colleagues for easy-27 and t9-02. The Projects article calls a Project private when only you and invited members can use it, but the Google Workspace article turns Drive off for shared Projects, so a Project with invited members may not allow Drive. To stay on firm ground, easy-27 now uses a Project nobody else is in, and t9-02 keeps the shared Project and uses uploaded copies. Nothing is held now.

## Reviewer's second spot-check (Dec 13), fixes made
- **t5-04, t7-04:** stems now say "your own private Project", and the maintained material is Google Docs (only Google Docs sync from Drive). Both stay sourced.
- **t3-04:** the tender, suppliers and bid window go in the Project instructions, with Claude asking when one is unclear, instead of being typed into every request. The role for t3-04, t3-05 and t3-06 no longer says "shared Gmail inbox", since the connector reads each person's own account (old role kept in review.originalRole).
- **t9-02:** no longer says the Project can't sync and must be uploaded. It says Drive files can't be added to a shared Project's files and not every member of staff has connected Drive.
- **hard-26:** now about keeping only current, owned Docs in the Project's files, not a connected folder of archives.
- **Unsourced questions:** their pages now show as "Background", not "Supported by". t9-02, t3-04 and hard-26 stay unsourced.
- **easy-27:** the price list is now a Google Doc.
- **t7-06:** its four bid writers now share a separate team Project, so test 7 no longer has the role's own private Project (t7-04) shared with four people. It has no Drive in it and stays reviewed under "Persistent-Instruction Design".

## Caveats noted, not flags
- Questions about high-risk decisions (hiring, housing, credit, health, legal) match the guide. The Usage Policy also requires a qualified human reviewer and telling affected people that AI was used.
- Anthropic's docs don't say whether a Project's memory is shared among its members; no question depends on that.
- The Model and effort article gives no guidance on choosing a model tier, so tier-choice answers are marked as reviewed with no direct source.

## AWS hub
Every AWS question has its own note, the CLF-C02 guide task (AWS numbers its tasks, so the number stays) and supporting AWS pages; see `review/aws-sample.md`. The reviewer passed all 16, and the small fixes they sent (on 08, 09, 12, 14, 15 and 16) are applied. `data/catalog.json` and the 4 AWS articles in `data/kb.json` link AWS's own guide pages on docs.aws.amazon.com.

Later work, not for launch: no AWS questions yet on tasks 3.1, 3.7, 3.8 or 4.3, and no multiple-response questions.
