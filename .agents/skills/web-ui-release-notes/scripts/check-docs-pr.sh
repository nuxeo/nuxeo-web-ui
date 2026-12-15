#!/usr/bin/env bash
# check-docs-pr.sh — what the nuxeo-documentation `governance` check will say about this branch,
# before you push it, plus the lines the Documentation team must add for you.
#
# Usage: scripts/check-docs-pr.sh [<base-ref>]        # default: origin/main
#
# Run inside the nuxeo-documentation clone, on the release-notes branch, with everything
# committed. It mirrors .github/workflows/governance.yml for a PR authored by a member of the
# `developers` team (which a Web UI engineer is):
#
#   rule 2  a new markdown file or folder needs an approval from editorial-reviewers or
#           admins-documentation AND one from developers      -> reported, not checkable here
#   rule 4  developers cannot change the front matter of an existing markdown file  -> FAIL
#   rule 5  developers cannot modify toc.yml or originids.json                      -> FAIL
#
# and this skill's own scope: release-notes paths only, nothing deleted or renamed.
# For every page the branch adds, it prints the toc.yml and originids.json entries to paste
# into the PR body — rule 5 means the Documentation team adds them in a PR of their own.
#
# It cannot check approvals (rules 1-3 are decided on GitHub). Exit 0 = the governance check
# will pass once the approvals are in. bash 3.2 compatible.
set -uo pipefail

BASE=${1:-origin/main}
fails=0
FAIL() { printf '  FAIL  %s\n' "$*"; fails=$((fails + 1)); }
WARN() { printf '  warn  %s\n' "$*"; }
OK()   { printf '  ok    %s\n' "$*"; }

TMP=$(mktemp -d "${TMPDIR:-/tmp}/rnpr.XXXXXX") || exit 3
trap 'rm -rf "$TMP"' EXIT INT TERM

git rev-parse --is-inside-work-tree >/dev/null 2>&1 || { echo "error: not inside a git work tree" >&2; exit 2; }
cd "$(git rev-parse --show-toplevel)" || exit 2

echo "== repository"
url=$(git remote get-url origin 2>/dev/null || true)
case "$url" in
  *nuxeo/nuxeo-documentation*) OK "origin is nuxeo/nuxeo-documentation" ;;
  *doc.nuxeo.com-content*) FAIL "origin is doc.nuxeo.com-content — Web UI release notes moved to nuxeo/nuxeo-documentation in 2026-11 (doc-repo.md)" ;;
  *) WARN "origin is '${url:-<none>}', not nuxeo/nuxeo-documentation" ;;
esac
if ! git rev-parse --verify -q "$BASE^{commit}" >/dev/null; then
  FAIL "base '$BASE' not found — run: git fetch origin main"
  printf -- '-----\n%s FAIL(s)\n' "$fails"; exit 1
fi
# The PR carries only what is committed. Sparse checkouts list nothing outside the cone here,
# which is fine: nothing outside it can have been changed either.
dirty=$(git status --porcelain --untracked-files=normal)
if [ -n "$dirty" ]; then
  FAIL "uncommitted changes — the PR contains only what is committed"
  printf '%s\n' "$dirty" | head -5 | sed 's/^/        /'
else
  OK "working tree clean"
fi
mb=$(git merge-base "$BASE" HEAD 2>/dev/null) \
  || { FAIL "no merge base with $BASE — a shallow clone lost it: git fetch --deepen=50 origin main"; printf -- '-----\n%s FAIL(s)\n' "$fails"; exit 1; }
[ "$mb" != "$(git rev-parse HEAD)" ] || { FAIL "HEAD has no commits on top of $BASE — nothing to raise"; printf -- '-----\n%s FAIL(s)\n' "$fails"; exit 1; }

# front <ref> <path> -> the front-matter block exactly as governance.yml reads it: only when the
# file OPENS with '---', up to the next '---'. Empty for a file that does not exist at <ref>.
front() { git show "$1:$2" 2>/dev/null | awk 'NR==1{ if ($0 !~ /^---\r?$/) exit; f=1; next } f&&/^---\r?$/{exit} f'; }

