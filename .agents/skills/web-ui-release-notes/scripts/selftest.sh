#!/usr/bin/env bash
# selftest.sh — run lint-page.sh, check-docs-pr.sh and resolve-release.sh against inputs
# designed to break them.
#
# Why this exists: these scripts are the only automated content check in the release-notes
# pipeline, and nothing in the repo's CI executes them — prettier globs **/*.{js,html} and
# eslint matches only .cursor/skills/**/scripts/**/*.js, so a .sh file is never run. Every
# defect found in review so far has been a check that could not fail: a presence test where a
# count was needed, an alternation that always matched, a padded number read as octal that
# errored out while the script still printed "clean". Reading bash does not find those. Running
# it against hostile input does.
#
# Usage: scripts/selftest.sh            # exits 0 only if every case behaves as asserted
# bash 3.2 compatible. No network.
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
LINT="$HERE/lint-page.sh"
RESOLVE="$HERE/resolve-release.sh"
PRCHECK="$HERE/check-docs-pr.sh"

WORK=$(mktemp -d "${TMPDIR:-/tmp}/rnselftest.XXXXXX") || exit 3
trap 'rm -rf "$WORK"' EXIT INT TERM

pass=0; fail=0
# verdict <description> <expect> <got> <rc> <out> [reason] — shared by every assert below.
# The reason pins WHY it failed: a negative case that fails for an unrelated reason is a test
# that passes without testing anything.
verdict() {
  local desc=$1 expect=$2 got=$3 rc=$4 out=$5 reason=${6:-}
  if [ "$got" != "$expect" ]; then
    printf '  FAIL  %s — expected %s, got %s (exit %s)\n' "$desc" "$expect" "$got" "$rc"
    printf '%s\n' "$out" | sed 's/^/          /' | head -14
    fail=$((fail + 1)); return
  fi
  if [ -n "$reason" ] && ! printf '%s' "$out" | grep -qF -- "$reason"; then
    printf '  FAIL  %s — %s, but not for the expected reason (%s)\n' "$desc" "$got" "$reason"
    printf '%s\n' "$out" | sed 's/^/          /' | head -14
    fail=$((fail + 1)); return
  fi
  printf '  ok    %s\n' "$desc"; pass=$((pass + 1))
}
# assert <description> <clean|fails> [--because <text>] <lint args...>
assert() {
  local desc=$1 expect=$2; shift 2
  local reason=""; if [ "${1:-}" = "--because" ]; then reason=$2; shift 2; fi
  local out rc got=clean
  out=$("$LINT" "$@" 2>&1); rc=$?; [ "$rc" -ne 0 ] && got=fails
  verdict "$desc" "$expect" "$got" "$rc" "$out" "$reason"
}
# assert_resolve <description> <ok|rejected> <arg> [expected-reason]
# The reason matters: without two sibling repos the script exits 1 for EVERY argument, so an
# exit-code-only assertion would pass for the wrong cause.
assert_resolve() {
  local desc=$1 expect=$2 arg=$3 reason=${4:-}
  local out rc got=ok
  out=$(NX_WEBUI="$WORK/repo/nuxeo-web-ui" NX_ELEMENTS="$WORK/repo/nuxeo-elements" \
        "$RESOLVE" "$arg" 2>&1); rc=$?; [ "$rc" -ne 0 ] && got=rejected
  verdict "$desc" "$expect" "$got" "$rc" "$out" "$reason"
}
# assert_pr <description> <clean|fails> <repo> [--because <text>]
assert_pr() {
  local desc=$1 expect=$2 repo=$3; shift 3
  local reason=""; if [ "${1:-}" = "--because" ]; then reason=$2; shift 2; fi
  local out rc got=clean
  out=$(cd "$repo" && "$PRCHECK" 2>&1); rc=$?; [ "$rc" -ne 0 ] && got=fails
  verdict "$desc" "$expect" "$got" "$rc" "$out" "$reason"
}

# edit <file> <sed-script> / awkin <file> <awk-program> — mutate a fixture in place (BSD + GNU)
edit()  { sed "$2" "$1" > "$1.t" && mv "$1.t" "$1"; }
awkin() { awk "$2" "$1" > "$1.t" && mv "$1.t" "$1"; }

# --- fixtures -------------------------------------------------------------------
DOCS_URL='https://docs.hyland.com/access?ft:originId='
pfx_of() { case "$1" in 2025-*) printf 'nuxeo_nxdoc_' ;; *) printf 'nuxeo_nxdoc_2023_' ;; esac; }
lts_of() { case "$1" in 2025-*) printf 'lts-2025' ;; *) printf 'lts-2023' ;; esac; }
pg() { printf '%s/%s/web-ui/web-ui/web-ui-release-notes-%s/index.md' "$1" "$(lts_of "$2")" "$2"; }
ix() { printf '%s/%s/web-ui/web-ui/web-ui-release-notes/index.md' "$1" "$2"; }

# page <root> <slug> — a minimal page that must lint clean. Every negative case is this file,
# mutated once.
page() {
  local f ver line pfx
  f=$(pg "$1" "$2"); ver=$(printf '%s' "$2" | tr - .); pfx=$(pfx_of "$2")
  case "$2" in 2025-*) line="LTS 2025" ;; *) line="LTS 2023" ;; esac
  mkdir -p "$(dirname "$f")"
  cat > "$f" <<EOF
