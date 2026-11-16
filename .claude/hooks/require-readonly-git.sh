#!/usr/bin/env bash
# PreToolUse hook on the shell tools. Sorts every git subcommand of a command into three groups:
#   read-only           passes through
#   gated               init, add, commit, pull, fetch, remote, branch, switch: the owner is asked to
#                       confirm the command before it runs
#   anything else       refused, push included (the owner pushes himself) and unknown subcommands too,
#                       so a new write command cannot slip through
# A commit that names another author or carries an attribution trailer is refused: commits are in the
# owner's name only (.ai/standards/essentials.md section 4).

input=$(cat)
cmd=$(printf '%s' "$input" | grep -oE '"command"[[:space:]]*:[[:space:]]*"([^"\\]|\\.)*"')
[ -z "$cmd" ] && exit 0

readonly_subs=' status diff log show blame ls-files ls-tree rev-parse rev-list grep describe shortlog cat-file name-rev merge-base for-each-ref show-ref reflog whatchanged help version '
gated_subs=' init add commit pull fetch remote branch switch '

# Each git invocation, skipping global options such as -C <path> or --no-pager, down to its subcommand.
subs=$(printf '%s' "$cmd" \
  | grep -oE '(^|[^[:alnum:]_./-])git([[:space:]]+(-C|-c|--git-dir|--work-tree)[[:space:]]+(\\"[^"\\]*\\"|[^[:space:]]+)|[[:space:]]+-[^[:space:]]+)*[[:space:]]+[a-z][a-z-]*' \
  | grep -oE '[a-z][a-z-]*$')

gated=
for sub in $subs; do
  case "$readonly_subs" in *" $sub "*) continue ;; esac
  case "$gated_subs" in
    *" $sub "*) gated="$gated $sub" ;;
    *)
      echo "Refused: 'git $sub' is neither read-only nor one of the writes the owner can approve (.ai/standards/essentials.md section 4). Use plain file operations, or ask the owner to run it." >&2
      exit 2
      ;;
  esac
done

[ -z "$gated" ] && exit 0

case "$gated" in
  *" commit"*)
    if printf '%s' "$cmd" | grep -Eiq 'co-authored-by|generated with|[[:space:]]--author|GIT_(AUTHOR|COMMITTER)_'; then
      echo "Refused: commits are in the owner's name only. Drop the author override or the attribution trailer (.ai/standards/essentials.md section 4)." >&2
      exit 2
    fi
    ;;
esac

case "$gated" in
  *" push"*)
    if printf '%s' "$cmd" | grep -Eq '[[:space:]](--force[a-z-]*|-[a-zA-Z]*f[a-zA-Z]*|--mirror|--delete)([[:space:]"=]|$)'; then
      echo "Refused: a forced or deleting push rewrites the remote. That one is the owner's to run (.ai/standards/essentials.md section 4)." >&2
      exit 2
    fi
    ;;
esac

printf '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Git write (%s ): runs only with the owner'"'"'s approval (.ai/standards/essentials.md section 4)."}}\n' "$gated"
exit 0
