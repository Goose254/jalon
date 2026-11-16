---
name: release-notes
description: Drafts release notes for a version from the delivery reports in .ai/roadmap/history/. Use when the owner prepares a release.
argument-hint: "<version> [since YYYY-MM-DD]"
---

# Draft release notes

Request: `$ARGUMENTS`. The rules are `.ai/standards/roadmap.md` section 4.

## 1. Range (you)

The notes cover every history folder dated after the last release. Take the date from the request if it gives one. Otherwise use the last tag's date (`git describe --tags --abbrev=0`, then `git log -1 --format=%as <tag>`; read-only). If there is no tag, ask the owner. List the matching folders; do not read the reports yourself.

## 2. Draft (doc-keeper, haiku)

Brief, in the packet form of `dispatching.md` section 4:

- **Task:** draft `.ai/docs/release-notes-<version>.md`.
- **Read first:** `.ai/standards/roadmap.md` and the reports in the listed folders. Nothing else.
- **Do:**
  - Group the entries into `New`, `Improved`, and `Fixed`.
  - Write one line per entry, in user terms: what the user can now do, or the symptom that is gone.
  - Take `fix-` entries from their `Symptom` line, in the user's words.
  - Leave out `refactor`, `chore`, and `docs` entries unless they change something a user notices.
- **Watch for:** no emoji. Release notes are the one place the owner may use them, and that is the owner's choice, never added on their behalf.
- **Report:** the file path and the count per group.

## 3. Hand over (you)

Read the draft against the reports, then give it to the owner. Once it is transferred to its final home, delete the draft.