---
"ft:title": "Version $ver"
"ft:originId": "${pfx}web-ui-release-notes-${2}_index"
---

!!! Tip
    **Release Notes:** This page mentions what's new. Refer to the [upgrade notes](${DOCS_URL}${pfx}web-ui-upgrade-notes_index) to transition to this version.

## What’s New in Web UI for $line (Version $ver)

**User Experience Improvements**

- ***Improved Document Import:***
    - Users can now import documents without the dialog closing early.

<br>
EOF
}
# index <root> <new-slug> <prev-slug> — a valid index for that release: the new page's body
# copied under Recently Released Changes, a pre-staged commented row for it, and the outgoing
# release as the first table row. The new page must exist first.
index() {
  local root=$1 new=$2 prev=$3 lts pfx f
  lts=$(lts_of "$new"); pfx=$(pfx_of "$new"); f=$(ix "$root" "$lts")
  mkdir -p "$(dirname "$f")"
  {
    printf -- '---\n"ft:title": "Web UI Release Notes"\n"ft:originId": "%sweb-ui-release-notes_index"\n---\n\n' "$pfx"
    printf '!!! Tip\n    **Release Notes:** This page mentions what'"'"'s new. Refer to the [upgrade notes](%s%sweb-ui-upgrade-notes_index) to transition to this version.\n\n' "$DOCS_URL" "$pfx"
    printf '## Recently Released Changes\n\n'
    awk 'index($0,"## What’s New")==1{f=1} f' "$(pg "$root" "$new")"
    printf '\n## Previous Release Notes\n\n'
    printf '<!--\n<tr>\n<td><a href="%s%sweb-ui-release-notes-%s_index">Web UI %s</a></td>\n<td>User Experience Improvements</td>\n</tr>\n-->\n\n' \
      "$DOCS_URL" "$pfx" "$new" "$(printf '%s' "$new" | tr - .)"
    printf '<table width="75%%" border="1" cellpadding="10" cellspacing="0">\n<thead>\n<tr>\n<th>Version</th>\n<th>Summary</th>\n</tr>\n</thead>\n<tbody>\n'
    printf '<tr>\n<td><a href="%s%sweb-ui-release-notes-%s_index">Web UI %s</a></td>\n<td>Search &amp; Export Improvements</td>\n</tr>\n' \
      "$DOCS_URL" "$pfx" "$prev" "$(printf '%s' "$prev" | tr - .)"
    printf '</tbody>\n</table>\n'
  } > "$f"
}

G="$WORK/good"; page "$G" 2025-24-0; page "$G" 3-1-39
P25=$(pg "$G" 2025-24-0); P31=$(pg "$G" 3-1-39)

echo "== positive controls (these must stay clean, or every negative below is meaningless)"
assert "a valid 2025.24.0 page"                 clean "$P25"
assert "the matching 2025.24.0 / 3.1.39 pair"   clean "$P25" "$P31"

echo
echo "== slug, folder and file layout"
for s in 2025-08-0 3-1-035 2025-20-1; do
  D="$WORK/slug$s"; page "$D" "$s"
  assert "malformed slug $s (octal trap / extra segment)" fails --because "no zero padding" "$(pg "$D" "$s")"
done
D="$WORK/junk"; page "$D" banana
assert "non-version slug"                       fails --because "neither a 2025-N-0" "$(pg "$D" banana)"
D="$WORK/oldlayout"; mkdir -p "$D"; cp "$P25" "$D/web-ui-release-notes-2025-24-0.md"
assert "old-repo file layout (<slug>.md)"       fails --because "old doc.nuxeo.com-content layout" "$D/web-ui-release-notes-2025-24-0.md"
for to in lts-2023/web-ui/web-ui lts-2027/web-ui/web-ui lts-2025/server/server lts-2025/web-ui lts-2025/web-ui/web-ui/web-ui; do
  D="$WORK/move$(printf '%s' "$to" | tr -cd 'a-z0-9')"; page "$D" 2025-24-0
  mkdir -p "$D/$to" && mv "$D/lts-2025/web-ui/web-ui/web-ui-release-notes-2025-24-0" "$D/$to/"
  case "$to" in
    lts-2023*) why="belongs under lts-2025/, found under lts-2023/" ;;
    lts-2027*) why="not lts-2027/" ;;
    *)         why="web-ui/web-ui" ;;
  esac
  assert "2025.24.0 page under $to/"            fails --because "$why" "$D/$to/web-ui-release-notes-2025-24-0/index.md"
done

