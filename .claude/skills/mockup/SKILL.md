---
name: mockup
description: Builds or revises a local HTML mockup in .ai/mockups/ from a question list, on the bundled template (scene and state switcher, theme toggle, annotation rail). Use when a UI decision needs the owner to see it before it is built.
argument-hint: "<topic-slug>"
---

# Build a mockup

Topic: `$ARGUMENTS`. The rules are `.ai/standards/mockups.md`; this skill is the procedure. Mockups stay local: never publish one, never commit one.

## 1. Brief (you)

From the study or plan, write:

- the questions the mockup must settle;
- one scene per question or flow, with its states;
- the constraints it must respect (what the platform or data cannot do);
- the stylesheet to copy tokens from, and the screen the new UI lives in.

**A revision of a reviewed mockup:** the builder first renames the reviewed `index.html` to `v<N>.html`, per `mockups.md` section 3.

## 2. Build (general-purpose agent, sonnet)

Brief, in the packet form of `dispatching.md` section 4:

- **Task:** build `.ai/mockups/$ARGUMENTS/index.html` from `${CLAUDE_SKILL_DIR}/assets/template.html`.
- **Read first:** `.ai/standards/essentials.md`, `.ai/standards/mockups.md`, `.ai/standards/comments.md`, the domain overview, the token stylesheet, and the components the screen uses today.
- **Do:**
  - Replace every `TOPIC`, `PATH`, and `FLOW NAME` placeholder.
  - Copy the real tokens into the two theme blocks.
  - Draw the real shell, and mark new UI with `is-new`.
  - Fill `SCENES` from the brief.
  - Add or update the mockup's line in `.ai/mockups/README.md`.
- **Watch for:** no network requests (no CDN, no web fonts), realistic content in the app's languages, ASCII in code and comments, annotations only in the rail.
- **Report:** under 15 lines: scenes built, anything the brief asked for that the platform cannot show.

## 3. Review (agent, sonnet; then you)

Dispatch a UX-lens review (the project's UX panel agent, or a general-purpose agent with the brief and `mockups.md`): does every scene answer its question, and is it faithful to the real app? Then open the file locally yourself and check it against the brief.

## 4. Owner review (you)

Give the owner the path to open. Their decisions go into the study or plan, and the README status follows `mockups.md` section 7. Once they accept it, it is binding for every UI dispatch of the feature (`mockups.md` section 8).
