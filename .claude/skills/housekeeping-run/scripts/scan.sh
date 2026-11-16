#!/usr/bin/env bash
# Lists the recently changed source files and flags what a housekeeping review should look at: comment density
# against sibling files, forbidden glyphs, process references in comments, hardcoded colors, long files, and
# files no index covers. Signals only; the review judges. Reads only, git included.
#
# Usage, from the project root: bash scan.sh [scope]
#   (none)   uncommitted changes, plus the commits on this branch that the main branch lacks
#   N        uncommitted changes, plus the last N commits
#   <path>   every source file under that path

set -u

scope=${1:-}
by_path=0
[ -n "$scope" ] && [ -e "$scope" ] && by_path=1

# -- Which files --

changed() {
  if [ "$by_path" = 1 ]; then
    find "$scope" -type f
    return
  fi
  git diff --name-only HEAD 2>/dev/null
  git ls-files --others --exclude-standard 2>/dev/null
  if [[ "$scope" =~ ^[0-9]+$ ]]; then
    git diff --name-only "HEAD~$scope" HEAD 2>/dev/null
  else
    local b base
    for b in main master; do
      if git rev-parse -q --verify "refs/heads/$b" >/dev/null 2>&1; then
        base=$(git merge-base HEAD "$b" 2>/dev/null) && git diff --name-only "$base" HEAD 2>/dev/null
        break
      fi
    done
  fi
}

# Comment syntax per extension; files with none are not source.
style() {
  case "${1##*.}" in
    ts|tsx|js|jsx|mjs|cjs|vue|svelte|java|c|h|cpp|hpp|cs|go|rs|swift|kt|kts|scala|dart|php|css|scss|less) echo slash ;;
    py|sh|bash|rb|pl|r|ps1|yml|yaml|toml) echo hash ;;
    sql|lua|hs) echo dash ;;
    *) echo none ;;
  esac
}

# Percentage of comment lines among the non-blank lines of a file.
density() {
  awk -v s="$2" '
    /^[[:space:]]*$/ { next }
    { n++ }
    s == "slash" && /^[[:space:]]*(\/\/|\/\*|\*)/ { c++ }
    s == "hash" && /^[[:space:]]*#/ && !(NR == 1 && /^#!/) { c++ }
    s == "dash" && /^[[:space:]]*--/ { c++ }
    END { if (n) printf "%d", 100 * c / n; else printf "0" }
  ' "$1"
}

comment_prefix() {
  case "$1" in
    slash) echo '(//|/\*|^[[:space:]]*\*)' ;;
    hash) echo '#' ;;
    dash) printf '%s\n' '--' ;;
  esac
}

glyphs=$'\xe2\x80[\x93\x94\x98\x99\x9c\x9d\xa2\xa6]|\xe2\x86[\x90-\x9f]|\xe2\x89[\xa4\xa5]|\xc3\x97|\xc2\xb7|\xf0\x9f'
process='(phase|step|slice|milestone) ?[0-9]|per (the )?(spec|study|plan|request)|as requested|the owner|per your|for now|temporary until|claude|chatgpt|ai[- ]generated'
colors='#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\('

files=$(changed | sed '/^$/d' | sort -u | grep -vE '(^|/)(\.ai|\.claude|node_modules|dist|build|vendor|\.git)/|\.min\.|lock(\.json)?$')

total=0
flagged=0
echo "| File | Lines | Comments % (siblings %) | Flags |"
echo "| --- | --- | --- | --- |"
while IFS= read -r f; do
  [ -f "$f" ] || continue
  s=$(style "$f")
  [ "$s" = none ] && continue
  total=$((total + 1))
  lines=$(wc -l < "$f" | tr -d ' ')
  d=$(density "$f" "$s")
  flags=""

  # Siblings: same folder, same extension; when the scope is a change set, not themselves part of it.
  sum=0
  count=0
  for g in "$(dirname "$f")"/*."${f##*.}"; do
    [ -f "$g" ] && [ "$g" != "$f" ] && [ "${g#./}" != "$f" ] || continue
    [ "$by_path" = 0 ] && printf '%s\n' "$files" | grep -qxF "${g#./}" && continue
    sum=$((sum + $(density "$g" "$s")))
    count=$((count + 1))
  done
  if [ "$count" -ge 2 ]; then
    avg=$((sum / count))
    sib="$avg"
    if [ "$lines" -gt 40 ] && [ "$d" = 0 ] && [ "$avg" -gt 0 ]; then
      flags="$flags no-comments;"
    elif [ $((d - avg)) -ge 5 ] && [ "$d" -gt $((avg * 2)) ]; then
      flags="$flags denser-than-siblings;"
    elif [ $((avg - d)) -ge 5 ] && [ $((d * 2)) -lt "$avg" ]; then
      flags="$flags sparser-than-siblings;"
    fi
  else
    sib="-"
  fi

  n=$(LC_ALL=C grep -cE "$glyphs" "$f")
  [ "$n" -gt 0 ] && flags="$flags glyphs:$n;"

  pre=$(comment_prefix "$s")
  n=$(grep -E -e "$pre" "$f" | grep -ciE -e "$process")
  [ "$n" -gt 0 ] && flags="$flags process-refs:$n;"

  case "$f" in
    *.css|*.scss|*.less|*.tsx|*.jsx|*.vue|*.svelte)
      case "$(basename "$f")" in
        *token*|*theme*|*palette*|*color*) ;;
        *)
          n=$(grep -cE "$colors" "$f")
          [ "$n" -gt 0 ] && flags="$flags colors:$n;"
          ;;
      esac
      ;;
  esac

  [ "$lines" -gt 300 ] && flags="$flags long;"

  if [ -d .ai/indexes ]; then
    covered=0
    p=$f
    grep -rqF -- "$p" .ai/indexes && covered=1
    while [ $covered = 0 ] && [ "${p%/*}" != "$p" ]; do
      p=${p%/*}
      grep -rqF -- "\`$p/\`" .ai/indexes && covered=1
    done
    [ $covered = 0 ] && flags="$flags not-indexed;"
  fi

  if [ -n "$flags" ]; then
    flagged=$((flagged + 1))
    echo "| \`$f\` | $lines | $d ($sib) |$flags |"
  fi
done <<< "$files"

echo
echo "scan: $total source file(s) in scope, $flagged flagged, $((total - flagged)) with no signal."