echo
echo "== front matter"
D="$WORK/fmhidden"; page "$D" 2025-24-0; awkin "$(pg "$D" 2025-24-0)" 'NR==3{print; print "hidden: true"; next} {print}'
assert "an old-site key (hidden:) in the front matter" fails --because "doc.nuxeo.com-content keys" "$(pg "$D" 2025-24-0)"
D="$WORK/fmorigin"; page "$D" 2025-24-0; edit "$(pg "$D" 2025-24-0)" 's/"nuxeo_nxdoc_web-ui-release-notes-2025-24-0_index"/"nuxeo_nxdoc_2023_web-ui-release-notes-2025-24-0_index"/'
assert "LTS 2023 origin-id prefix on an LTS 2025 page" fails --because "expected \"ft:originId\"" "$(pg "$D" 2025-24-0)"
D="$WORK/fmtitle"; page "$D" 2025-24-0; edit "$(pg "$D" 2025-24-0)" 's/"Version 2025.24.0"/"Version 2025.24"/'
assert "wrong ft:title"                         fails --because "expected \"ft:title\"" "$(pg "$D" 2025-24-0)"
D="$WORK/fmunquoted"; page "$D" 2025-24-0; edit "$(pg "$D" 2025-24-0)" 's/^"ft:title": "\(.*\)"$/ft:title: \1/'
assert "unquoted ft:title key"                  fails --because "expected \"ft:title\"" "$(pg "$D" 2025-24-0)"
D="$WORK/fmnofence"; page "$D" 2025-24-0; edit "$(pg "$D" 2025-24-0)" '4d'
assert "no closing front-matter fence"          fails --because "no closing" "$(pg "$D" 2025-24-0)"

echo
echo "== the Tip, the heading and the skeleton"
D="$WORK/tipgone"; page "$D" 2025-24-0; edit "$(pg "$D" 2025-24-0)" '6,8d'
assert "no upgrade-notes Tip"                   fails --because "exactly 1 '!!! Tip'" "$(pg "$D" 2025-24-0)"
D="$WORK/tipline"; page "$D" 2025-24-0; edit "$(pg "$D" 2025-24-0)" 's/ft:originId=nuxeo_nxdoc_web-ui-upgrade-notes_index/ft:originId=nuxeo_nxdoc_2023_web-ui-upgrade-notes_index/'
assert "Tip pointing at the other line's upgrade notes" fails --because "the line under '!!! Tip'" "$(pg "$D" 2025-24-0)"
D="$WORK/tipindent"; page "$D" 2025-24-0; edit "$(pg "$D" 2025-24-0)" 's/^    \*\*Release Notes/  **Release Notes/'
assert "Tip body indented two spaces"           fails --because "the line under '!!! Tip'" "$(pg "$D" 2025-24-0)"
D="$WORK/headfirst"; page "$D" 2025-24-0
awkin "$(pg "$D" 2025-24-0)" 'index($0,"## What’s New")==1{next} {print} NR==4{print ""; print "## What’s New in Web UI for LTS 2025 (Version 2025.24.0)"}'
awkin "$(pg "$D" 2025-24-0)" '{ if ($0=="" && p=="") next; print; p=$0 }'
assert "heading above the Tip"                  fails --because "out of order" "$(pg "$D" 2025-24-0)"
D="$WORK/strayabove"; page "$D" 2025-24-0; awkin "$(pg "$D" 2025-24-0)" '{print} NR==8{print "Stray preamble that renders but is never checked."; print ""}'
assert "stray prose between the Tip and the heading" fails --because "content above the release heading" "$(pg "$D" 2025-24-0)"
D="$WORK/strayfence"; page "$D" 2025-24-0; awkin "$(pg "$D" 2025-24-0)" '{print} NR==5{print "Stray line straight after the front matter."; print ""}'
assert "stray prose straight after the front matter" fails --because "content above the release heading" "$(pg "$D" 2025-24-0)"
D="$WORK/afterbr"; page "$D" 2025-24-0; printf '\nTrailing words after the break.\n' >> "$(pg "$D" 2025-24-0)"
assert "content after the closing <br>"         fails --because "last non-blank line must be '<br>'" "$(pg "$D" 2025-24-0)"
D="$WORK/headextra"; page "$D" 2025-24-0; edit "$(pg "$D" 2025-24-0)" 's/^\(## What’s New .*\)$/\1 extra/'
assert "heading with trailing text"             fails --because "heading must be exactly" "$(pg "$D" 2025-24-0)"
D="$WORK/headstraight"; page "$D" 2025-24-0; edit "$(pg "$D" 2025-24-0)" "s/^## What’s New/## What's New/"
assert "heading with a straight apostrophe"     fails --because "STRAIGHT apostrophe" "$(pg "$D" 2025-24-0)"
D="$WORK/twoh2"; page "$D" 2025-24-0; awkin "$(pg "$D" 2025-24-0)" '{print} /^## What/{print ""; print "## Extra Section"}'
assert "a stray second H2"                      fails --because "exactly 1 '##' heading" "$(pg "$D" 2025-24-0)"
D="$WORK/h4"; page "$D" 2025-24-0; awkin "$(pg "$D" 2025-24-0)" '/^\*\*User Experience/{print "#### Orphaned sub-theme"; print ""} {print}'
assert "'####' with no '###' above it"          fails --because "has no '###' above it" "$(pg "$D" 2025-24-0)"
D="$WORK/dbl"; page "$D" 2025-24-0; awkin "$(pg "$D" 2025-24-0)" '{print} /^## What/{print ""}'
assert "a double blank line"                    fails --because "double blank line" "$(pg "$D" 2025-24-0)"
# The migration wrote a provenance comment on every page it converted. It is a warning on a
# page you create, never a failure, or every migrated neighbour would fail too.
D="$WORK/src"; page "$D" 2025-24-0; awkin "$(pg "$D" 2025-24-0)" '{print} NR==4{print "<!-- source: nxdoc\\web-ui-release-notes-2025-24-0\\index.html -->"}'
assert "the migration's source comment is only a warning" clean "$(pg "$D" 2025-24-0)"

