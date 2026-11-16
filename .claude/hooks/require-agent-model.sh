#!/usr/bin/env bash
# PreToolUse hook on the Agent tool: refuses any dispatch that does not name its model.
# Without an explicit model the subagent inherits the Manager's, the most expensive tier.
# Forks always inherit the parent's model, so they pass through.

input=$(cat)

if printf '%s' "$input" | grep -Eq '"subagent_type"[[:space:]]*:[[:space:]]*"fork"'; then
  exit 0
fi

if printf '%s' "$input" | grep -Eq '"model"[[:space:]]*:[[:space:]]*"[^"]+"'; then
  exit 0
fi

echo "Dispatch refused: pass an explicit model (haiku, sonnet, or opus), chosen per .ai/standards/dispatching.md section 3." >&2
exit 2
