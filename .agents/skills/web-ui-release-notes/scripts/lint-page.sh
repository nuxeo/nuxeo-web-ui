#!/usr/bin/env bash
# lint-page.sh — mechanical checks on a pair of Web UI release-notes pages in
# nuxeo/nuxeo-documentation, the repo the documentation moved to in November 2026.
#
# Usage: scripts/lint-page.sh <lts-2025 page> <lts-2023 page>
#        scripts/lint-page.sh <page>                       # single page, skips the twin check
#        scripts/lint-page.sh --index <index.md> <page>    # also check that LTS line's index page
#        scripts/lint-page.sh --index <index.md> --prev <slug> <page>
#                                                          # the outgoing release is not N-1
#
# A page is <lts>/web-ui/web-ui/web-ui-release-notes-<slug>/index.md: the slug is the folder
# name and the file is always index.md. Lint the pages in place inside the docs clone, so the
# path is checked against the LTS folder too.
#
# Covers every mechanical item in the review rubric's "Structure and format fidelity"
# dimension, the twins rule and the index update. It does NOT judge prose (accuracy, framing
# and language stay with the review skill), and it does not know the repo's governance rules:
# scripts/check-docs-pr.sh covers those.
#
# Exit 0 = clean. Exit 1 = at least one FAIL. bash 3.2 compatible.
set -uo pipefail

INDEX=""; PREV=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    --index) [ "$#" -ge 2 ] || { echo "error: --index needs a file argument." >&2; exit 2; }
             INDEX=$2; shift 2 ;;
    --prev)  [ "$#" -ge 2 ] || { echo "error: --prev needs a slug, e.g. 2025-22-0." >&2; exit 2; }
             PREV=$2; shift 2 ;;
    --released)
      echo "error: --released is gone. nuxeo-documentation has no 'hidden' flag, and the outgoing page is not edited at all (format-template.md)." >&2
      exit 2 ;;
    --) shift; break ;;
    -*) echo "unknown flag: $1" >&2; exit 2 ;;
    *) break ;;
  esac
done

[ -z "$PREV" ] || [ -n "$INDEX" ] || { echo "error: --prev only applies with --index." >&2; exit 2; }

TMP=$(mktemp -d "${TMPDIR:-/tmp}/rnlint.XXXXXX") || exit 3
trap 'rm -rf "$TMP"' EXIT INT TERM

fails=0; warns=0
FAIL() { printf '  FAIL  %s\n' "$*"; fails=$((fails + 1)); }
WARN() { printf '  warn  %s\n' "$*"; warns=$((warns + 1)); }
OK()   { printf '  ok    %s\n' "$*"; }
# hits <fail-msg> <ok-msg> <command...> — FAIL and show up to 5 offenders, else OK
hits() {
  local bad_msg=$1 ok_msg=$2; shift 2
  local out; out=$("$@" 2>/dev/null | head -5)
  if [ -n "$out" ]; then FAIL "$bad_msg"; printf '%s\n' "$out" | sed 's/^/        /'
  elif [ -n "$ok_msg" ]; then OK "$ok_msg"; fi
}

DOCS_URL='https://docs.hyland.com/access?ft:originId='
WHATS='## What’s New in Web UI for '