D="$WORK/joined"; page "$D" 2025-24-0
awkin "$(pg "$D" 2025-24-0)" '/^    - Users can now import/{next} {sub(/^- \*\*\*Improved Document Import:\*\*\*$/, "- ***Improved Document Import:*** Users can now import documents.")} {print}'
assert "prose joined onto the item-title line"  fails --because "prose on the item-title line" "$(pg "$D" 2025-24-0)"

echo
echo "== old-site constructs (each renders wrong in Fluid Topics)"
D="$WORK/hbs"; page "$D" 2025-24-0; awkin "$(pg "$D" 2025-24-0)" "{print} /^- \\*\\*\\*Improved/{print \"    - {{{multiexcerpt 'matching-notes' page='web-ui-release-notes'}}}\"}"
assert "a Handlebars directive left in the page" fails --because "Handlebars" "$(pg "$D" 2025-24-0)"
D="$WORK/brslash"; page "$D" 2025-24-0; edit "$(pg "$D" 2025-24-0)" 's#^<br>$#<br/>#'
assert "closing with <br/>"                     fails --because "'<br/>' — write '<br>'" "$(pg "$D" 2025-24-0)"
D="$WORK/mdtable"; page "$D" 2025-24-0; awkin "$(pg "$D" 2025-24-0)" '/^<br>$/{print "| Version | Summary |"; print "| --- | --- |"; print ""} {print}'
assert "a Markdown table in the page"           fails --because "a Markdown table" "$(pg "$D" 2025-24-0)"
D="$WORK/oldlink"; page "$D" 2025-24-0; awkin "$(pg "$D" 2025-24-0)" '{print} /^- \*\*\*Improved/{print "    - See the [upgrade notes](/nxdoc/web-ui-upgrade-notes/)."}'
assert "an old-site /nxdoc/ link"               fails --because "an old-site link" "$(pg "$D" 2025-24-0)"

