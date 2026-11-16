---
name: ship
description: Folds an accepted delivery into .ai/ - delivery report, overview, index, roadmap, mockup, study and plan. Use once the owner has accepted a feature or fix, before starting the next one.
argument-hint: "[feature or fix name]"
---

# Ship and fold in

The owner accepted a delivery: `$ARGUMENTS` (if empty, it is the one just verified in this session). Fold it into `.ai/` in one pass, per `.ai/standards/documenting.md` sections 5 and 6. You gather the facts; a cheap agent writes; you review.

## 1. Gather (you)

- The plan or study in `.ai/docs/` and the roadmap line for this item.
- The files the delivery changed: `git diff --name-only <base>` and `git status --short` (read-only).
- The gate numbers and what the owner confirmed by cursor, from this session.
- The accepted mockup, if any, from `.ai/mockups/README.md`.
- The delivery date: today, unless the owner says otherwise.

## 2. Write (doc-keeper, haiku; sonnet if the delivery spans three or more domains or creates a domain)

Brief, in the packet form of `dispatching.md` section 4:

- **Task:** fold the delivery into `.ai/`.
- **Read first:** the plan, the roadmap, the changed-file list, the overviews and indexes of the touched domains, and `.ai/standards/indexes.md`, `.ai/standards/overviews.md`, `.ai/standards/roadmap.md`.
- **Do:**
  - Write `.ai/roadmap/history/<date>/<type>-<slug>.md`. The locked decisions come from the plan.
  - Update the touched domain overviews and indexes.
  - Remove the item from `roadmap.md` and add any follow-ups to it.
  - If there is a mockup: move it to `.ai/mockups/archive/` and set its README status to "shipped".
  - Do NOT delete the study or plan.
- **Report:** under 20 lines.

If a new domain is needed, run the `new-domain` skill first.

## 3. Review (you)

Read the delivery report against the plan: every locked decision and its reason must be in it. Read the doc-keeper's diff of the overviews and indexes. Then run:

```bash
bash .claude/scripts/verify-ai.sh
```

Fix any failure before going on.

## 4. Close (you)

Once the report holds everything the plan decided, delete the study and plan from `.ai/docs/`. Tell the owner in two or three sentences what was folded in and where the report is.
