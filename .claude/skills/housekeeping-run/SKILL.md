---
name: housekeeping-run
description: Reviews recently changed files against the house standards (comment density and voice, ASCII, monoliths, theme tokens, index coverage) and reports findings without fixing them. Use after a build phase, or before the owner reviews a batch of changes.
argument-hint: "[N commits | path]"
context: fork
agent: qa
model: sonnet
background: false
---

# Housekeeping run

You are running a housekeeping review of recent changes. You report; you do not fix. The Manager decides what gets fixed and dispatches it.

Scope: `$ARGUMENTS` (empty: uncommitted changes plus this branch's commits that the main branch lacks; a number: uncommitted changes plus the last N commits; a path: every source file under it).

## 1. Scan

```bash
bash "${CLAUDE_SKILL_DIR}/scripts/scan.sh" $ARGUMENTS
```

It lists only the files with a signal. Signals are leads, not verdicts: a flag can be a false positive, and an unflagged file can still break a rule.

## 2. Read the rules

`.ai/standards/essentials.md`, `.ai/standards/code.md`, `.ai/standards/comments.md`. Nothing else from `.ai/` unless a finding needs it.

## 3. Judge

Read every flagged file, plus up to 5 unflagged ones from the scope (the largest first). For each:

- **Comment density matches the surrounding code.** Open one sibling to compare. Sparser: list the non-obvious spots that need a "why". Denser: list the comments that restate the code.
- **Comment voice** per `comments.md`: the owner's voice, terse, present tense, no AI tells, no process or requester references, nothing that restates the code, import dividers in the `// -- Label --` form.
- **ASCII**: every glyph hit is a finding, with its replacement from `comments.md` section 2.
- **Structure** per `code.md`: one primary thing per file, no growing god-component, logic out of the view.
- **Theme tokens**: a hardcoded chrome color is a finding; a color in a token or palette file is not.
- **Index coverage**: a new file no index covers means `.ai/indexes/` drifted. Name the index that should list it.

## 4. Report

Under 40 lines, in this shape:

```
Verdict: clean | minor | needs work
Scope: <what was scanned>, <N> files, <M> read

Must fix
- `path:line` - <rule> - <what to change>

Should fix
- `path:line` - <rule> - <what to change>

Docs drift
- `path` - <which index or overview is missing it>

Dispatch hint: <which findings are mechanical (haiku) and which need judgment (sonnet)>
```

Must fix: forbidden glyphs, process or requester references, hardcoded chrome colors, a comment that is wrong. Should fix: density off from the siblings, a comment that restates the code, a file drifting toward a monolith.