ALLOWED='^lts-20(25|23)/web-ui/web-ui/web-ui-release-notes(-[0-9]+-[0-9]+-[0-9]+)?/index\.md$'
echo
echo "== files in the PR (against the merge base with $BASE)"
git diff --name-status -M "$mb" HEAD > "$TMP/files"
: > "$TMP/added"; modified=0; guarded=0
while IFS="$(printf '\t')" read -r st a b; do
  [ -n "$st" ] || continue
  path=$a; kind=$st
  case "$st" in R*) path=$b; kind=R ;; C*) path=$b; kind=A ;; esac
  printf '  %-2s %s\n' "$kind" "$path"
  case "$path" in
    toc.yml|*/toc.yml|originids.json|*/originids.json)
      guarded=1
      FAIL "rule 5: developers cannot modify $path — the check fails the PR outright, whoever approves. Hand the Documentation team the lines below instead."
      continue ;;
  esac
  [[ $path =~ $ALLOWED ]] \
    || FAIL "outside the release-notes paths: $path — this repo holds every Nuxeo documentation area; scope the PR to lts-20{25,23}/web-ui/web-ui/web-ui-release-notes*/index.md"
  case "$kind" in
    D) FAIL "a release-notes PR never deletes a file: $path" ;;
    R) FAIL "a release-notes PR never renames a file: $a -> $path (and a rename changes the page's identity)" ;;
    A) case "$path" in *.md) printf '%s\n' "$path" >> "$TMP/added" ;; esac ;;
    M) case "$path" in
         lts-20[0-9][0-9]/web-ui/web-ui/web-ui-release-notes/index.md) ;;
         *) [[ $path =~ $ALLOWED ]] && FAIL "a release page is never edited by the next release's PR: $path — only the two index pages are modified (doc-repo.md, Scope discipline)" ;;
       esac
       case "$path" in
         *.md)
           modified=$((modified + 1))
           # Compared against the base TIP, exactly as the workflow does (pr.base.sha): if main
           # changed this file's front matter after you branched, an unchanged copy still fails.
           # diff, not $(…) = $(…): command substitution strips trailing newlines, so a blank line
           # added before the closing fence would compare equal here and still fail the workflow.
           if ! diff -q <(front "$BASE" "$path") <(front HEAD "$path") >/dev/null; then
             FAIL "rule 4: the front matter of $path differs from $BASE — developers cannot change the metadata of an existing file. Restore it (git show $BASE:$path), or rebase if main changed it."
           fi ;;
       esac ;;
  esac
done < "$TMP/files"

echo
echo "== governance, as the check will see a PR from a member of 'developers'"
nadd=$(wc -l < "$TMP/added" | tr -d ' ')
OK "rule 1: needs one approval from editorial-reviewers or admins-documentation — CODEOWNERS requests both teams automatically"
if [ "$nadd" -gt 0 ]; then
  OK "rule 2: $nadd new page(s), so ALSO one approval from a member of 'developers' — request a Web UI teammate for the technical review"
fi
[ "$modified" -gt 0 ] && OK "rule 4: checked the front matter of $modified modified page(s)" || true
[ "$guarded" = 1 ] || OK "rule 5: toc.yml and originids.json untouched"

if [ "$nadd" -gt 0 ]; then
  echo
  echo "== for the PR body: what the Documentation team must add (developers cannot — rule 5)"
  for lts in lts-2025 lts-2023; do
    grep "^$lts/" "$TMP/added" > "$TMP/add-$lts" || continue
    # newest first, like the toc: the release counter is N in 2025-N-0 and Z in 3-1-Z
    while read -r p; do
      d=$(basename "$(dirname "$p")"); s=${d#web-ui-release-notes-}
      case "$s" in 2025-*) c=${s#2025-}; c=${c%-0} ;; *) c=${s##*-} ;; esac
      printf '%s\t%s\n' "$c" "$p"
    done < "$TMP/add-$lts" | sort -t "$(printf '\t')" -k1,1nr | cut -f2 > "$TMP/sorted-$lts"
    echo
    echo "$lts/web-ui/web-ui/toc.yml — first children of \"web-ui-release-notes/index.md\" (newest first):"
    echo
    # The indent of the existing release children, so the lines paste in at the right depth.
    ind='          '
    if git show "$BASE:$lts/web-ui/web-ui/toc.yml" > "$TMP/toc" 2>/dev/null; then
      i=$(awk '/filepath: "web-ui-release-notes-[0-9]/{ match($0, /^ */); print substr($0, 1, RLENGTH); exit }' "$TMP/toc")
      [ -n "$i" ] && ind=$i
    fi
    echo '```yaml'
    while read -r p; do
      d=$(basename "$(dirname "$p")")
      printf '%s- filepath: "%s/index.md"\n' "$ind" "$d"
    done < "$TMP/sorted-$lts"
    echo '```'
    if [ -s "$TMP/toc" ]; then
      while read -r p; do
        d=$(basename "$(dirname "$p")")
        grep -qF "\"$d/index.md\"" "$TMP/toc" && WARN "$lts toc.yml on $BASE already lists $d — nothing to add for it"
      done < "$TMP/sorted-$lts"
    fi
    echo
    echo "$lts/originids.json — one document entry per new page:"
    echo
    echo '| path | origin_id |'
    echo '|---|---|'
    while read -r p; do
      oid=$(front HEAD "$p" | sed -n 's/^"ft:originId": "\(.*\)"$/\1/p')
      [ -n "$oid" ] || FAIL "$p has no \"ft:originId\" in its front matter"
      printf '| `%s` | `%s` |\n' "${p#"$lts"/}" "${oid:-?}"
    done < "$TMP/sorted-$lts"
  done
fi

echo
printf -- '-----\n'
if [ "$fails" = 0 ]; then
  echo "governance-clean — the check will pass once the approvals above are in"
else
  printf '%s FAIL(s) — the governance check would reject this PR\n' "$fails"; exit 1
fi