# parse_slug <slug> -> sets SEG VER LINE LTS PFX; returns 1 if it is not a release slug.
# Exact shapes only: 2025-N-0 and 3-1-Z. [1-9][0-9]* not [0-9]+: slugs carry no zero padding,
# and a padded segment would reach the arithmetic below as an octal literal.
# PFX is the origin-id prefix: the ids were derived from the old site's URL paths, which put
# the current LTS at nxdoc/<slug> and LTS 2023 at nxdoc/2023/<slug> (doc-repo.md).
parse_slug() {
  if [[ $1 =~ ^2025-([1-9][0-9]*)-0$ ]]; then
    SEG=${BASH_REMATCH[1]}; VER="2025.$SEG.0"; LINE="LTS 2025"; LTS=lts-2025; PFX=nuxeo_nxdoc_
  elif [[ $1 =~ ^3-1-([1-9][0-9]*)$ ]]; then
    SEG=${BASH_REMATCH[1]}; VER="3.1.$SEG"; LINE="LTS 2023"; LTS=lts-2023; PFX=nuxeo_nxdoc_2023_
  else
    return 1
  fi
}
# slug_of <page path> -> the slug from the folder name ('' when the folder is not a page's)
slug_of() {
  local d; d=$(basename "$(dirname "$1")")
  case "$d" in web-ui-release-notes-*) printf '%s' "${d#web-ui-release-notes-}" ;; esac
}
# tip_line <pfx> -> the exact upgrade-notes pointer under '!!! Tip' (straight apostrophe)
tip_line() {
  printf '    **Release Notes:** This page mentions what'"'"'s new. Refer to the [upgrade notes](%s%sweb-ui-upgrade-notes_index) to transition to this version.' \
    "$DOCS_URL" "$1"
}
# frontmatter <file> -> the lines between the fences (nothing if the file does not open with one)
frontmatter() { awk 'NR==1{ if ($0 != "---") exit; f=1; next } f&&$0=="---"{exit} f' "$1"; }
# after_heading <file> -> everything below the release heading: the customer-facing body, which
# is also exactly what the index copies under "Recently Released Changes".
after_heading() { awk -v h="$WHATS" 'f{print} !f&&index($0,h)==1{f=1}' "$1"; }
bad_hrefs() { grep -oE 'href="[^"]*"' "$1" | grep -vE '^href="https://docs\.hyland\.com/access\?ft:originId=[A-Za-z0-9_.-]+"$'; }
raw_amp()   { sed -E 's/&(amp|lt|gt|quot|apos|nbsp|#[0-9]+|#x[0-9A-Fa-f]+);//g' "$1" | grep -n '&'; }

