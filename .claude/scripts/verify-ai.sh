#!/usr/bin/env bash
# Checks .ai/ and .claude/ against the layout rules and prints every failure. Run by the migration, by the
# skills that reshape .ai/, and safe to run any time as a health check. Reads only. Exit 0 when clean, 1 on failure.
#
# Usage, from the project root: bash .claude/scripts/verify-ai.sh [memory-dir]

set -u

mem=${1:-}
fails=0
warns=0
fail() { echo "FAIL  $*"; fails=$((fails + 1)); }
warn() { echo "WARN  $*"; warns=$((warns + 1)); }

[ -f .ai/master-prompt.md ] || { echo "FAIL  no .ai/master-prompt.md: not a migrated project root"; exit 1; }

# Paths that hold records or leftovers, not live docs.
skip='^\.ai/(docs/migration|_migration-backup|roadmap/history)/'

# -- Old path references --

# The old toolkit's own paths. docs/archive and docs/mockups are only stale when the project has no such folder of its own.
stale='\.claude/standards|(code|comment|documenting|dispatching|mockup)-standards\.md|docs/app-(index|overview|roadmap)|META-PROMPT|\.claude/breakroom'
[ -e docs/archive ] || stale="$stale|docs/archive"
[ -e docs/mockups ] || stale="$stale|docs/mockups"
targets=()
for t in .ai .claude/agents .claude/skills CLAUDE.md CLAUDE.local.md .claude/CLAUDE.md; do [ -e "$t" ] && targets+=("$t"); done
[ -n "$mem" ] && [ -d "$mem" ] && targets+=("$mem")
while IFS= read -r hit; do
  fail "old path reference: $hit"
done < <(grep -rnE "$stale" "${targets[@]}" 2>/dev/null | grep -vE "$skip")

# -- Forbidden glyphs: dashes, smart quotes, ellipsis, bullets, arrows, comparison and multiplication signs, emoji --

