# Claude hub, Domain 1: Task Definition and Prompting (per-question check, 2026-12-13)

Each question was matched to the heading of the CCAO-F exam guide v1.1 (effective Dec 7, 2026) that it tests, then to an Anthropic page that supports its answer. The guide's headings say what is tested; they don't state answers, so a question counts as sourced only when an Anthropic page supports the answer itself. Site stays in preview; nothing is published.

- Questions: 30
- Sourced (an Anthropic page supports the answer): 15
- Answer reviewed, no direct source: 15
- Held: 0

Both kinds show in public mode, each with a visible label: "AI-generated · answer backed by the linked official page" or "AI-generated to follow the official exam guide · not yet backed by an official source" (the site owner's choice, Dec 13).
- Dropped: 0

| Question | Guide heading | Result | Note | Supporting Anthropic pages |
|---|---|---|---|---|
| easy-01 | Prompt Construction | sourced | Prompting best practices says to give clear, explicit instructions with the context behind them; only the right answer states audience, purpose, format, length and tone. | [Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| easy-02 | Prompt Construction | sourced | Prompting best practices says to add context and motivation so Claude knows the goal; the reader and what they care about is that context. | [Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| easy-03 | Task Decomposition and Sequencing | sourced | Prompting best practices (Chain complex prompts) says to split work into steps when you need to inspect intermediate outputs. | [Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| easy-04 | Prompt Diagnosis and Iteration | sourced | Prompting best practices says to be specific about the output format you want; the prompt never asked for a table. | [Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| easy-05 | Prompt Diagnosis and Iteration | answer reviewed, no direct source | Restarting a cluttered chat with a clean prompt is sound practice, but no Anthropic page states it for chat use. | none |
| medium-01 | Prompt Construction | sourced | Prompting best practices says context and motivation give Claude your goals; a role alone doesn't tell it the readers. | [Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| medium-02 | Task Decomposition and Sequencing | answer reviewed, no direct source | The staged sequence with a hand check is sound practice; no Anthropic page sets out this order. | none |
| medium-03 | Prompt Diagnosis and Iteration | sourced | Prompting best practices says Claude responds to clear, explicit instructions; "key risks" and "make it better" are not explicit. | [Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| medium-04 | Prompt Diagnosis and Iteration | answer reviewed, no direct source | A targeted fix for a local error is sound practice; no Anthropic page states it. | none |
| medium-05 | Task Decomposition and Sequencing | answer reviewed, no direct source | Early checkpoints are sound practice; no Anthropic page names these two. | none |
| hard-01 | Prompt Construction | answer reviewed, no direct source | Bounding commitments in a prompt is sound practice; no Anthropic page states this case. | none |
| hard-02 | Task Decomposition and Sequencing | answer reviewed, no direct source | Checking the first step in a chain is sound practice; no Anthropic page states it. | none |
| hard-03 | Prompt Diagnosis and Iteration | answer reviewed, no direct source | Separating analysis from writing is sound practice; no Anthropic page states this case. | none |
| hard-04 | Prompt Diagnosis and Iteration | answer reviewed, no direct source | Requiring inputs in Project instructions is sound practice; no Anthropic page states it. | none |
| hard-05 | Prompt Construction | answer reviewed, no direct source | Saying what examples are for is sound practice; no Anthropic page states this case. Here: samples all about one industry are being copied; say they show structure only. | none |
| t1-11 | Prompt Diagnosis and Iteration | answer reviewed, no direct source | Saying what examples are for is sound practice; no Anthropic page states this case. Here: samples carried an offer into the email; say they show tone only. | none |
| t2-05 | Task Decomposition and Sequencing | answer reviewed, no direct source | Checking the extracted safety steps first is sound practice; no Anthropic page states it. | none |
| t3-08 | Prompt Construction | sourced | Prompting best practices says to give the context and motivation behind a task; the grant agreement held the real requirements. | [Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| t4-08 | Prompt Diagnosis and Iteration | sourced | Prompting best practices says Claude follows clear, explicit instructions; the stated goal said households, not couples. | [Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| t5-08 | Prompt Construction | sourced | Prompting best practices says to give the context behind a request; time, interviewers and the travel problem are that context. | [Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| t6-01 | Prompt Construction | sourced | Prompting best practices says to give context such as who the reader is; "our visitors" hid the museum's choice. | [Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| t6-08 | Prompt Diagnosis and Iteration | sourced | Prompting best practices says to give the context Claude needs; without the true story it could only invent or stay general. | [Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| t7-01 | Task Decomposition and Sequencing | answer reviewed, no direct source | Settling comparability before analysis is sound practice; no Anthropic page states it. | none |
| t7-13 | Prompt Diagnosis and Iteration | answer reviewed, no direct source | Researching and verifying facts before writing is sound practice; no Anthropic page states this case. | none |
| t8-09 | Prompt Construction | sourced | Prompting best practices says to give the context and purpose behind a request; the managers' real question was missing. | [Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| t8-14 | Task Decomposition and Sequencing | answer reviewed, no direct source | Following the dependencies between parts is sound practice; no Anthropic page states it. | none |
| t9-09 | Prompt Construction | sourced | Prompting best practices says to give the context and purpose behind a request; who must be reached and why they stay away was missing. | [Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| t9-12 | Prompt Diagnosis and Iteration | sourced | The Research article says research finds and cites sources; Reduce hallucinations says unsupported figures must be validated before use. | [Use research](https://support.claude.com/en/articles/11088861-use-research-on-claude), [Reduce hallucinations](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations) |
| t10-02 | Task Decomposition and Sequencing | answer reviewed, no direct source | One approved fact list feeding all pieces is sound practice; no Anthropic page states it. | none |
| t10-09 | Prompt Diagnosis and Iteration | sourced | Prompting best practices says Claude responds to clear, explicit instructions; "risks" and "important" never said whose or by what measure. | [Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