echo
echo "== leaks into customer prose"
for spec in "--nuxeo-primary-color|CSS custom property" "nuxeo-data-table|element name" "#3384|PR number" \
            "WEBUI-1234|Jira key" "CVE-2026-12345|CVE id" "Veracode|scanner name"; do
  probe=${spec%%|*}; why=${spec#*|}
  D="$WORK/leak$(printf '%s' "$probe" | tr -cd 'A-Za-z0-9')"; page "$D" 2025-24-0
  awkin "$(pg "$D" 2025-24-0)" "{print} /^- \\*\\*\\*Improved Document Import:\\*\\*\\*\$/{print \"    - Now honours $probe.\"}"
  assert "leaked '$probe'"                      fails --because "$why" "$(pg "$D" 2025-24-0)"
done
# Hits must name FILE line numbers, not lines counted from the heading.
D="$WORK/leakline"; page "$D" 2025-24-0
awkin "$(pg "$D" 2025-24-0)" '{print} /^- \*\*\*Improved Document Import:\*\*\*$/{print "    - Fixed WEBUI-1234."}'
want=$(grep -n 'WEBUI-1234' "$(pg "$D" 2025-24-0)" | cut -d: -f1)
assert "a leak is reported at its file line ($want)" fails --because "        $want:WEBUI-1234" "$(pg "$D" 2025-24-0)"
# 'Nuxeo Web UI' is the product name in ordinary prose and must NOT trip the element-name check.
D="$WORK/leakok"; page "$D" 2025-24-0
awkin "$(pg "$D" 2025-24-0)" '{print} /^- \*\*\*Improved Document Import:\*\*\*$/{print "    - Nuxeo Web UI now keeps the dialog open."}'
assert "the product name 'Nuxeo Web UI' is not an element name" clean "$(pg "$D" 2025-24-0)"

echo
echo "== twins"
D="$WORK/mismatch"; page "$D" 3-1-38
assert "2025.24.0 paired with 3.1.38"           fails --because "not the matching LTS pair" "$P25" "$(pg "$D" 3-1-38)"
D="$WORK/twin25"; page "$D" 2025-23-0
assert "two LTS 2025 pages"                     fails --because "needs one 2025-N-0 page and one 3-1-Z page" "$P25" "$(pg "$D" 2025-23-0)"
D="$WORK/bodydiff"; page "$D" 3-1-39; edit "$(pg "$D" 3-1-39)" 's/closing early/closing too early/'
assert "bodies that differ by one word"         fails --because "the two bodies differ" "$P25" "$(pg "$D" 3-1-39)"

echo
echo "== index mode"
# ixcase <name> <new-slug> <prev-slug> — a fresh root holding the new page, the outgoing page
# and a valid index; sets D, IXF and NEW for the case to mutate.
ixcase() { D="$WORK/ix$1"; page "$D" "$2"; page "$D" "$3"; index "$D" "$2" "$3"; IXF=$(ix "$D" "$(lts_of "$2")"); NEW=$(pg "$D" "$2"); }
ixcase good25 2025-24-0 2025-23-0
assert "valid LTS 2025 index"                   clean --index "$IXF" "$NEW"
ixcase good31 3-1-39 3-1-38
assert "valid LTS 2023 index"                   clean --index "$IXF" "$NEW"
ixcase wrongline 3-1-39 3-1-38
assert "the LTS 2023 index checked against a 2025 page" fails --because "the other LTS line's index" --index "$IXF" "$P25"
ixcase fmkey 2025-24-0 2025-23-0; awkin "$IXF" 'NR==3{print; print "tree_item_index: 500"; next} {print}'
assert "an old-site key in the index front matter" fails --because "unexpected lines" --index "$IXF" "$NEW"
ixcase fmtitle 2025-24-0 2025-23-0; edit "$IXF" 's/"Web UI Release Notes"/"Web UI release notes"/'
assert "an edited index title (governance rule 4)" fails --because "never edit it" --index "$IXF" "$NEW"
# Recently Released Changes still shows the outgoing release
D="$WORK/ixstale"; page "$D" 2025-24-0; page "$D" 2025-23-0; page "$D" 2025-22-0; index "$D" 2025-23-0 2025-22-0
assert "'Recently Released Changes' not replaced" fails --because "'Recently Released Changes' shows" --index "$(ix "$D" lts-2025)" "$(pg "$D" 2025-24-0)"
ixcase drift 2025-24-0 2025-23-0; edit "$IXF" 's/closing early/closing too early/'
assert "the index copy drifted from the page"   fails --because "differs from the page" --index "$IXF" "$NEW"
ixcase stacked 2025-24-0 2025-23-0; awkin "$IXF" '/^## Previous Release Notes$/{print "## What’s New in Web UI for LTS 2025 (Version 2025.23.0)"; print ""; print "<br>"; print ""} {print}'
assert "two releases stacked under Recently Released" fails --because "exactly 1 release heading" --index "$IXF" "$NEW"
ixcase gap 2025-24-0 2025-23-0; rm -rf "$D/lts-2025/web-ui/web-ui/web-ui-release-notes-2025-23-0"
assert "the outgoing page is missing (migration gap)" fails --because "Migration gap" --index "$IXF" "$NEW"
ixcase notfirst 2025-24-0 2025-23-0; awkin "$IXF" '{print} /^<tbody>$/{print "<tr>"; print "<td><a href=\"https://docs.hyland.com/access?ft:originId=nuxeo_nxdoc_web-ui-release-notes-2025-22-0_index\">Web UI 2025.22.0</a></td>"; print "<td>Older</td>"; print "</tr>"}'
assert "the outgoing row is not the first row"  fails --because "not the first row" --index "$IXF" "$NEW"
ixcase norow 2025-24-0 2025-23-0; edit "$IXF" 's/release-notes-2025-23-0_index">Web UI 2025.23.0/release-notes-2025-22-0_index">Web UI 2025.22.0/'
assert "the outgoing release has no row"        fails --because "has no row in Previous Release Notes" --index "$IXF" "$NEW"
ixcase dup 2025-24-0 2025-23-0; awkin "$IXF" '{print} /^<tbody>$/{print "<tr>"; print "<td><a href=\"https://docs.hyland.com/access?ft:originId=nuxeo_nxdoc_web-ui-release-notes-2025-24-0_index\">Web UI 2025.24.0</a></td>"; print "<td>Too early</td>"; print "</tr>"}'
assert "the incoming release already in the table" fails --because "already has a row" --index "$IXF" "$NEW"
ixcase nostage 2025-24-0 2025-23-0; awkin "$IXF" '/^<!--$/{c=1} c{ if ($0=="-->") c=0; next } {print}'
assert "no pre-staged commented row"            fails --because "no pre-staged commented <tr>" --index "$IXF" "$NEW"
ixcase unclosed 2025-24-0 2025-23-0; awkin "$IXF" '$0=="-->"{next} {print}'
assert "a pre-staged comment never closed"      fails --because "never closed" --index "$IXF" "$NEW"
ixcase mdstage 2025-24-0 2025-23-0; awkin "$IXF" '/^<!--$/{c=1; print; print "| [Web UI 2025.24.0](/nxdoc/web-ui-release-notes-2025-24-0/) |User Experience Improvements|"; next} c{ if ($0=="-->") {c=0; print}; next } {print}'
assert "a pre-staged row in the old Markdown form" fails --because "old Markdown-table form" --index "$IXF" "$NEW"
ixcase oldstage 2025-24-0 2025-23-0; awkin "$IXF" '/^<table/{print "<!--"; print "| [Web UI 2025.23.0](/nxdoc/web-ui-release-notes-2025-23-0/) |Platform Reliability and Security|"; print "-->"; print ""} {print}'
assert "the outgoing release's comment left behind" fails --because "pre-staged comment is still there" --index "$IXF" "$NEW"
ixcase amp 2025-24-0 2025-23-0; edit "$IXF" 's/Search &amp; Export/Search \& Export/'
assert "a raw ampersand in a cell"              fails --because "raw '&'" --index "$IXF" "$NEW"
ixcase mdcell 2025-24-0 2025-23-0; edit "$IXF" 's/<td>Search/<td>**Search**/'
assert "Markdown inside a table cell"           fails --because "Markdown inside a table cell" --index "$IXF" "$NEW"
ixcase hbslink 2025-24-0 2025-23-0; edit "$IXF" "s|href=\"https://docs.hyland.com/access?ft:originId=nuxeo_nxdoc_web-ui-release-notes-2025-23-0_index\"|href=\"{{page page='web-ui-release-notes-2025-23-0'}}\"|"
assert "a {{page}} link in the table"           fails --because "Handlebars syntax in the index" --index "$IXF" "$NEW"
ixcase cells 2025-24-0 2025-23-0; awkin "$IXF" '$0=="<td>Search &amp; Export Improvements</td>"{next} {print}'
assert "a row with one cell"                    fails --because "1 <td> cell(s), expected 2" --index "$IXF" "$NEW"
# One row short a cell and one with an extra: the totals still come to two a row.
ixcase cellsum 2025-24-0 2025-23-0
awkin "$IXF" '$0=="<td>Search &amp; Export Improvements</td>"{next} {print} $0=="<tbody>"{print "<tr>"; print "<td>a</td>"; print "<td>b</td>"; print "<td>c</td>"; print "</tr>"}'
assert "rows of 3 and 1 cells (totals still even)" fails --because "3 <td> cell(s), expected 2" --index "$IXF" "$NEW"
# Nothing may sit under Previous Release Notes outside the comment and the table — such as the
# migration's Markdown row, uncommented, or a stray line after the table.
ixcase strayrow 2025-24-0 2025-23-0; awkin "$IXF" '/^<table/{print "| [Web UI 2025.23.0](/nxdoc/web-ui-release-notes-2025-23-0/) |Platform Reliability and Security|"; print ""} {print}'
assert "an uncommented Markdown row above the table" fails --because "outside the pre-staged comment and the table" --index "$IXF" "$NEW"
assert "  ... and its Markdown row and /nxdoc/ link are named" fails --because "an old-site link in the index" --index "$IXF" "$NEW"
ixcase strayafter 2025-24-0 2025-23-0; printf '\nStray paragraph after the table.\n' >> "$IXF"
assert "a stray line after the table"           fails --because "outside the pre-staged comment and the table" --index "$IXF" "$NEW"
ixcase prevnewer 2025-24-0 2025-23-0
assert "--prev newer than the page"             fails --because "is not older than" --index "$IXF" --prev 2025-25-0 "$NEW"
out=$("$LINT" --prev 2025-23-0 "$NEW" 2>&1); rc=$?; got=clean; [ "$rc" -ne 0 ] && got=fails
verdict "--prev without --index is refused"     fails "$got" "$rc" "$out" "only applies with --index"
# --prev: a release number that genuinely never shipped. Strict N-1 must fail without it.
D="$WORK/ixskip"; page "$D" 2025-24-0; page "$D" 2025-22-0; index "$D" 2025-24-0 2025-22-0
assert "outgoing release skipped, no --prev"    fails --because "Migration gap" --index "$(ix "$D" lts-2025)" "$(pg "$D" 2025-24-0)"
assert "outgoing release skipped, --prev 2025-22-0" clean --index "$(ix "$D" lts-2025)" --prev 2025-22-0 "$(pg "$D" 2025-24-0)"

echo
echo "== check-docs-pr.sh (governance rules 4 and 5, and scope)"
R="$WORK/docsrepo"
git init -q "$R" && git -C "$R" config user.email selftest@example.com && git -C "$R" config user.name selftest \
  && git -C "$R" config commit.gpgsign false \
  && git -C "$R" remote add origin https://github.com/nuxeo/nuxeo-documentation.git
page "$R" 2025-23-0; page "$R" 3-1-38; page "$R" 2025-22-0; page "$R" 3-1-37
index "$R" 2025-23-0 2025-22-0; index "$R" 3-1-38 3-1-37
mkdir -p "$R/lts-2025/server/server/x"
printf -- '---\n"ft:title": "Server"\n"ft:originId": "nuxeo_nxdoc_x_index"\n---\n\nServer page.\n' > "$R/lts-2025/server/server/x/index.md"
printf 'toc:\n  - filepath: "index.md"\n    children:\n      - filepath: "web-ui-release-notes/index.md"\n        children:\n          - filepath: "web-ui-release-notes-2025-23-0/index.md"\n' \
  > "$R/lts-2025/web-ui/web-ui/toc.yml"
printf '{"schema_version": 1, "documents": []}\n' > "$R/lts-2025/originids.json"
git -C "$R" add -A && git -C "$R" commit -qm base && git -C "$R" update-ref refs/remotes/origin/main HEAD
# prcase <name> — a fresh branch off origin/main for one case
prcase() { git -C "$R" checkout -q -B "$1" origin/main && git -C "$R" clean -qfdx; }
commit() { git -C "$R" add -A && git -C "$R" commit -qm "$1"; }

prcase good; page "$R" 2025-24-0; page "$R" 3-1-39; index "$R" 2025-24-0 2025-23-0; index "$R" 3-1-39 3-1-38; commit good
assert_pr "a correct release-notes branch"      clean "$R" --because 'filepath: "web-ui-release-notes-2025-24-0/index.md"'
assert_pr "  ... and it prints the LTS 2023 origin id" clean "$R" --because "nuxeo_nxdoc_2023_web-ui-release-notes-3-1-39_index"
assert_pr "  ... and asks for a developers approval (rule 2)" clean "$R" --because "rule 2: 2 new page(s)"
printf 'scratch\n' >> "$(ix "$R" lts-2025)"
assert_pr "uncommitted changes"                 fails "$R" --because "uncommitted changes"
git -C "$R" checkout -q -- .
prcase fm; edit "$(ix "$R" lts-2025)" 's/"Web UI Release Notes"/"Web UI Release Notes 2025"/'; commit fm
assert_pr "index front matter changed (rule 4)" fails "$R" --because "rule 4"
prcase toc; printf '          - filepath: "web-ui-release-notes-2025-24-0/index.md"\n' >> "$R/lts-2025/web-ui/web-ui/toc.yml"; commit toc
assert_pr "toc.yml changed (rule 5)"            fails "$R" --because "rule 5"
prcase oid; printf '{"schema_version": 1, "documents": [{}]}\n' > "$R/lts-2025/originids.json"; commit oid
assert_pr "originids.json changed (rule 5)"     fails "$R" --because "rule 5"
prcase scope; printf 'Edited in passing.\n' >> "$R/lts-2025/server/server/x/index.md"; commit scope
assert_pr "a file outside the release-notes paths" fails "$R" --because "outside the release-notes paths"
prcase del; git -C "$R" rm -rq lts-2025/web-ui/web-ui/web-ui-release-notes-2025-22-0; commit del
assert_pr "a page deleted"                      fails "$R" --because "never deletes"
prcase outgoing; edit "$(pg "$R" 2025-23-0)" 's/closing early/closing too early/'; commit outgoing
assert_pr "the outgoing release page edited"    fails "$R" --because "a release page is never edited"
prcase blankfm; awkin "$(ix "$R" lts-2025)" 'NR==4 && $0=="---"{print ""} {print}'; commit blankfm
assert_pr "a blank line added inside the index front matter (rule 4)" fails "$R" --because "rule 4"
prcase roottoc; printf 'toc: []\n' > "$R/toc.yml"; commit roottoc
assert_pr "a root toc.yml (rule 5)"             fails "$R" --because "rule 5"
out=$(cd "$R" && "$PRCHECK" 2>&1)
if printf '%s' "$out" | grep -q "ok    rule 5"; then
  printf '  FAIL  %s\n' "  ... and it does not also claim rule 5 is clean"; fail=$((fail + 1))
else printf '  ok    %s\n' "  ... and it does not also claim rule 5 is clean"; pass=$((pass + 1)); fi
prcase rename; git -C "$R" mv lts-2025/web-ui/web-ui/web-ui-release-notes-2025-22-0 lts-2025/web-ui/web-ui/web-ui-release-notes-2025-24-0; commit rename
assert_pr "a page renamed"                      fails "$R" --because "never renames"
prcase empty
assert_pr "no commits on top of main"           fails "$R" --because "nothing to raise"
# Rule 4 reads the BASE TIP, as the workflow does (pr.base.sha): if main changes the index's
# front matter after you branched, your untouched copy now "changes" it back.
prcase moved; edit "$(ix "$R" lts-2025)" 's/Search &amp; Export/Search &amp; Export Improvements/'; commit moved
git -C "$R" checkout -q -B mainmoved origin/main && edit "$(ix "$R" lts-2025)" 's/^"ft:title": "Web UI Release Notes"$/"ft:title": "Web UI Release Notes (LTS 2025)"/' \
  && commit "docs team edits the title" && git -C "$R" update-ref refs/remotes/origin/main HEAD && git -C "$R" checkout -q moved
assert_pr "main changed the front matter after branching" fails "$R" --because "or rebase if main changed it"
git -C "$R" remote set-url origin https://github.com/nuxeo/doc.nuxeo.com-content.git
assert_pr "a clone of the old docs repo"        fails "$R" --because "moved to nuxeo/nuxeo-documentation"

echo
echo "== resolve-release.sh pinned versions"
# Two throwaway repos so the resolver has something real to read. The remote-tracking refs are
# written directly: there is no remote to fetch, which the script treats as "stale refs" and
# survives for a pinned version — the only mode these cases use.
mkrepo() { # <path> <lts-2025 version> <maintenance version>
  local p=$1
  mkdir -p "$p" && git -C "$p" init -q
  git -C "$p" config user.email selftest@example.com
  git -C "$p" config user.name selftest
  git -C "$p" config commit.gpgsign false
  printf '{"version":"%s"}\n' "$2" > "$p/package.json"
  git -C "$p" add package.json && git -C "$p" commit -qm lts
  git -C "$p" update-ref refs/remotes/origin/lts-2025 "$(git -C "$p" rev-parse HEAD)"
  printf '{"version":"%s"}\n' "$3" > "$p/package.json"
  git -C "$p" add package.json && git -C "$p" commit -qm mx
  git -C "$p" update-ref refs/remotes/origin/maintenance-3.1.x "$(git -C "$p" rev-parse HEAD)"
}
mkrepo "$WORK/repo/nuxeo-web-ui"  2025.24.0-SNAPSHOT 3.1.39-SNAPSHOT
mkrepo "$WORK/repo/nuxeo-elements" 2025.24.0-SNAPSHOT 3.1.39-SNAPSHOT
assert_resolve "2025.24.0"        ok       2025.24.0
assert_resolve "  ... names the new docs repo" ok 2025.24.0 "nuxeo/nuxeo-documentation"
assert_resolve "  ... prints the LTS 2025 page path" ok 2025.24.0 "lts-2025/web-ui/web-ui/web-ui-release-notes-2025-24-0/index.md"
assert_resolve "  ... prints the LTS 2023 origin id" ok 2025.24.0 "nuxeo_nxdoc_2023_web-ui-release-notes-3-1-39_index"
assert_resolve "  ... names the outgoing pages" ok 2025.24.0 "web-ui-release-notes-3-1-38/index.md"
assert_resolve "3.1.39"           ok       3.1.39
assert_resolve "2025.08.0 padded" rejected 2025.08.0 "is not a release version"
assert_resolve "3.1.035 padded"   rejected 3.1.035   "is not a release version"
assert_resolve "3.1.35.1 extra"   rejected 3.1.35.1  "is not a release version"
assert_resolve "2025.19.1 extra"  rejected 2025.19.1 "is not a release version"
assert_resolve "3.1.9 pre-2025"   rejected 3.1.9     "predates 3.1.18"
assert_resolve "garbage"          rejected foo       "is not a release version"
# SKILL.md only guarantees the +15 offset from 2025.3.0 / 3.1.18 onward, so anything below that
# must be referred to the mapping page rather than derived arithmetically.
assert_resolve "pinned 2025.2.0 (predates the +15 offset)" rejected 2025.2.0 "mapping page"
assert_resolve "pinned 3.1.17 (predates the +15 offset)"   rejected 3.1.17   "mapping page"
assert_resolve "pinned 2025.3.0 (first offset-backed pair)" ok       2025.3.0

# Auto-detect reads package.json directly and never went through the pinned-version pattern,
# so a padded version there reached the arithmetic unchecked.
mkrepo "$WORK/padrepo/nuxeo-web-ui"  2025.08.0-SNAPSHOT 3.1.23-SNAPSHOT
mkrepo "$WORK/padrepo/nuxeo-elements" 2025.08.0-SNAPSHOT 3.1.23-SNAPSHOT
out=$(NX_ALLOW_STALE=1 NX_WEBUI="$WORK/padrepo/nuxeo-web-ui" NX_ELEMENTS="$WORK/padrepo/nuxeo-elements" \
      "$RESOLVE" 2>&1); rc=$?
got=ok; [ "$rc" -ne 0 ] && got=rejected
verdict "auto-detected 2025.08.0 from package.json" rejected "$got" "$rc" "$out" "no zero padding"

# A linked worktree's '.git' is a FILE. A '-d' test rejected it, although every git command
# works there — and this repo's agent workflows hand out worktrees.
mkrepo "$WORK/wt/nuxeo-web-ui"  2025.24.0-SNAPSHOT 3.1.39-SNAPSHOT
mkrepo "$WORK/wt/nuxeo-elements" 2025.24.0-SNAPSHOT 3.1.39-SNAPSHOT
git -C "$WORK/wt/nuxeo-web-ui"  worktree add -q --detach "$WORK/wt/linked-web-ui"  HEAD 2>/dev/null
git -C "$WORK/wt/nuxeo-elements" worktree add -q --detach "$WORK/wt/linked-elements" HEAD 2>/dev/null
if [ -f "$WORK/wt/linked-web-ui/.git" ]; then
  out=$(NX_ALLOW_STALE=1 NX_WEBUI="$WORK/wt/linked-web-ui" NX_ELEMENTS="$WORK/wt/linked-elements" \
        "$RESOLVE" 2>&1); rc=$?
  # Strictly exit 0: accepting "no rejection message" instead would pass against a script whose
  # wording merely differed — a case that passes without testing anything.
  got=ok; [ "$rc" -ne 0 ] && got=rejected
  verdict "linked worktree (.git is a file) is accepted" ok "$got" "$rc" "$out"
else
  printf '  ok    %s (skipped: git worktree unavailable)\n' "linked worktree"; pass=$((pass + 1))
fi

# A single-branch clone configures a narrow refspec, so 'fetch origin <branch>' never creates
# the OTHER branch's remote-tracking ref and snapshot() reads nothing from it.
ORIGIN="$WORK/sb/origin.git"; mkdir -p "$WORK/sb" && git init -q --bare "$ORIGIN"
git clone -q "$ORIGIN" "$WORK/sb/seed" 2>/dev/null
( cd "$WORK/sb/seed" && git config user.email t@e && git config user.name t && git config commit.gpgsign false
  printf '{"version":"2025.24.0-SNAPSHOT"}\n' > package.json && git add package.json && git commit -qm a
  git branch -M lts-2025 && git push -q origin lts-2025
  git checkout -qb maintenance-3.1.x && printf '{"version":"3.1.39-SNAPSHOT"}\n' > package.json
  git commit -qam b && git push -q origin maintenance-3.1.x ) 2>/dev/null
for r in nuxeo-web-ui nuxeo-elements; do
  git clone -q --single-branch --branch lts-2025 "$ORIGIN" "$WORK/sb/$r" 2>/dev/null
done
if [ -d "$WORK/sb/nuxeo-web-ui" ]; then
  out=$(NX_WEBUI="$WORK/sb/nuxeo-web-ui" NX_ELEMENTS="$WORK/sb/nuxeo-elements" "$RESOLVE" 2>&1); rc=$?
  got=ok; [ "$rc" -ne 0 ] && got=rejected
  verdict "single-branch clone resolves both branches" ok "$got" "$rc" "$out" "3.1.39"
else
  printf '  ok    %s (skipped: clone unavailable)\n' "single-branch clone"; pass=$((pass + 1))
fi

echo
printf -- '-----\n'
if [ "$fail" = 0 ]; then
  printf '%s case(s) passed\n' "$pass"
else
  printf '%s passed, %s FAILED\n' "$pass" "$fail"; exit 1
fi
