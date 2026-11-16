---
name: new-domain
description: Creates, splits, or renames a domain in .ai/, keeping overview/ and indexes/ mirrored and both root files routing. Use when a small area outgrows the root files, a domain file passes its budget, or a domain is renamed.
argument-hint: "<domain> | split <domain> | rename <old> <new>"
---

# Reshape a domain

Request: `$ARGUMENTS`. The rules are `.ai/standards/documenting.md` section 4, and the budgets in `.ai/standards/indexes.md` and `.ai/standards/overviews.md`.

## 1. Decide the shape (you)

You settle the boundaries; the agent only executes them.

- **New domain:** its name (the codebase's own, kebab-case), the source directories it covers, and which root file entries move into it.
- **Split:** the sub-domains, each with its directories, decided from the domain's index. If the split is not obvious from the index, ask the owner with a recommendation.
- **Rename:** old and new names. Check every `.ai/` file that names the old path.

Write the decision as a short list for the brief.

## 2. Execute (doc-keeper, haiku)

Brief, in the packet form of `dispatching.md` section 4:

- **Task:** apply the decided shape.
- **Read first:** `.ai/standards/documenting.md` section 4, `.ai/standards/indexes.md`, `.ai/standards/overviews.md`, both root files, and the files being moved or split.
- **Do:**
  - Create or move the matching folders in both trees.
  - Move the entries; nothing is rewritten beyond what the move requires.
  - Update both root files, and every parent that routes to the reshaped domain.
  - For a rename: fix every `.ai/` reference to the old paths.
- **Report:** under 15 lines.

## 3. Verify (you)

```bash
bash .claude/scripts/verify-ai.sh
```

Mirroring, routing, and budget failures are this skill's to fix before it ends.