check_page() {
  local f=$1 slug p re got_lts got_pkg fmend t o other k n tipl tip want_tip heading headl brl last stray
  echo "== $f"
  [ -f "$f" ] || { FAIL "file does not exist"; return; }
  if [ "$(basename "$f")" != index.md ]; then
    FAIL "a page is <lts>/web-ui/web-ui/web-ui-release-notes-<slug>/index.md; '$(basename "$f")' is the old doc.nuxeo.com-content layout"
    return
  fi
  slug=$(slug_of "$f")
  [ -n "$slug" ] || { FAIL "the page's folder must be named web-ui-release-notes-<slug>, found '$(basename "$(dirname "$f")")'"; return; }
  parse_slug "$slug" || { FAIL "slug '$slug' is neither a 2025-N-0 nor a 3-1-Z form (no zero padding)"; return; }

  # --- where it lives -------------------------------------------------------------
  # One branch holds every LTS line now, so the folder IS the line. A 2025.N.0 page under
  # lts-2023/ publishes in the wrong product version without any other symptom.
  p="$(cd "$(dirname "$f")" && pwd -P)/index.md"
  # (.+), not two fixed segments: a page one folder too shallow or too deep must FAIL on the
  # package, not slip past as "no LTS folder in the path".
  re="/(lts-[0-9]{4})/(.+)/web-ui-release-notes-$slug/index\.md\$"
  if [[ $p =~ $re ]]; then
    got_lts=${BASH_REMATCH[1]}; got_pkg=${BASH_REMATCH[2]}
    if [ "$got_lts" = lts-2027 ]; then
      FAIL "$VER belongs under $LTS/, not lts-2027/ — lts-2027 is the Documentation team's seed copy of lts-2025, not a target (doc-repo.md)"
    elif [ "$got_lts" != "$LTS" ]; then
      FAIL "$VER belongs under $LTS/, found under $got_lts/"
    elif [ "$got_pkg" != web-ui/web-ui ]; then
      FAIL "the page must sit in the web-ui/web-ui package, found $got_pkg/"
    else
      OK "in $LTS/web-ui/web-ui/"
    fi
  elif [[ $p =~ /lts-[0-9]{4}/ ]]; then
    FAIL "the page must sit directly in <lts>/web-ui/web-ui/, as web-ui-release-notes-$slug/index.md"
  else
    WARN "no lts-YYYY/ folder in the path, so the LTS folder is unchecked — lint the page in place inside the docs clone"
  fi

  # --- front matter ---------------------------------------------------------------
  [ "$(head -1 "$f")" = "---" ] || { FAIL "the file must open with the '---' front-matter fence"; return; }
  # Both fences: without the closing one the whole page reads as metadata, and nothing below
  # can be trusted either, so stop.
  fmend=$(awk 'NR>1&&/^---$/{print NR; exit}' "$f")
  [ -n "$fmend" ] || { FAIL "front matter has no closing '---' fence — the whole page would be read as metadata"; return; }
  frontmatter "$f" > "$TMP/fm"
  t="\"ft:title\": \"Version $VER\""
  o="\"ft:originId\": \"${PFX}web-ui-release-notes-${slug}_index\""
  grep -qxF "$t" "$TMP/fm" && OK "ft:title" \
    || FAIL "front matter: expected $t, found '$(grep '^"ft:title"' "$TMP/fm")'"
  grep -qxF "$o" "$TMP/fm" && OK "ft:originId" \
    || FAIL "front matter: expected $o, found '$(grep '^"ft:originId"' "$TMP/fm")' — LTS 2025 ids start nuxeo_nxdoc_, LTS 2023 ids nuxeo_nxdoc_2023_"
  for k in title originId; do
    n=$(grep -cE "^\"ft:$k\": " "$TMP/fm")
    [ "$n" -le 1 ] || FAIL "front matter: \"ft:$k\" appears $n times"
  done
  other=$(grep -vE '^"ft:(title|originId)": ' "$TMP/fm" | grep -v '^[[:space:]]*$')
  if [ -n "$other" ]; then
    if printf '%s\n' "$other" | grep -qE '^(title|description|review|toc|labels|tree_item_index|hidden):'; then
      FAIL "front matter carries doc.nuxeo.com-content keys — pages in nuxeo-documentation carry only \"ft:title\" and \"ft:originId\" (format-template.md)"
    else
      FAIL "front matter: only \"ft:title\" and \"ft:originId\" belong there"
    fi
    printf '%s\n' "$other" | head -5 | sed 's/^/        /'
  fi

  # --- skeleton -------------------------------------------------------------------
  # front matter, the upgrade-notes Tip, the release heading, the body, a closing <br>.
  # Resolved once and checked as one ordered chain: comparing chosen pairs leaves the
  # unchecked pairs free to be wrong.
  want_tip=$(tip_line "$PFX")
  n=$(grep -cxF '!!! Tip' "$f")
  [ "$n" = 1 ] || FAIL "expected exactly 1 '!!! Tip' admonition (the upgrade-notes pointer), found $n"
  tipl=$(grep -nxF '!!! Tip' "$f" | head -1 | cut -d: -f1)
  if [ -n "$tipl" ]; then
    tip=$(sed -n "$((tipl + 1))p" "$f")
    if [ "$tip" = "$want_tip" ]; then
      OK "Tip points at ${PFX}web-ui-upgrade-notes_index"
    else
      FAIL "the line under '!!! Tip' must be exactly this (four-space indent, this LTS line's upgrade notes):"
      printf '        want: %s\n        got:  %s\n' "$want_tip" "$tip"
    fi
  fi

  heading="$WHATS$LINE (Version $VER)"
  # Full-line equality, not a substring: '… (Version 2025.24.0) extra' is not the heading.
  n=$(grep -cxF "$heading" "$f")
  headl=$(grep -nxF "$heading" "$f" | head -1 | cut -d: -f1)
  if [ "$n" = 1 ]; then
    OK "heading: $heading"
  elif [ "$n" -gt 1 ]; then
    FAIL "the release heading appears $n times"
  else
    FAIL "heading must be exactly: $heading"
    grep -n '^## ' "$f" | head -3 | sed 's/^/        found: /'
    grep -q "^## What's New" "$f" && FAIL "  ^ that heading uses a STRAIGHT apostrophe; the published pages use the curly ’" || true
  fi
  # The release heading is the only H2: a second one becomes a sibling section on the page and
  # in the index copy, and the twins diff would carry it silently into both.
  n=$(grep -cE '^## ' "$f")
  [ "$n" -le 1 ] || FAIL "expected exactly 1 '##' heading, found $n — the release heading is the only H2"

  brl=$(awk 'NF{l=NR} END{print l+0}' "$f")
  last=$(sed -n "${brl}p" "$f")
  if [ "$last" = "<br>" ]; then OK "ends with <br>"
  elif [ "$last" != "<br/>" ]; then FAIL "the last non-blank line must be '<br>', found '${last:-<nothing>}'"
  fi   # '<br/>' is reported once, by the old-site check below

  if [ -n "$tipl" ] && [ -n "$headl" ]; then
    if [ "$fmend" -lt "$tipl" ] && [ "$tipl" -lt "$headl" ] && [ "$headl" -lt "$brl" ]; then
      OK "skeleton in order: front matter (to line $fmend) < Tip $tipl < heading $headl < <br> $brl"
      # The ordering never said that nothing ELSE may sit above the heading. It must not: the
      # leak scan and the twins diff are scoped to the body, so a line there is checked by
      # nothing. The migration's '<!-- source: … -->' marker is the one tolerated exception.
      stray=$(awk -v fe="$fmend" -v t="$tipl" -v h="$headl" '
        NR>fe && NR<t && NF && $0 !~ /^<!-- source: .* -->$/ { print "line "NR": "$0 }
        NR>t+1 && NR<h && NF { print "line "NR": "$0 }' "$f")
      if [ -n "$stray" ]; then
        FAIL "content above the release heading — it renders on the page but is checked by nothing: not the leak scan, not the twins diff"
        printf '%s\n' "$stray" | head -5 | sed 's/^/        /'
      fi
      grep -qE '^<!-- source: .* -->$' "$f" \
        && WARN "a '<!-- source: … -->' comment: the migration wrote one on every page it converted; a page you create carries none" || true
    else
      FAIL "page skeleton out of order: front matter (to line $fmend), Tip (line $tipl), heading (line $headl) and <br> (line $brl) must come in that order"
    fi
  fi

  # --- old-site constructs --------------------------------------------------------
  # Fluid Topics has no templating and its tables are HTML. Each of these is the
  # doc.nuxeo.com-content form of something, and each renders wrong in the new site.
  hits "Handlebars syntax ({{…}}) — the old site's templating; Fluid Topics prints it literally" "no Handlebars" \
    grep -nF '{{' "$f"
  hits "'<br/>' — write '<br>', as every migrated page does" "" grep -nF '<br/>' "$f"
  hits "a Markdown table — tables in nuxeo-documentation are HTML (Confluence: Updating Existing Documentation)" "" \
    grep -nE '^[[:space:]]*\|.*\|[[:space:]]*$' "$f"
  hits "an old-site link — cross-reference with ${DOCS_URL}<origin id>" "" \
    grep -nE 'doc\.nuxeo\.com|\]\(/nxdoc/' "$f"

  # --- body hygiene ---------------------------------------------------------------
  hits "trailing whitespace" "no trailing whitespace" grep -nE '[[:space:]]+$' "$f"
  local dbl
  dbl=$(awk 'p==""&&$0==""&&NR>1{print NR; exit} {p=$0}' "$f")
  # The migrated pages carry a double blank under the Tip — a conversion artefact. The rule
  # for a page you write is one blank line, and the review skill deducts on it.
  [ -n "$dbl" ] && FAIL "double blank line at line $dbl" || OK "no double blank lines"
  [ -n "$(tail -c 1 "$f")" ] && FAIL "file must end with a newline" || OK "ends with a newline"
  [ -z "$(tail -c 2 "$f" | tr -d '\n')" ] && FAIL "file ends with more than one newline" || true
  hits "tab characters in the page" "" grep -n "$(printf '\t')" "$f"

  # nested prose bullets must be indented exactly four spaces
  hits "nested bullet indentation must be exactly four spaces" "nested bullet indentation" \
    grep -nE '^( {1,3}| {5,})- ' "$f"

  # code fences must balance — an unclosed fence swallows the rest of the page
  local fences
  fences=$(grep -cE '^[[:space:]]*```' "$f")
  [ $((fences % 2)) -eq 0 ] || FAIL "$fences code-fence markers — an odd count means one is unclosed"

  # item titles carry a trailing colon inside the bold-italic wrapper
  hits "item title must end with ':' inside the ***…*** wrapper" "" \
    grep -nE '^- \*\*\*[^*]*[^:*]\*\*\*:?[[:space:]]*$' "$f"

  # legacy Era-2 layout: prose on the line AFTER the bullet, unindented (do not write it)
  hits "legacy Era-2 layout — put the prose in a four-space nested bullet instead" "" \
    awk '/^- \*\*\*/{t=NR; next} t&&NR==t+1&&/^[A-Za-z]/{print NR": "$0} {t=0}' "$f"

  # The migration turned that legacy layout into prose on the title line itself
  # ('- ***Title:*** Prose…', 2025.9.0-2025.14.0). Recognise it in a neighbour; never write it.
  hits "prose on the item-title line — put it in a four-space nested bullet instead" "" \
    grep -nE '^- \*\*\*[^*]+\*\*\*:?[[:space:]]+[^[:space:]]' "$f"

  # one layout only
  local a b h3 h4
  a=$(awk '/^\*\*[A-Z].*\*\*$/{want=1; next}
            want&&/^$/{next}
            want{ if ($0 ~ /^- /) n++; want=0 }
            END{print n+0}' "$f")
  b=$(grep -cE '^### ' "$f")
  if [ "$a" -gt 0 ] && [ "$b" -gt 0 ]; then
    FAIL "layout mix: $a bold category lines (Layout A) and $b '###' headings (Layout B) — pick one"
  else
    OK "single layout ($([ "$b" -gt 0 ] && echo 'B — sectioned' || echo 'A — compact'))"
  fi
  # heading levels not skipped — a '###' must come BEFORE the first '####', not merely exist
  h3=$(grep -nE '^### '  "$f" | head -1 | cut -d: -f1)
  h4=$(grep -nE '^#### ' "$f" | head -1 | cut -d: -f1)
  if [ -n "$h4" ] && { [ -z "$h3" ] || [ "$h4" -lt "$h3" ]; }; then
    FAIL "'####' at line $h4 has no '###' above it"
  fi
  grep -qE '^# [^#]' "$f" && FAIL "a top-level '#' heading in the body (the H2 is the page heading)" || true

  # --- leaks ----------------------------------------------------------------------
  # Lines outside the body are blanked rather than dropped, so a hit's line number is the file's.
  awk -v h="${headl:-$fmend}" -v b="$brl" '{ if (NR>h && NR<b) print; else print "" }' "$f" > "$TMP/body"
  hits "Jira key in customer prose" "no Jira keys in prose" \
    grep -noiE '(WEBUI|ELEMENTS|NXDOC|NXENG|NXP)-[0-9]+' "$TMP/body"
  hits "scanner name in customer prose — security work is one sentence, never named" "no scanner names" \
    grep -noiE '(sonar|sonarqube|sonarcloud|veracode|dependabot)' "$TMP/body"
  hits "CVE id in customer prose" "no CVE ids" \
    grep -noE 'CVE-[0-9]{4}-[0-9]+' "$TMP/body"
  # Case-sensitive on purpose: the prose says "Nuxeo Web UI", and only the lower-case hyphenated
  # form is an element or a CSS custom property.
  hits "CSS custom property in customer prose" "no CSS variables" \
    grep -noE '\-\-nuxeo-[a-z0-9-]+' "$TMP/body"
  hits "element name in customer prose — name the feature, not the component" "no element names" \
    grep -noE '\bnuxeo-[a-z][a-z0-9-]+' "$TMP/body"
  hits "PR number in customer prose" "no PR numbers" \
    grep -noE '(^|[^0-9A-Za-z_&])#[0-9]{2,6}\b' "$TMP/body"
  echo
}

check_index() { # <page> — the index of the page's own LTS line; PREV may override the outgoing slug
  local ix=$INDEX page=$1 slug inlts inline inver inpfx fmend want_o other n rr pr hl h stray heading in_o
  local prevslug="" prevver prev_o prevdir firsthref tro trc tdn
  slug=$(slug_of "$page"); parse_slug "$slug" || return
  inlts=$LTS; inline=$LINE; inver=$VER; inpfx=$PFX; local inseg=$SEG
  echo "== $ix (the $inline index page)"
  [ -f "$ix" ] || { FAIL "index page does not exist: $ix"; return; }
  [ "$(basename "$ix")" = index.md ] && [ "$(basename "$(dirname "$ix")")" = web-ui-release-notes ] \
    || FAIL "the index page is <lts>/web-ui/web-ui/web-ui-release-notes/index.md, got $ix"

  # --- front matter: frozen ---------------------------------------------------------
  # Governance rule 4: a developer may not change the front matter of an existing file. The
  # index is always an existing file, so this checks it is still what the repo holds.
  fmend=""; [ "$(head -1 "$ix")" = "---" ] && fmend=$(awk 'NR>1&&/^---$/{print NR; exit}' "$ix")
  [ -n "$fmend" ] || { FAIL "the index page's front matter is missing its opening or closing '---' fence"; return; }
  frontmatter "$ix" > "$TMP/ixfm"
  want_o="\"ft:originId\": \"${inpfx}web-ui-release-notes_index\""
  if grep -qxF "$want_o" "$TMP/ixfm"; then
    OK "this is the $inline index (${inpfx}web-ui-release-notes_index)"
  elif grep -qE '^"ft:originId": "nuxeo_nxdoc_(2023_)?web-ui-release-notes_index"$' "$TMP/ixfm"; then
    FAIL "this is the other LTS line's index — $inver belongs in the $inlts index; lint each index with its own line's page"
    return
  else
    FAIL "index front matter: expected $want_o — and never edit it (governance rule 4)"
  fi
  grep -qxF '"ft:title": "Web UI Release Notes"' "$TMP/ixfm" \
    || FAIL "index front matter: expected \"ft:title\": \"Web UI Release Notes\" — and never edit it (governance rule 4)"
  other=$(grep -vE '^"ft:(title|originId)": ' "$TMP/ixfm" | grep -v '^[[:space:]]*$')
  [ -z "$other" ] || FAIL "index front matter: unexpected lines — it is frozen to developers, so restore it from origin/main"

  hits "Handlebars syntax in the index — the old site's {{page …}} and multiexcerpt helpers print literally" "" grep -nF '{{' "$ix"
  hits "'<br/>' in the index — write '<br>'" "" grep -nF '<br/>' "$ix"

  n=$(grep -cxF '## Recently Released Changes' "$ix")
  [ "$n" = 1 ] || { FAIL "expected exactly 1 '## Recently Released Changes' heading, found $n"; return; }
  n=$(grep -cxF '## Previous Release Notes' "$ix")
  [ "$n" = 1 ] || { FAIL "expected exactly 1 '## Previous Release Notes' heading, found $n"; return; }
  rr=$(grep -nxF '## Recently Released Changes' "$ix" | cut -d: -f1)
  pr=$(grep -nxF '## Previous Release Notes' "$ix" | cut -d: -f1)
  [ "$rr" -lt "$pr" ] || { FAIL "'## Recently Released Changes' (line $rr) must come before '## Previous Release Notes' (line $pr)"; return; }

  # --- Recently Released Changes: a verbatim copy of the new page ----------------------
  # There is no transclusion any more. The index carries its own copy of the latest release,
  # so a copy that drifts from the page publishes two versions of the same notes.
  heading="$WHATS$inline (Version $inver)"
  awk -v a="$rr" -v b="$pr" -v w="$WHATS" 'NR>a&&NR<b&&index($0,w)==1{print NR": "$0}' "$ix" > "$TMP/ixheads"
  n=$(wc -l < "$TMP/ixheads" | tr -d ' ')
  if [ "$n" -ne 1 ]; then
    FAIL "expected exactly 1 release heading under 'Recently Released Changes', found $n — the outgoing release's copy is replaced, not stacked"
    sed 's/^/        /' "$TMP/ixheads"
  else
    hl=$(cut -d: -f1 "$TMP/ixheads")
    h=$(sed -n "${hl}p" "$ix")
    if [ "$h" != "$heading" ]; then
      FAIL "'Recently Released Changes' shows '$h' — replace it with the $inver release, copied from the page from its heading to <br>"
    else
      stray=$(awk -v a="$rr" -v b="$hl" 'NR>a&&NR<b&&NF{print "line "NR": "$0}' "$ix")
      [ -z "$stray" ] || { FAIL "content between '## Recently Released Changes' and the release heading"; printf '%s\n' "$stray" | sed 's/^/        /'; }
      # -B: blank-line placement is not content. Everything else must match.
      if diff -B <(after_heading "$page") <(awk -v a="$hl" -v b="$pr" 'NR>a&&NR<b' "$ix") > "$TMP/ixcopy"; then
        OK "'Recently Released Changes' is a verbatim copy of the $inver page"
      else
        FAIL "the index's copy of $inver differs from the page (< page, > index) — copy the page from its heading to <br>, verbatim:"
        sed 's/^/        /' "$TMP/ixcopy" | head -12
      fi
    fi
  fi

  # --- Previous Release Notes: an HTML table, newest first ------------------------------
  awk -v p="$pr" 'NR>p' "$ix" > "$TMP/prev"
  # every HTML comment under the heading, one per output line
  awk 'c{ buf=buf" "$0; if (index($0,"-->")) { print buf; c=0 }; next }
       /<!--/{ buf=$0; if (index($0,"-->")) print buf; else c=1 }
       END{ if (c) print "UNCLOSED " buf }' "$TMP/prev" > "$TMP/comments"
  in_o="${inpfx}web-ui-release-notes-${slug}_index"
  grep -q '^UNCLOSED ' "$TMP/comments" \
    && FAIL "an HTML comment under 'Previous Release Notes' is never closed — '<!--' without '-->' swallows the table" || true
  if grep -v '^UNCLOSED ' "$TMP/comments" | grep -F "$DOCS_URL$in_o" | grep -q '<tr>.*</tr>'; then
    OK "pre-staged commented <tr> for $inver present"
  elif grep -E "web-ui-release-notes-$slug([^0-9]|\$)" "$TMP/comments" | grep -q '| *\['; then
    FAIL "the pre-staged row for $inver is in the old Markdown-table form — write it as a commented <tr> (format-template.md)"
  else
    FAIL "no pre-staged commented <tr> for $inver — format-template.md: '<!--', a <tr> linking $DOCS_URL$in_o, '-->', ready for the next release to move into the table"
  fi

  if ! { grep -qE '^<table([ >]|$)' "$TMP/prev" && grep -qxF '<tbody>' "$TMP/prev" \
         && grep -qxF '</tbody>' "$TMP/prev" && grep -qxF '</table>' "$TMP/prev"; }; then
    FAIL "no HTML <table> with <tbody> … </tbody> under 'Previous Release Notes'"
    echo; return
  fi
  # Only the pre-staged comment and the table belong under the heading. Checking the rows and
  # the comments said nothing about a line outside both — such as the migration's Markdown row,
  # uncommented above the table — which renders on the index and was checked by nothing.
  local outside
  outside=$(awk -v p="$pr" 'c{ if (index($0,"-->")) c=0; next }
      /<!--/{ if (!index($0,"-->")) c=1; next }
      /^<table([ >]|$)/{ t=1 } t{ if ($0=="</table>") t=0; next }
      NF{ print "line "(NR+p)": "$0 }' "$TMP/prev")
  if [ -n "$outside" ]; then
    FAIL "content under 'Previous Release Notes' outside the pre-staged comment and the table — it renders, and nothing checks it"
    printf '%s\n' "$outside" | head -5 | sed 's/^/        /'
  fi
  awk 'c{ if (index($0,"-->")) c=0; print ""; next }
       /<!--/{ if (!index($0,"-->")) c=1; print ""; next } {print}' "$ix" > "$TMP/ixnocomment"
  hits "a Markdown table row in the index — tables are HTML (Confluence: Updating Existing Documentation)" "" \
    grep -nE '^[[:space:]]*\|.*\|[[:space:]]*$' "$TMP/ixnocomment"
  hits "an old-site link in the index — cross-reference with ${DOCS_URL}<origin id>" "" \
    grep -nE 'doc\.nuxeo\.com|\]\(/nxdoc/' "$TMP/ixnocomment"

  # the rows, with comments stripped
  awk '/^<tbody>$/{f=1; next} /^<\/tbody>$/{f=0} f' "$TMP/prev" \
    | awk 'c{ if (index($0,"-->")) c=0; next } /<!--/{ if (!index($0,"-->")) c=1; next } {print}' > "$TMP/rows"
  hits "the incoming version $inver already has a row in Previous Release Notes — it belongs under 'Recently Released Changes' until it is superseded" "" \
    grep -nF "$in_o" "$TMP/rows"
  hits "a Markdown table row inside the HTML table" "" grep -nE '^[[:space:]]*\|' "$TMP/rows"
  hits "Markdown inside a table cell — cell text is HTML, not Markdown (Confluence: Updating Existing Documentation)" "" \
    grep -nE '\*\*|\]\(' "$TMP/rows"
  hits "a link that is not ${DOCS_URL}<origin id>" "every row links ${DOCS_URL}<origin id>" bad_hrefs "$TMP/rows"
  hits "a raw '&' in the table — escape it as '&amp;'" "" raw_amp "$TMP/rows"
  # Per row, not in total: one row of 1 cell and one of 3 add up to two cells a row.
  local badrows
  tro=$(grep -o '<tr>' "$TMP/rows" | wc -l | tr -d ' ')
  badrows=$(awk '/<tr>/{ if (open) print "row "r" (from <tr> "r"): a new <tr> before </tr>"; open=1; n=0; r++ }
                 open{ n += gsub(/<td>/, "<td>") }
                 /<\/tr>/{ if (!open) print "a </tr> with no <tr>"; else if (n != 2) print "row "r": "n" <td> cell(s), expected 2"; open=0 }
                 END{ if (open) print "row "r": never closed" }' "$TMP/rows")
  if [ -n "$badrows" ]; then
    FAIL "malformed table rows (two <td> cells per <tr>, newest first):"
    printf '%s\n' "$badrows" | head -5 | sed 's/^/        /'
  else
    OK "$tro table rows, two cells each"
  fi

  # --- the outgoing release ---------------------------------------------------------
  # Strictly N-1, not "the newest predecessor that exists": the migration skipped the pages
  # that were hidden at the time, so walking back would step over exactly the page that is
  # missing. --prev is for a release number that was genuinely never shipped.
  if [ -n "$PREV" ]; then prevslug=$PREV
  elif [ "$SEG" -gt 1 ]; then
    if [ "$inlts" = lts-2025 ]; then prevslug="2025-$((SEG - 1))-0"; else prevslug="3-1-$((SEG - 1))"; fi
  fi
  if [ -n "$prevslug" ]; then
    if ! parse_slug "$prevslug" || [ "$LTS" != "$inlts" ]; then
      FAIL "--prev '$prevslug' is not an $inline slug"; echo; return
    fi
    prevver=$VER
    if [ "$SEG" -ge "$inseg" ]; then
      FAIL "--prev $prevver is not older than $inver"; echo; return
    fi
    prev_o="${PFX}web-ui-release-notes-${prevslug}_index"
    prevdir="$(dirname "$(dirname "$page")")/web-ui-release-notes-$prevslug"
    if [ -f "$prevdir/index.md" ]; then
      OK "the outgoing page $prevver exists"
    else
      FAIL "the outgoing page $prevdir/index.md does not exist, so its new row would link to an unresolved page. The 2026-11 migration skipped every page that was hidden at the time (2025.23.0, 3.1.38): port it from doc.nuxeo.com-content in this PR (doc-repo.md, 'Migration gap'). If $prevver never shipped, pass --prev <slug>."
    fi
    firsthref=$(grep -oE 'href="[^"]*"' "$TMP/rows" | head -1)
    if [ "$firsthref" = "href=\"$DOCS_URL$prev_o\"" ]; then
      OK "the outgoing version $prevver is the first row of Previous Release Notes"
    elif grep -qF "$prev_o" "$TMP/rows"; then
      FAIL "the outgoing version $prevver is in the table but not the first row — newest first"
    else
      FAIL "the outgoing version $prevver has no row in Previous Release Notes — move its pre-staged row to the top of <tbody>"
    fi
    if grep -qE "web-ui-release-notes-$prevslug([^0-9]|\$)" "$TMP/comments"; then
      FAIL "the outgoing version's pre-staged comment is still there — its row moved into the table, so delete the comment"
    fi
  fi
  echo
}

if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
  awk 'NR>1{ if ($0 !~ /^#/) exit; sub(/^# ?/, ""); print }' "$0"
  echo "error: pass one page, or both pages of the pair." >&2
  exit 2
fi

for f in "$@"; do check_page "$f"; done

# --- twins -----------------------------------------------------------------------
# Everything below the release heading. ft:title, ft:originId, the Tip's upgrade-notes link
# and the heading itself legitimately differ between the lines; nothing else may.
if [ "$#" -eq 2 ]; then
  echo "== twins (the customer-facing body must be identical below the heading line)"
  n25=""; n31=""
  for f in "$1" "$2"; do
    s=$(slug_of "$f")
    if [[ $s =~ ^2025-([1-9][0-9]*)-0$ ]]; then n25=${BASH_REMATCH[1]}
    elif [[ $s =~ ^3-1-([1-9][0-9]*)$ ]]; then n31=${BASH_REMATCH[1]}; fi
  done
  # The pair must be the matching LTS pair. Without this, a 2025.24.0 page and a 3.1.38 page
  # with identical bodies pass, approving the wrong release combination.
  if [ -z "$n25" ] || [ -z "$n31" ]; then
    FAIL "the twin check needs one 2025-N-0 page and one 3-1-Z page; got '$(slug_of "$1")' and '$(slug_of "$2")'"
  elif [ "$n31" -ne "$((n25 + 15))" ]; then
    FAIL "these are not the matching LTS pair: 2025.$n25.0 pairs with 3.1.$((n25 + 15)), not 3.1.$n31"
  else
    OK "matching LTS pair (2025.$n25.0 / 3.1.$n31)"
  fi
  # -B: blank-line placement is not content. Content parity is the rule.
  if diff -B <(after_heading "$1") <(after_heading "$2") > "$TMP/twin"; then
    OK "the two bodies are identical"
  else
    FAIL "the two bodies differ — always a defect in the notes, never a real per-line difference:"
    sed 's/^/        /' "$TMP/twin" | head -20
  fi
  echo
fi

[ -n "$INDEX" ] && check_index "$1"

printf '%s\n' "-----"
if [ "$fails" = 0 ]; then
  printf 'clean — %s warning(s)\n' "$warns"
else
  printf '%s FAIL(s), %s warning(s) — fix before the review skill sees it\n' "$fails" "$warns"; exit 1
fi
