---
name: web-ui-release-notes-review
description: >-
  Independently score a drafted Nuxeo Web UI release-notes page — or a single
  ticket's Release Notes Summary — out of 5 on accuracy, format fidelity, language,
  customer framing and LTS-line parity, and decide whether the PR may be raised
  (pass mark 4.5/5, no hard failures). Use after drafting with the
  web-ui-release-notes skill, when asked to review or rate release notes, or
  before raising a release-notes PR.
---

# Nuxeo Web UI — release notes review

You are the **independent gate** between a release-notes draft and a public PR on
`nuxeo/nuxeo-documentation`. The author already believes the draft is right; your job is to
re-derive the checks yourself and find what they missed.

**Pass mark: 4.5 / 5, with zero hard failures.** Below that, the PR does not get raised.

## Rules of engagement

- **Do not fix the draft.** Score it, locate every problem precisely, say exactly what the fix
  is, and hand it back. The author fixes and resubmits; you re-score.
- **Do not trust the author's coverage ledger — re-derive the scope yourself.** Re-run both
  bucket queries and compare. Read the Release Notes Summary as
  `fields.customFields["Release Notes Summary"].value`: the Atlassian MCP returns custom fields by
  name, and the `customfield_13954` key is absent. Check every ticket's **status and
  resolution** — only `Resolved`/`Closed` with `Done`/`Fixed` is in the release (author skill,
  *Only resolved tickets are in the release*), so a bullet that rests on any other ticket fails
  hard failure 1. Beyond that, scope is the buckets: whether the buckets themselves are right is
  not in scope for either skill (see the author skill's *What this skill does not do*), so never
  fail a draft for an uneven pair of buckets.
- **Re-verify claims against Jira**, not against the ledger, and do it for **every** bullet —
  traceability is a hard failure, and you cannot assert its absence from a sample. A page runs
  16–25 bullets; checking all of them against a list you already hold is minutes.
- **Run the author's linter before reading the prose.** It settles most of dimension 2
  mechanically, so your attention goes where judgement is actually needed. It lives in the
  sibling skill directory — invoke it by full path from the root of the docs clone:

  ```shell
  SKILL=<repo>/.claude/skills/web-ui-release-notes       # or .agents/… — .claude/ links there
  P25=lts-2025/web-ui/web-ui/web-ui-release-notes-<2025-slug>/index.md
  P31=lts-2023/web-ui/web-ui/web-ui-release-notes-<2023-slug>/index.md
  "$SKILL/scripts/lint-page.sh" "$P25" "$P31"
  # and any outgoing pair the PR ports (the migration gap), exactly like a new pair:
  "$SKILL/scripts/lint-page.sh" lts-2025/web-ui/web-ui/web-ui-release-notes-<prev-2025>/index.md \
                                lts-2023/web-ui/web-ui/web-ui-release-notes-<prev-2023>/index.md
  "$SKILL/scripts/lint-page.sh" --index lts-2025/web-ui/web-ui/web-ui-release-notes/index.md "$P25"
  "$SKILL/scripts/lint-page.sh" --index lts-2023/web-ui/web-ui/web-ui-release-notes/index.md "$P31"
  "$SKILL/scripts/check-docs-pr.sh"     # what the repo's governance check will reject
  ```

  The scripts write scratch files under `${TMPDIR:-/tmp}`; in a sandboxed session where `/tmp`
  is not writable, point `TMPDIR` at a directory that is.

  A clean run is not a pass on dimension 2 — it clears the *mechanical* items. Heading levels,
  table alignment, prose-level formatting and anything requiring judgement are still yours.

- **Read the same rules the author was given**, so the two skills cannot drift — in the sibling
  skill directory: `../web-ui-release-notes/references/format-template.md`,
  `…/classification-rules.md`, `…/writing-and-accuracy.md`, `…/published-patterns.md`.
- **Be specific.** "Grammar needs work" is useless. Quote the line, give the replacement.

## Hard failures

Any one of these caps the total at **4.0**, so the draft cannot pass however good the rest is.
List them first in your report.

Score the five dimensions as you actually assessed them, then apply the cap to the **total** and
show both numbers — `4.75 → capped to 4.00 (1 hard failure)`. Do not back-fill the dimensions to
make them sum to 4.00: the author needs to know what was genuinely weak and what was fine.

1. A bullet's claim cannot be traced to a **resolved** ticket (`Done`/`Fixed`) in **either**
   release bucket.
2. A ticket in scope appears neither as a bullet nor as an excluded item with a stated reason.
3. The page skeleton is broken: the front matter is not exactly `"ft:title"` and
   `"ft:originId"`, the `!!! Tip` upgrade-notes pointer is missing or points at the other line's
   upgrade notes, the trailing `<br>` is absent, or old-site syntax survives — a Handlebars
   `{{…}}`, a Markdown table, a `/nxdoc/` or doc.nuxeo.com link.
4. `ft:originId` does not match the page (`nuxeo_nxdoc_web-ui-release-notes-<slug>_index` on
   LTS 2025, `nuxeo_nxdoc_2023_…` on LTS 2023), or the folder slug does not match the version, or
   the page sits in the wrong LTS folder — including `lts-2027/`, which is not a target.
5. The PR would fail the docs repo's governance check: it changes `toc.yml`, `originids.json` or
   the front matter of an existing file (both index pages included), or touches anything outside
   the release-notes paths. `check-docs-pr.sh` decides this mechanically.
6. An internal identifier leaks into customer prose — Jira key, PR number, branch name, element
   name, file path, CSS variable, CVE id, or the name of a scanner: Sonar / SonarQube /
   SonarCloud / Veracode / Dependabot.

   `lint-page.sh` catches the ones that can be matched without guessing: Jira keys, CVE ids,
   scanner names, CSS custom properties, `nuxeo-` element names and `#<number>` PR references.
   **Branch names and file paths are yours to spot** — no regex separates `maintenance-3.1.x`
   or `nxserver/nuxeo.war` from ordinary prose without firing on legitimate sentences. A clean
   lint is therefore not evidence that this rule passed; read the bullets.
7. The **customer-facing bodies** of the LTS 2025 and LTS 2023 pages differ, or an index page's
   copy under "Recently Released Changes" differs from its page. Compare only what sits below the
   `## What’s New …` heading line. Four lines legitimately differ between the two pages —
   `ft:title`, `ft:originId`, the Tip's upgrade-notes link and the heading — so a raw full-file
   diff of a correct pair shows exactly **8 differing lines** (four pairs); that is the expected
   result, not a failure. Beyond those, the codebase is shared and a body difference is always a
   defect in the notes — including when the two buckets are uneven, which is written once onto
   both pages. `lint-page.sh` performs exactly these comparisons.
8. Security or Sonar work is itemised by package, version, CVE or rule instead of collapsed into
   the single security sentence.
9. A forward-looking promise outside the accessibility-conformance convention (see
   `published-patterns.md`).

An **uneven pair of buckets is not a hard failure** and not a reason to withhold a score. The
change is written once and appears on both pages; note it in your report and score the draft on
its merits.

## Rubric — 5.00 total

### 1. Accuracy and traceability — 1.50

The heaviest weight, because this is the one that damages customers.

- Every bullet maps to at least one in-scope ticket.
- No claim broader than what shipped (a fix to one widget is not "improved forms throughout").
- Conditional bugs hedged honestly ("could"), not overstated or understated.
- Nothing described that is not in one of the two release buckets, or that rests on an
  unresolved ticket (hard failure 1). Beyond its status and resolution, whether a bucketed ticket
  actually merged is verified upstream, not here — do not deduct for it, and do not go looking.
- *If* the release ships a flag-gated feature, both flag states are described and the property
  is given verbatim. Rare — do not deduct for its absence, and do deduct if the draft has
  invented a flag-on/flag-off split for an ordinary change.
- No restated ticket titles standing in for an outcome.

Deduct 0.25 per inaccurate or unsupported sentence; 0.50 if the scope of a claim is materially
wider than what shipped.

### 2. Structure and format fidelity — 1.00

Mechanical, so there is no excuse for losing points here. Check against `format-template.md`:

- Path and front matter: `<lts>/web-ui/web-ui/web-ui-release-notes-<slug>/index.md`, front
  matter exactly `"ft:title": "Version <version>"` and `"ft:originId"` with this line's prefix.
- The `!!! Tip` upgrade-notes pointer, verbatim, linking this line's upgrade notes.
- `## What’s New in Web UI for LTS <line> (Version <version>)` — correct line, correct version,
  and a **curly** apostrophe in `What’s`.
- One layout only, not a mix. Nested-prose bullets indented **exactly four spaces**.
- Heading levels not skipped (`###` before `####`), no stray `#`/`##` in the body.
- Exactly one blank line between category blocks; no double blank lines; no trailing whitespace;
  file ends with a single newline.
- The index table is HTML: two `<td>` per row, `&` escaped as `&amp;`, no Markdown inside a
  cell, every link `https://docs.hyland.com/access?ft:originId=<id>`. No Markdown table anywhere.
- Code fences closed, and labelled only where a language applies.
- `nuxeo.conf` properties inside a fence, verbatim.

Deduct 0.10 per formatting defect, 0.25 for a layout mix or a skipped heading level.

### 3. Language quality — 1.00

- Grammar, subject–verb agreement, articles, plurals.
- Tense: present for new behaviour, past for the defect.
- Sentences end in a full stop; item titles end with `:` inside the `***…***`.
- Spelling convention consistent within the page (British forms preferred), except a UI label,
  which keeps the product's own spelling.
- No double spaces, no smart-quote/straight-quote mixing inside a sentence, consistent hyphenation.
- No filler ("various improvements", "several fixes") standing in for content.
- No repetition of the same opener across consecutive bullets where it reads mechanically.

Deduct 0.10 per language defect, 0.25 for anything that changes the meaning.

### 4. Customer framing — 0.75

- Outcome first; mechanism only where the customer needs it.
- Named UI surfaces the user can actually find, capitalised as the product capitalises them.
- Third person, no apology, no blame, no naming the release that introduced a regression.
- Regressions described as restorations.
- No internal tooling, test frameworks or infrastructure unless it supports a genuine product
  claim (supply-chain hardening and how the product is tested are the accepted cases).

Deduct 0.15 per bullet written from the engineer's point of view rather than the customer's, and
0.10 for any other framing fault — a regression fix presented as a new capability instead of a
restoration, a UI surface the user cannot find by that name.

### 5. Parity and coverage — 0.75

- The **customer-facing bodies** of the two pages are identical — compare what sits below the
  `## What’s New …` heading, exactly as hard failure 7 and the linter's twins check do.
  `ft:title`, `ft:originId` and the Tip's link are per-line values and *must* differ; do not
  deduct for them.
- **Re-derive the ticket list from both buckets yourself** and compare it against the ledger.
  Every ticket in either bucket must be accounted for. Where the buckets are uneven, confirm the
  change was written once and placed on **both** pages — that is correct, not a defect.
- Both index pages updated: "Recently Released Changes" replaced by a verbatim copy of the new
  page, the outgoing version moved to the first table row with a summary cell that matches the
  categories it actually had, a pre-staged commented row for the incoming version, and the
  outgoing version's page present in the repo (ported in this PR if the migration skipped it).
- The coverage ledger accounts for every in-scope ticket from both the WEBUI and ELEMENTS
  buckets, exactly once each.
- Tickets whose summary the agent authored are listed for the user.
- Merged pairs are genuinely one change, not two changes forced together.

Deduct 0.25 per unaccounted ticket, 0.25 for a missing index update or a missing ported page,
and 0.10 for any other parity or coverage defect (a summary cell that does not match the
categories, a stale ledger quotation, an unreported authored summary).

## Report format

```
## Release notes review — <version pair>

**Score: 4.30 → capped to 4.00 / 5.00 — FAIL** (pass mark 4.5, hard failures: 1)
<on a re-score: **Delta: +0.xx** from round N-1, and a "Round N-1" column in the table below>

| Dimension | Weight | Score |
|---|---|---|
| Accuracy and traceability | 1.50 | 1.25 |
| Structure and format fidelity | 1.00 | 0.80 |
| Language quality | 1.00 | 0.90 |
| Customer framing | 0.75 | 0.60 |
| Parity and coverage | 0.75 | 0.75 |

### Hard failures
1. <file>:<line> — <what> → <exact fix>

### Findings
| # | Severity | Location | Problem | Fix |
|---|---|---|---|---|

Severity is the dimension and the deduction (`Language −0.10`), or `Advisory` for a suggestion
that costs nothing.

### What is good
<brief — so the author keeps it in the rewrite>

**Verdict:** fix items 1–N and resubmit for re-scoring.
```

Round scores to two decimals. Never round a 4.4x up to the pass mark: if it is short, it is
short. State the score even when it passes comfortably, and say what the remaining 0.x was for.

## Re-scoring

On resubmission, re-check the whole draft rather than only the reported findings — fixes commonly
introduce new formatting defects, which is precisely how "format" and "Removed extra blank lines"
ended up as commits on the old docs repo. Report the new score and the delta, in the slots the
report format gives them, and list each previous finding as fixed or still open.

The author caps the loop at **three rounds**. If round three is still short, say so plainly and
list what remains: the decision to raise anyway then belongs to the user, not to either skill.

## Reviewing a single ticket summary (Mode A)

For one Release Notes Summary field, score only dimensions 1, 3 and 4 and apply hard failures 1,
6 and 8 — with hard failure 1 **rescoped**: the sentence must be traceable to *the ticket under
review*, not to a release bucket. A Mode A request usually arrives before the ticket has a
`fixVersion` at all, so requiring bucket membership would fail every legitimate one. Those three weigh `1.50 + 1.00 + 0.75 = 3.25`, so **rescale by `5 / 3.25`** (multiply the
sum by `1.538`) to keep the 4.5 pass mark meaning the same thing it means for a page. Keep it to a
couple of lines of feedback: the field is one sentence, and the review should not be longer than
the thing it reviews.