glyphs=$'\xe2\x80[\x93\x94\x98\x99\x9c\x9d\xa2\xa6]|\xe2\x86[\x90-\x9f]|\xe2\x89[\xa4\xa5]|\xc3\x97|\xc2\xb7|\xf0\x9f'
while IFS= read -r hit; do
  case "$hit" in
    .ai/breakroom/*|.ai/mockups/*) warn "non-ASCII glyph: ${hit:0:160}" ;;
    *) fail "non-ASCII glyph: ${hit:0:160}" ;;
  esac
done < <(LC_ALL=C grep -rnE "$glyphs" .ai .claude/agents 2>/dev/null | grep -vE "$skip")

# -- Budgets, in characters: what a file costs in context, whatever its line wrapping --

budget() {
  [ -f "$1" ] || return 0
  local n
  n=$(wc -m < "$1" | tr -d ' ')
  [ "$n" -le "$2" ] || fail "$1 is $n characters, over its $2-character budget: split or trim it"
}
budget .ai/indexes/root-index.md 4000
budget .ai/overview/root-overview.md 4000
budget .ai/indexes/shared.md 12000
budget .ai/overview/general.md 12000
budget .ai/overview/tech-stack.md 8000
budget .ai/roadmap/roadmap.md 12000
while IFS= read -r f; do budget "$f" 12000; done < <(find .ai/indexes .ai/overview -mindepth 2 -name '*.md' 2>/dev/null)
while IFS= read -r f; do
  case "$(basename "$f")" in fix-*) budget "$f" 2000 ;; *) budget "$f" 4000 ;; esac
done < <(find .ai/roadmap/history -type f -name '*.md' 2>/dev/null)

# -- Mirroring: overview/ and indexes/ hold the same domain folders --

idx=$(cd .ai/indexes 2>/dev/null && find . -mindepth 1 -type d ! -path './shared' ! -path './shared/*' | sort)
ovr=$(cd .ai/overview 2>/dev/null && find . -mindepth 1 -type d | sort)
while IFS= read -r d; do [ -n "$d" ] && fail "indexes/${d#./}/ has no mirror in overview/"; done \
  < <(comm -23 <(printf '%s\n' "$idx") <(printf '%s\n' "$ovr"))
while IFS= read -r d; do [ -n "$d" ] && fail "overview/${d#./}/ has no mirror in indexes/"; done \
  < <(comm -13 <(printf '%s\n' "$idx") <(printf '%s\n' "$ovr"))

# -- Routing: every domain file exists and its parent routes to it --

route_check() {
  local tree=$1 file=$2 root=$3 d parent
  while IFS= read -r d; do
    [ -n "$d" ] || continue
    d=${d#./}
    [ -f ".ai/$tree/$d/$file" ] || { fail ".ai/$tree/$d/ has no $file"; continue; }
    parent=$(dirname "$d")
    if [ "$parent" = "." ]; then
      grep -qF "$tree/$d/$file" ".ai/$tree/$root" || fail ".ai/$tree/$root does not route to $tree/$d/$file"
    else
      grep -qF "$(basename "$d")/$file" ".ai/$tree/$parent/$file" 2>/dev/null \
        || fail ".ai/$tree/$parent/$file does not route to its sub-domain $(basename "$d")"
    fi
  done
}
route_check indexes index.md root-index.md < <(printf '%s\n' "$idx")
route_check overview overview.md root-overview.md < <(printf '%s\n' "$ovr")

# -- Index entries point to paths that exist --

while IFS= read -r f; do
  while IFS= read -r p; do
    case "$p" in
      indexes/*|overview/*|roadmap/*|docs/*|mockups/*|standards/*) target=".ai/$p" ;;
      *) target=$p ;;
    esac
    [ -e "${target%/}" ] || fail "$f points to a missing path: $p"
  done < <(grep -oE '`[^` <>*]+/[^` <>*]*`' "$f" | tr -d '`')
done < <(find .ai/indexes -name '*.md' 2>/dev/null)

# -- History naming --

while IFS= read -r f; do
  rel=${f#.ai/roadmap/history/}
  echo "$rel" | grep -qE '^[0-9]{4}-[0-9]{2}-[0-9]{2}/(feat|fix|refactor|perf|docs|chore)-[a-z0-9]+(-[a-z0-9]+)*\.md$' \
    || fail "history file breaks the naming rule (YYYY-MM-DD/<type>-<slug>.md): $f"
done < <(find .ai/roadmap/history -type f ! -name .gitkeep 2>/dev/null)

# -- Template placeholders left unfilled --

for f in .ai/indexes/root-index.md .ai/indexes/shared.md .ai/overview/root-overview.md .ai/overview/general.md \
         .ai/overview/tech-stack.md .ai/roadmap/roadmap.md; do
  [ -f "$f" ] && grep -qE '<[a-z][^>]*>' "$f" && warn "$f still holds template placeholders"
done

# -- Migration inventory --

if [ -f .ai/docs/migration/inventory.md ]; then
  while IFS= read -r row; do fail "inventory row still pending: $row"; done \
    < <(grep '| pending |' .ai/docs/migration/inventory.md)
fi

# -- Agents and hooks --

for f in .claude/agents/*.md; do
  [ -f "$f" ] || continue
  awk 'NR == 1 && /^---/ { f = 1; next } f && /^---/ { exit } f' "$f" | grep -qE '^model:[[:space:]]*[a-z]' || fail "$f has no model in its frontmatter"
done
for h in require-agent-model require-readonly-git; do
  [ -f ".claude/hooks/$h.sh" ] || fail ".claude/hooks/$h.sh is missing"
  grep -qF "$h.sh" .claude/settings.json 2>/dev/null || fail ".claude/settings.json does not register $h.sh"
done

# -- Git: .ai/ is ignored and untracked --

grep -qxE '/?\.ai/?' .gitignore 2>/dev/null || fail ".gitignore does not ignore .ai/"
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  n=$(git ls-files -- .ai | wc -l | tr -d ' ')
  [ "$n" = 0 ] || fail "$n files under .ai/ are tracked by git: the owner should untrack them"
fi

# -- Summary --

echo
echo "verify: $fails failure(s), $warns warning(s)."
[ "$fails" = 0 ]
