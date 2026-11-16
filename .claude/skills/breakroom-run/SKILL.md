---
name: breakroom-run
description: Runs a specialist panel discussion in .ai/breakroom/ - independent takes, a reaction round, then locked decisions. Use when a big feature needs shaping or a proposal needs critique from several lenses before the plan is locked.
argument-hint: "<topic>"
---

# Breakroom run

Topic: `$ARGUMENTS`. The participants follow `.ai/breakroom/README.md`; this is your side of the run.

## 1. Seed (you)

- Pick the lenses the topic needs (data, systems, UI, UX, or the project's own). Two to four; every extra voice costs a full agent run.
- Create `.ai/breakroom/NN-<topic-slug>.md`, NN being the next free number:

```
# NN - <Topic>

Date: YYYY-MM-DD | Study: `.ai/docs/<slug>-study.md`

## The question
<what must be decided, and the options on the table>

## Notes
```

## 2. Takes (panel, in parallel, in ONE message)

One dispatch per lens. Model: sonnet; opus for a lens whose call is high-stakes (stored user data, a cross-domain architecture choice). Brief, in the packet form of `dispatching.md` section 4:

- **Read first:** `.ai/breakroom/README.md`, the breakroom file, the study, and the domain overview.
- **Do:** give your lens's take on the question and append your 1-3 sentence note to the file.
- **Report:** to you, under 20 lines: recommendation, risks, what you would need to know.

## 3. Reaction round (panel again)

Where the tooling lets you message a finished agent, continue each one rather than hydrating a new one. Brief: read the others' notes, respond by name, push back or build on, append 1-3 sentences. A run with no disagreement in round one can skip this step; say so.

## 4. Lock (you)

Synthesize the takes and the reactions into decisions. Genuine forks go to the owner with your recommendation. Write the locked decisions into the study, append a closing line to the breakroom file (`**Manager:** locked - see the study`), and tell the owner what was decided and what still needs them.
