#!/usr/bin/env bash
# resolve-release.sh — work out which release you are writing, and everything derived from it.
#
# Usage:
#   scripts/resolve-release.sh                # auto-detect from the release branches
#   scripts/resolve-release.sh 2025.20.0      # pin either line's version, derive its pair
#   scripts/resolve-release.sh 3.1.35         # ... in either direction
#
# Run from the directory holding nuxeo-web-ui and nuxeo-elements as siblings, or set
# NX_WEBUI / NX_ELEMENTS. Prints, per LTS line: version, last stable tag, the page's path in
# nuxeo/nuxeo-documentation, its origin id, the outgoing version whose page must already exist,
# and the docs.hyland.com link.
#
# Nothing here touches Jira. Confirm the version against `unreleasedVersions()` yourself.
# bash 3.2 compatible (macOS default).
set -uo pipefail

WEBUI=${NX_WEBUI:-nuxeo-web-ui}
ELEMENTS=${NX_ELEMENTS:-nuxeo-elements}
fail=0
note() { printf '  %s\n' "$*"; }
bad()  { printf '  !! %s\n' "$*"; fail=1; }

# Reports the bare version, and whether package.json actually carried -SNAPSHOT. A branch
# holding a bare released version is mid-promotion: its version is the release that just
# shipped, not the next one.
snapshot() { # <repo> <branch> -> "<version> <SNAPSHOT|BARE>" ('' if unreadable)
  git -C "$1" show "origin/$2:package.json" 2>/dev/null \
    | python3 -c 'import json,sys
try:
    v = json.load(sys.stdin)["version"]
    print(v.replace("-SNAPSHOT",""), "SNAPSHOT" if v.endswith("-SNAPSHOT") else "BARE")
except Exception: pass' 2>/dev/null
}
lasttag() { # <repo> <glob> -> newest stable tag
  git -C "$1" tag --list "$2" --sort=-v:refname 2>/dev/null \
    | grep -vE -- '-(rc|alpha|beta|SNAPSHOT)' | head -1
}
# The release counter is the segment that increments every release: N in 2025.N.0, Z in 3.1.Z.
# NOT simply the last segment — the last segment of 2025.N.0 is always 0.
counter() { case "$1" in 2025.*) v=${1#2025.}; printf '%s' "${v%.0}" ;; *) printf '%s' "${1##*.}" ;; esac; }

for r in "$WEBUI" "$ELEMENTS"; do
  # Ask git, do not stat '.git'. In a linked worktree '.git' is a FILE pointing at the parent's
  # gitdir, so a directory test rejects a perfectly usable checkout — and this repo's own agent
  # workflows hand out worktrees (see fix-nuxeo-web-ui-bug/scripts/new-ticket-workspace.sh).
  git -C "$r" rev-parse --is-inside-work-tree >/dev/null 2>&1 \
    || bad "not a git work tree: $r (set NX_WEBUI / NX_ELEMENTS)"
done
[ "$fail" = 1 ] && exit 1

# The versions are read from origin/<branch>, so stale remote-tracking refs would silently
# resolve the PREVIOUS release pair. Refresh them first.
#
# Name the destination refs explicitly. `fetch origin <branch>` only updates the
# remote-tracking ref as an opportunistic side effect of the configured refspec, so in a
# single-branch clone the second branch's ref is never created and snapshot() reads nothing
# from it.
for r in "$WEBUI" "$ELEMENTS"; do
  git -C "$r" fetch origin --quiet \
    "+refs/heads/lts-2025:refs/remotes/origin/lts-2025" \
    "+refs/heads/maintenance-3.1.x:refs/remotes/origin/maintenance-3.1.x" 2>/dev/null || STALE=1
done

# A failed refresh must not be survivable in auto-detect mode: warning and then printing OK
# would produce exactly the wrong answer the refresh exists to prevent.
if [ "${STALE:-0}" = 1 ]; then
  if [ -n "${1:-}" ]; then
    printf '  !! could not fetch origin. The pinned version is unaffected; LAST-TAG may be stale.\n'
  elif [ "${NX_ALLOW_STALE:-0}" = 1 ]; then
    printf '  !! could not fetch origin, and NX_ALLOW_STALE=1 — continuing from possibly stale refs.\n'
    printf '     The resolved pair MAY BE THE PREVIOUS RELEASE. Confirm against Jira before drafting.\n'
  else
    bad "could not fetch origin in one or both repos, so auto-detection cannot be trusted: stale remote-tracking refs resolve the PREVIOUS release pair. Fix connectivity, pass the version explicitly (e.g. $(basename "$0") 2025.20.0), or set NX_ALLOW_STALE=1 to override deliberately."
    exit 1
  fi
fi

echo "== snapshot versions on the release branches"
read -r w25 w25k <<< "$(snapshot "$WEBUI" lts-2025)"
read -r w31 w31k <<< "$(snapshot "$WEBUI" maintenance-3.1.x)"
read -r e25 e25k <<< "$(snapshot "$ELEMENTS" lts-2025)"
read -r e31 e31k <<< "$(snapshot "$ELEMENTS" maintenance-3.1.x)"
# NOTE: do not use `set --` here; it would clear "$@" and discard a pinned version argument.
check_kind() { # <kind> <repo-label> <branch>
  if [ "${1:-}" = "BARE" ]; then
    bad "$2 $3: package.json holds a bare version, not <next>-SNAPSHOT — that branch is mid-promotion, so this is the release that just shipped. Stop and report it."
  fi
  return 0
}
check_kind "${w25k:-}" "$(basename "$WEBUI")"    lts-2025
check_kind "${w31k:-}" "$(basename "$WEBUI")"    maintenance-3.1.x
check_kind "${e25k:-}" "$(basename "$ELEMENTS")" lts-2025
check_kind "${e31k:-}" "$(basename "$ELEMENTS")" maintenance-3.1.x
printf '  %-16s %-18s %s\n' "$(basename "$WEBUI")"    lts-2025          "${w25:-<unreadable>}"
printf '  %-16s %-18s %s\n' "$(basename "$WEBUI")"    maintenance-3.1.x "${w31:-<unreadable>}"
printf '  %-16s %-18s %s\n' "$(basename "$ELEMENTS")" lts-2025          "${e25:-<unreadable>}"
printf '  %-16s %-18s %s\n' "$(basename "$ELEMENTS")" maintenance-3.1.x "${e31:-<unreadable>}"

[ -n "$w25" ] && [ "$w25" = "$e25" ] || bad "lts-2025: web-ui='$w25' elements='$e25' — the repos disagree or a value is missing. The promotion cycle is mid-flight: stop and report it, do not pick one."
[ -n "$w31" ] && [ "$w31" = "$e31" ] || bad "maintenance-3.1.x: web-ui='$w31' elements='$e31' — same: stop and report it."

V2025=$w25; V31=$w31
if [ -n "${1:-}" ]; then           # a pinned version: accept either line, derive the other
  # Anchored regex, not a glob: '3.1.[0-9]*' would accept 3.1.35.1 and silently yield 2025.-14.0.
  # [1-9][0-9]* not [0-9]+: a padded segment such as 2025.08.0 or 3.1.035 is not a real version,
  # and bash would read it as octal — erroring on 08/09, or deriving the wrong pair from 035.
  # Deriving the twin only works where the +15 offset is known to hold, which is 2025.3.0 /
  # 3.1.18 onward (SKILL.md). Below that the pair is whatever the mapping page says, so refuse
  # rather than return an arithmetic guess that looks authoritative.
  if [[ $1 =~ ^2025\.([1-9][0-9]*)\.0$ ]]; then
    if [ "${BASH_REMATCH[1]}" -lt 3 ]; then
      bad "'$1' predates 2025.3.0, where the +15 offset starts; read the LTS mapping page for its pair"; exit 1
    fi
    V2025=$1; V31="3.1.$(( ${BASH_REMATCH[1]} + 15 ))"
  elif [[ $1 =~ ^3\.1\.([1-9][0-9]*)$ ]]; then
    V31=$1
    if [ "${BASH_REMATCH[1]}" -lt 18 ]; then
      bad "'$1' predates 3.1.18, where the +15 offset starts; read the LTS mapping page for its pair"; exit 1
    fi
    V2025="2025.$(( ${BASH_REMATCH[1]} - 15 )).0"
  else
    bad "'$1' is not a release version — expected 2025.N.0 or 3.1.Z, with no zero padding"; exit 1
  fi
fi
[ -n "$V2025" ] && [ -n "$V31" ] || { bad "could not resolve a version pair"; exit 1; }

# Guard both paths, not just the pinned one: an auto-detected version comes straight from
# package.json and would otherwise reach the arithmetic below unchecked, where a padded
# segment is read as octal.
[[ $V2025 =~ ^2025\.[1-9][0-9]*\.0$ ]] \
  || { bad "'$V2025' is not a canonical 2025.N.0 version (no zero padding) — refusing to derive a release from it"; exit 1; }
[[ $V31 =~ ^3\.1\.[1-9][0-9]*$ ]] \
  || { bad "'$V31' is not a canonical 3.1.Z version (no zero padding) — refusing to derive a release from it"; exit 1; }

n=$(counter "$V2025"); z=$(counter "$V31")
[ "$z" = "$((n + 15))" ] || bad "pair looks wrong: $V2025 <-> $V31 (expected 3.1.$((n + 15))). The LTS mapping Confluence page is authoritative — read it."

echo
echo "== resolved — docs repo nuxeo/nuxeo-documentation, branch main, one PR for both lines"
printf '  %-10s %-10s %-11s %s\n' LINE VERSION LAST-TAG PAGE
for spec in "LTS 2025|$V2025|v2025.*|lts-2025|nuxeo_nxdoc_" "LTS 2023|$V31|v3.1.*|lts-2023|nuxeo_nxdoc_2023_"; do
  IFS='|' read -r line ver glob lts pfx <<< "$spec"
  printf '  %-10s %-10s %-11s %s\n' "$line" "$ver" "$(lasttag "$WEBUI" "$glob")" \
    "$lts/web-ui/web-ui/web-ui-release-notes-${ver//./-}/index.md"
  printf '  %-33s origin id: %s\n' "" "${pfx}web-ui-release-notes-${ver//./-}_index"
done
# The outgoing release is the one this release moves into "Previous Release Notes". Its page
# must already exist in the docs repo: the 2026-11 migration skipped every page that was hidden
# at the time, so check rather than assume (references/doc-repo.md, "Migration gap").
P2025="2025.$((n - 1)).0"; P31="3.1.$((z - 1))"

echo
echo "== next"
note "Outgoing versions:   $P2025 / $P31 — confirm both pages exist in the docs repo:"
note "                     lts-2025/web-ui/web-ui/web-ui-release-notes-${P2025//./-}/index.md"
note "                     lts-2023/web-ui/web-ui/web-ui-release-notes-${P31//./-}/index.md"
note "Confirm the version: project in (WEBUI, ELEMENTS) AND fixVersion in unreleasedVersions()"
note "Scope buckets:       fixVersion = \"$V2025\"   and   fixVersion = \"$V31\""
note "Live links (they redirect to /r/deeplink/unresolved until the Documentation team publishes):"
note "  https://docs.hyland.com/access?ft:originId=nuxeo_nxdoc_web-ui-release-notes-${V2025//./-}_index"
note "  https://docs.hyland.com/access?ft:originId=nuxeo_nxdoc_2023_web-ui-release-notes-${V31//./-}_index"

echo
if [ "$fail" = 0 ]; then echo OK; else echo "PROBLEMS ABOVE — resolve before drafting"; exit 1; fi
