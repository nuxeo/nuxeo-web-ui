---
name: web-ui-release-notes
description: >-
  Write the customer-facing release notes for a Nuxeo Web UI release. One page per
  LTS line covers BOTH repositories (nuxeo-web-ui and nuxeo-elements), so the WEBUI
  and ELEMENTS release buckets are both in scope. Works out the version pair itself
  (2025.N.0 and its paired 3.1.Z), takes scope from the two fixVersion buckets,
  writes and fills any missing per-ticket "Release Notes Summary", groups and drafts
  the two pages with a coverage ledger, gets them scored by the
  web-ui-release-notes-review skill (4.5/5 to pass), then raises one PR for both
  lines on the nuxeo/nuxeo-documentation repo (docs.hyland.com). Also handles the
  single-ticket "release notes summary" request. Use when asked for release notes for a version or a ticket, when handed
  an NXDOC release-notes ticket, or when preparing release-notes PRs.
---

# Nuxeo Web UI — release notes

You produce the **public, customer-facing** record of a Web UI release, published on
docs.hyland.com from the `nuxeo/nuxeo-documentation` repo. Customers, support and pre-sales quote it back when something does not behave as
promised, so the bar is: **every sentence is traceable to a ticket in the release buckets, and
nothing in those buckets is silently omitted.**

**One release, one page per LTS line, two repositories.** `nuxeo-web-ui` and `nuxeo-elements`
release together on the same version number, and there is a *single* set of Web UI release notes
covering both. Both Jira release buckets — **WEBUI** and **ELEMENTS** — are always in scope. A
customer installs one Web UI package and does not know or care which repo a fix came from.

Two modes. Work out which one is being asked for before doing anything:

| Mode | Trigger | Output |
|---|---|---|
| **A — Ticket summary** | "release notes summary for WEBUI-2108", a single Jira key/URL | One or two sentences, written into the ticket's **Release Notes Summary** field |
| **B — Release page** | "release notes for 2025.20.0", "the next release", an NXDOC ticket, release-day prep | Two markdown pages (one per LTS line) + index updates, reviewed and scored, then one PR on `nuxeo-documentation` |

## What this skill does not do

**Scope comes from the two Jira release buckets, and this skill trusts them.** Verifying the
buckets — that every `fixVersion` actually merged, that nothing merged is missing a
`fixVersion`, that the two lines hold the same set of tickets — is *release management*, not
release-notes writing. It happens **before** this skill is dispatched, today by hand and in
future by a separate release-checklist skill. So:

- Do not reconcile the buckets against `git log`, and do not count one bucket against the other.
- Do not stop, block or chase a ticket that sits in one bucket only. Write it once; it appears
  on both pages like every other change (the codebase is shared, so the pages are always twins).
- If something about the buckets looks wrong, **mention it in the handover and keep drafting.**
  Never withhold the draft over it.

The one place this skill still reads a repo is Step 1, to name the version — not to audit scope.

## Sources of truth

Never write from memory or from a code diff alone. These are the only authoritative inputs:

| What | Where |
|---|---|
| Per-ticket customer sentence | Jira field **Release Notes Summary** (`customfield_13954`, plain text) |
| Longer per-ticket detail | Jira field **Release Notes Description** (`customfield_13943`, rich text) |
| Release scope | `fixVersion` in **both** the **WEBUI** and **ELEMENTS** projects — the single source of scope |
| Next version | `package.json` `version` (`<next>-SNAPSHOT`) on each release branch — see Step 1 |
| Published pages | `nuxeo/nuxeo-documentation`, branch `main` — folder `lts-2025/` (LTS 2025), folder `lts-2023/` (LTS 2023). **Not** the old `doc.nuxeo.com-content`, which it replaced in November 2026 (`references/doc-repo.md`) |
| Page path | `<lts>/web-ui/web-ui/web-ui-release-notes-<slug>/index.md` |
| Index page | `<lts>/web-ui/web-ui/web-ui-release-notes/index.md` — a sibling folder of the pages |
| Navigation and page ids | `<lts>/web-ui/web-ui/toc.yml` and `<lts>/originids.json` — **the Documentation team edits these, never you** |
| Live site | docs.hyland.com — <https://docs.hyland.com/access?ft:originId=nuxeo_nxdoc_web-ui-release-notes_index> (LTS 2025) |
| Docs repo rules | `GOVERNANCE.md` in that repo, and the Confluence ND folder **Nuxeo Documentation Process** (`4419977879`) |
| Release process | Confluence **WEB UI Release Checklist** (page `4276715819`) |
| Scope verification *(upstream — not this skill's job)* | Confluence **WEB UI and Elements Release Ticket Verification Guide** (page `4277207540`) |
| Version pairing | Confluence **Nuxeo Web UI LTS 2023 & 2025 Release mapping** (page `3523969324`) |
| Lessons from past releases | Confluence **Web UI Release Notes — Feedback & Lessons Log** (page `4309167086`) — **read it before drafting**; write to it per Step 12 |

Reference files in this skill:

- `references/doc-repo.md` — **read before touching the docs repo.** It is a large public repo
  shared across all Nuxeo documentation, it moved in November 2026, and a governance check
  rejects some edits outright. The move, the folder model, governance, PR conventions, the
  migration gap, and the conventions learned the hard way.
- `references/classification-rules.md` — what goes in, what stays out, which category
- `references/format-template.md` — page skeleton, front matter, layouts, index update, porting a page
- `references/writing-and-accuracy.md` — voice, vocabulary, accuracy gates
- `references/published-patterns.md` — what 18 published releases actually look like
- `references/example-2025-18-0.md` — one release traced ticket by ticket

---

## Mode A — the per-ticket summary

1. **Read the ticket properly.** Fetch `summary`, `description`, `status`, `issuetype`,
   `priority`, `labels`, `components`, `resolution` **and `comment`**. The comments usually hold
   the real behaviour change; the title is the symptom as first reported, which is often not the
   same thing and sometimes plainly wrong.
2. **Find what a user would notice.** Open the linked PR(s) if the ticket text is thin. What
   could a customer do wrong or badly before, and what happens now?
3. **Write one sentence, two at most**, per `references/writing-and-accuracy.md`. Outcome first,
   mechanism second or not at all. No ticket keys, element names, stack traces, PR or branch
   references.
4. **Write it into Release Notes Summary** (`customfield_13954`) — but only if the field is
   **empty**. Filling an empty one is in scope (see Guardrails); overwriting a summary a human
   already wrote is not, so if there is one, stop and do step 5 instead. Plain single-line text,
   via the Atlassian MCP `editJiraIssue` tool:

   - `cloudId` is `252cce86-035e-4b0e-abd2-3c002935632f` (site `hyland.atlassian.net`) — every
     Jira call needs it; `getAccessibleAtlassianResources` re-derives it if that ever changes.
   - `fields: { "customfield_13954": "<your sentence>" }`.
   - **Read the issue back** afterwards and confirm the field holds your text. A write that
     silently no-ops looks identical to success.
   - If `customfield_13954` errors as unknown, do not guess another id: fetch the field list
     (`getJiraIssueTypeMetaWithFields`, or the issue's `names` expansion) and match on the field
     *name* "Release Notes Summary". Hard-coded custom-field ids are the classic silent breakage.

   If the change needs more — a new `nuxeo.conf` property, a behaviour switch, an upgrade caveat
   — also fill **Release Notes Description** (`customfield_13943`).
5. Do not silently rewrite a summary a human already wrote. If it is inaccurate, say what is
   wrong and propose the correction.

---

## Mode B — the release page

### Step 1 — Work out which release you are writing

Do not ask the user for the version if they did not give one, and do not guess it. It is
deterministic.

```shell
# from the directory holding the nuxeo-web-ui and nuxeo-elements clones as siblings
"$SKILL/scripts/resolve-release.sh"            # or: … 2025.20.0   (either line's version)
```

`$SKILL` is this skill's own directory. **The scripts live here, not in the repo you happen to
be standing in** — you will be inside the `nuxeo-documentation` clone for most of Mode B, so
invoke them by full path. Set it once:

```shell
SKILL=<repo>/.claude/skills/web-ui-release-notes     # or .cursor/… / .agents/… — same files
```

That prints both versions, the last stable tag per line, both page paths and origin ids, the
two outgoing versions whose pages must already exist, and the live links, and fails loudly if
the two repos disagree.
Run it rather than doing the arithmetic by hand. It reads `package.json` on each release branch
— the `<next>-SNAPSHOT` version there *is* the next release — and cross-checks the pair.

Then confirm it against Jira, which also gives you the planned release date:

```
project in (WEBUI, ELEMENTS) AND fixVersion in unreleasedVersions() ORDER BY project, key
```

The two lines must be a valid pair:

```
LTS 2025:  2025.N.0        LTS 2023:  3.1.(N+15)
```

Pairs confirmed **as of 2026-09** (this list grows every release and is not maintained here):
`2025.17.0 ↔ 3.1.32`, `2025.18.0 ↔ 3.1.33`, `2025.19.0 ↔ 3.1.34`, `2025.20.0 ↔ 3.1.35`. The +15
offset has held since 2025.3.0, but **the mapping page is authoritative** — read it rather than
trusting this list or the arithmetic.

**If `nuxeo-web-ui` and `nuxeo-elements` disagree on the version for the same line**, the
promotion/alignment cycle is mid-flight. Stop and report it; do not pick one.

**Read the Feedback & Lessons Log first** (page `4309167086`). It is the register of what went
wrong on previous releases and what was done about it, including issues that were captured but
not yet fixed. Rows still marked **Captured** are live traps — check whether any applies to this
release before you draft, not after a reviewer finds it again.

Report back what you resolved before continuing: the two versions, the planned release date and
the ticket count per bucket. Report the counts as information, not as a gate — an uneven pair is
not yours to resolve (see *What this skill does not do*).

Then check that the two **outgoing** pages `resolve-release.sh` names exist in the docs repo. The
November 2026 migration skipped every page that was hidden at the time — 2025.23.0 and 3.1.38 —
so the first release after it has to port them (`references/doc-repo.md`, *Migration gap*).
Report which ones you will port.

### Step 2 — Take the scope from the two buckets

```
project in (WEBUI, ELEMENTS) AND fixVersion = "2025.20.0" ORDER BY project, key
project in (WEBUI, ELEMENTS) AND fixVersion = "3.1.35"    ORDER BY project, key
```

That is the scope. Both buckets are always in scope, because one page covers both repos.

Take the **union** of the two buckets as the ticket list you must account for. A ticket that
appears in one bucket only is still written once and still appears on both pages — see *What
this skill does not do* above. Note it in the handover; do not act on it.

For each ticket fetch `summary`, `issuetype`, `status`, `resolution`, `components`, `assignee`,
`issuelinks` and the two release-notes fields (Step 3). That is everything you need: the notes are written
from the tickets, not from the code.

**The response will not fit in a tool result.** A real bucket is 45–50 tickets and returns
~90–160 KB, which overflows and gets spilled to a file. Expect that and work from the file with
`jq` rather than re-querying:

```shell
jq -r '.issues.nodes[] | [.key, .fields.status.name, (.fields.resolution.name//"-"),
        ((.fields.components//[])|map(.name)|join("/")),
        ((.fields.customfield_13954 // .fields.customFields["Release Notes Summary"].value // "")
          |tostring|length|tostring), .fields.summary] | @tsv' <saved-file>
```

Ask for only the fields listed above — never `*all`. The Atlassian MCP returns custom fields
**by name**, under `fields.customFields["Release Notes Summary"].value` (and the same for Release
Notes Description, which is present only when filled); the `customfield_13954` key is absent from
its responses. The recipe reads both, so it keeps working if that changes back. A recipe that
reads only the id reports every summary as empty, and you would write 48 summaries nobody needed.

### Step 3 — Collect the summaries, and fill the gaps yourself

Fetch `customfield_13954` (and `customfield_13943` where present) for every ticket in scope.

**What each field becomes on the page:**

| Field | Becomes |
|---|---|
| Release Notes Summary (`customfield_13954`) | the bullet — rewritten for the customer, never pasted through |
| Release Notes Description (`customfield_13943`) | the bullet's second sentence, or the `nuxeo.conf` fenced block, where it carries something the customer must act on. It is *not* published verbatim, and a page bullet never runs past two sentences — anything longer belongs in the feature documentation, not the notes |

The page is assembled from these fields, so **a ticket with an empty field is invisible** — that
is exactly how `WEBUI-2180` vanished from 2025.18.0 (see `references/example-2025-18-0.md`).

**By the time this skill runs, every ticket should already have a summary.** Chasing empty
fields belongs in the pre-release checklist, where the gap can be put to the people who
delivered the work. Treat authoring one as a **fallback**, not a normal step — and still report
every one you had to write, so the checklist gets tightened rather than the same gap recurring.

**Do Step 4's merge in your head first.** Roughly half the empty fields belong to a ticket that
is the sibling of one that already has a good summary (the same change filed once per repo), and
those need nothing written — they merge into the sibling's bullet. Author a summary only for a
change that is not already represented.

### Only resolved tickets are in the release

**A ticket that is not resolved is not in the release, whatever its `fixVersion` says.** Drop it,
per ticket — not per bullet, and never by reasoning from a sibling.

Keep a ticket only if **both** are true:

| | Requirement |
|---|---|
| Status | in the **done** category — `Resolved` / `Closed` |
| Resolution | a **delivering** one — `Done` or `Fixed` |

Everything else is excluded with its status as the stated reason in the Step 6 ledger:

- `Open`, `In QA`, `Ready for QA`, `In Progress` — **not merged**, so not in the release. A
  `fixVersion` gets added when work is planned, and it stays there whether or not the work lands.
- Closed with **no resolution**, or with `Won't Fix` / `Duplicate` / `Cannot Reproduce` /
  `Incomplete` — nothing shipped, so there is nothing to announce.

Two reasons this is strict rather than a judgement call:

1. **`fixVersion` is set by anyone, including other teams.** A ticket raised by another team, or
   one whose author set the version optimistically, sits in the bucket without having merged.
2. **This skill runs after code freeze.** Nothing unresolved *can* merge into the release after
   the freeze, so an unresolved ticket in the bucket is always a bucket-hygiene artefact — never
   work that is about to land.

**Do not rescue a bullet from a resolved sibling.** If the pair `WEBUI-nnnn` (resolved) +
`ELEMENTS-nnnn` (in QA) both describe one change, keep only what the **resolved** ticket's
evidence supports, and drop any detail that rests solely on the unresolved one. The resolved
ticket carries the bullet; the unresolved one contributes nothing to it.

Worked example, 2026-09-18 (2025.20.0): `ELEMENTS-2076` `Open`, `ELEMENTS-2006` `In QA` and
`ELEMENTS-2102` `Ready for QA` were all excluded. `ELEMENTS-2006`'s pair `WEBUI-482` was
`Resolved/Done`, so a bullet remained — but trimmed to the text-not-colour claim `WEBUI-482`
supports, dropping the form-level summary and ARIA detail that came only from `ELEMENTS-2006`.

If an unresolved ticket in the bucket looks like a mistake, say so in the handover. Getting the
`fixVersion` removed is release management, not yours.

When a field is empty on a ticket that **is** delivered and **is not** a merge sibling, **do not
skip it and do not stall**:

1. Run Mode A on it — read the ticket, its comments and its PR, and write the 1–2 line summary.
2. Write it into the ticket's Release Notes Summary field.
3. Include it in the release notes like any other ticket.
4. **Record it in the "authored by the agent" list.**

At the end you must hand the user that list explicitly, in this shape, so they can go back to the
people responsible and stop it recurring:

```
Tickets that had no Release Notes Summary — I wrote one and filled the field:

| Ticket | Component / owner | Summary I wrote |
|---|---|---|
| WEBUI-2180 | 3D, Addons | Fixed an issue where … |
```

**If you were asked for a rehearsal or dry run, do not write to Jira at all.** Draft the summary,
use it on the page, list it in the ledger, and say plainly in the handover that the field was not
filled. A rehearsal must not mutate other people's tickets.

Name the assignee or component owner where Jira gives you one, so the user knows whom to tell.
Flag it as a process gap, not a blocker: the release notes are complete either way, but the field
should have been filled by whoever delivered the ticket.

If a ticket genuinely has no customer-facing outcome, do not invent one — classify it as an
exclusion per `references/classification-rules.md` and say so in the ledger instead.

### Step 4 — Merge, classify and group

**One user-visible change is one bullet, however many tickets carry it — but only if it really
is one change.**

Find the candidates: tickets whose Release Notes Summary text is the same or nearly the same,
whose titles are the same sentence with the surface swapped ("Apply accessible text spacing to
*tags* / *form fields* / *document history filters*"), or that are joined by a Jira issue link
with both ends in the bucket (`Cloners`, `Relates`, `Split from/to`, `Dependency` are all used).
None of the three finds everything, so check all three — in 2025.20.0, `WEBUI-496` belongs to the
text-spacing bullet but is linked to none of its siblings.

Then decide on the **outcome**, not the relationship:

- **One outcome → one bullet.** The same change filed once per repo or per line, or split into
  "Part 1"/"Part 2". One sentence tells the whole story without losing anything.
- **Two outcomes → two bullets, even when the tickets are linked.** "Relates to" is a
  development relationship; it does not mean a customer experiences one improvement. Two
  independent fixes that happen to share a cause, a file or a sprint stay separate.
- **In doubt → keep them separate.** A missed merge costs a little redundancy. A wrong merge
  blurs two outcomes into one sentence and the customer stops recognising their own fix.
- **Never merge across the security boundary.** A ticket that folds into the single security
  sentence stays there; a behaviour fix keeps its own bullet. In 2025.20.0, `WEBUI-2227` relates
  to `WEBUI-2231` and `WEBUI-2232`, but those two are scanner configuration — merging on that
  link would pull scanner work into customer prose.

Then:

- **Classify** each merged item with `references/classification-rules.md`.
- **Group** into categories, most user-visible first, platform and security last.
- **Security and Sonar work collapses into a single sentence.** Never itemise CVEs, packages,
  versions or Sonar rules, and never use the words Sonar/SonarQube/Veracode in customer text.

### Step 5 — Write the two pages

Work in a sparse clone of `nuxeo/nuxeo-documentation`, on a branch off `main`
(`references/doc-repo.md`, *Working locally*). Both pages, both index pages and any ported page
go on **one branch**, for one PR.

Build both files exactly as `references/format-template.md` specifies: the
`web-ui-release-notes-<slug>/index.md` folder in the right LTS folder, the two-key front matter
(`ft:title`, `ft:originId`), the `!!! Tip` pointing at that line's upgrade notes, the
`What’s New …` heading naming the right LTS line and version, and the closing `<br>`.

Pick the layout per `references/published-patterns.md`. The two pages are twins: their
**customer-facing bodies** — everything below the `## What’s New …` heading — are identical. The
lines above it are not, and must not be: `ft:title`, `ft:originId` and the Tip's upgrade-notes
link are per-line values. So a raw diff of a correct pair shows exactly **8 lines** (those three
plus the heading, two sides each), which is a pass. The safest way to keep the twins honest is to
write one page, then **derive the other from it** by substituting only those four lines.

Then lint them in place, from the root of the docs clone, before anyone reads them:

```shell
"$SKILL/scripts/lint-page.sh" lts-2025/web-ui/web-ui/web-ui-release-notes-<2025-slug>/index.md \
                              lts-2023/web-ui/web-ui/web-ui-release-notes-<2023-slug>/index.md
```

It checks every mechanical thing the review skill scores:

- the path — `web-ui-release-notes-<slug>/index.md`, in the LTS folder that matches the version
  and in the `web-ui/web-ui` package, never under `lts-2027/`;
- the front matter — exactly `ft:title` and `ft:originId`, with this line's id prefix, and none
  of the old site's keys;
- the `!!! Tip` line verbatim, for the right LTS line;
- the `What’s New …` heading verbatim, including the **curly** apostrophe and the right LTS line,
  as the only H2, with nothing stray above it and `<br>` as the last line;
- old-site syntax that renders wrong in Fluid Topics — `{{…}}`, `<br/>`, Markdown tables,
  `/nxdoc/` and doc.nuxeo.com links;
- four-space nesting, no layout mixing, no legacy Era-2 prose-on-the-next-line, item titles
  ending in `:` inside `***…***`, balanced code fences;
- blank lines, trailing whitespace, tabs, the single final newline;
- leaked Jira keys, scanner names, CVE ids, element names, CSS variables and PR numbers in
  customer prose;
- and it diffs the two bodies to enforce the twins rule.

**Get it clean before Step 8.** The docs repo's only CI is the governance check, which looks at
*who* changed *which* files, not at whether a page is well formed — so this script is the only
content check anywhere in the pipeline.

The scripts create their scratch files under `${TMPDIR:-/tmp}`. In a sandboxed session where
`/tmp` is not writable, point `TMPDIR` at a directory that is.

**If you change any of the scripts, run the self-test.** Nothing in this repo's CI executes them —
`prettier` globs `**/*.{js,html}` and `eslint` matches only `.cursor/skills/**/scripts/**/*.js`,
so a `.sh` file is never run. Every defect found in review so far has been a check that could
not fail, and reading bash does not find those:

```shell
"$SKILL/scripts/selftest.sh"     # no network; exit 0 only if every case behaves as asserted
```

It asserts **why** each negative case fails, not just that it did. A case that fails for an
unrelated reason is a test that passes without testing anything — which is how a padded segment
read as octal (`3.1.035`) once looked like a working rejection.

**Commit before the final lint and before `check-docs-pr.sh`.** Both lines live on one branch
now, so the old trap — a stale twin left on the other version branch — is gone. But the PR
still carries only what is committed, and `check-docs-pr.sh` refuses a dirty tree for that reason.

### Step 6 — Coverage ledger (do not skip)

Account for **every** ticket from Step 2:

| Ticket(s) | Category | Bullet it became | Or exclusion reason | Summary authored by agent? |
|---|---|---|---|---|

Every ticket appears exactly once — mapped to a bullet, or excluded with a stated reason. If you
cannot account for a ticket, you are not finished. Show the ledger with the draft; it is what
makes the notes reviewable.

**The ledger quotes the page, so it goes stale the moment you fix a review finding.** Re-check
every quoted bullet against the committed page before resubmitting to the review gate and before
raising the PR — a ledger that quotes wording which shipped nowhere is worse than no quotation,
because it is the audit trail someone reads months later.

Where a ticket carries several findings and only some produce a bullet, **record the ones you
deliberately left out**, with the reason. A reader cannot otherwise tell a considered omission
from an oversight.

### Step 7 — Update the index pages

Each LTS folder has its own index, `<lts>/web-ui/web-ui/web-ui-release-notes/index.md`, and each
needs three **body** edits (`references/format-template.md`, *Index page update*): replace the
copy of the outgoing release under "Recently Released Changes" with a verbatim copy of the new
page, move the outgoing release to the top row of the **Previous Release Notes** HTML table, and
replace the pre-staged commented row with one for the incoming release.

**Never edit an index page's front matter** (governance rule 4), and never touch `toc.yml` or
`originids.json` (rule 5) — the PR body asks the Documentation team for those (Step 10).

If the outgoing release's page is missing — the migration gap from Step 1 — port it first
(`references/format-template.md`, *Porting a page from the old repo*), or its new row links to an
unresolved page.

Check each index against its own line's page:

```shell
"$SKILL/scripts/lint-page.sh" --index lts-2025/web-ui/web-ui/web-ui-release-notes/index.md \
                              lts-2025/web-ui/web-ui/web-ui-release-notes-<2025-slug>/index.md
"$SKILL/scripts/lint-page.sh" --index lts-2023/web-ui/web-ui/web-ui-release-notes/index.md \
                              lts-2023/web-ui/web-ui/web-ui-release-notes-<2023-slug>/index.md
```

It confirms the index belongs to that line and its front matter is intact, that the copy under
"Recently Released Changes" is the new release and matches the page verbatim, that the outgoing
release is the first table row and its page exists, that the incoming release is not also in the
table, that its pre-staged commented row is in place, and that every row is well-formed HTML
linking by origin id. Pass `--prev <slug>` only when the previous release number genuinely never
shipped.

### Step 8 — Get it scored before you raise anything

**Hard gate.** The draft is scored out of 5 by the **`web-ui-release-notes-review`** skill on
accuracy, structure, language, customer framing and cross-line parity.

**Run it in a fresh subagent, not in your own context.** Its entire value is that it re-derives
the checks independently, and a reviewer who can already see your drafting reasoning is just you
holding a rubric. If no subagent capability is available in the session, say so plainly and ask
the user to run the review skill in a separate session — do not quietly self-review and report
the score as though it were independent. **Produce the Step 6 ledger before you submit.** A draft without it fails on hard failure 2
regardless of how good the prose is, because the reviewer cannot tell a deliberate exclusion from
a dropped ticket. Submit the ledger's path alongside the pages.

Hand the subagent only:

- the two page files, the two index-page diffs, and any ported page,
- the version pair and the two bucket queries,
- **the Step 6 coverage ledger** — the reviewer has to compare it against the buckets, and
  without it a deliberate exclusion is indistinguishable from a dropped ticket (that is hard
  failure 2),
- the path to the review skill, and nothing else. Withhold your *reasoning* — the drafting
  rationale, the rejected wordings, the history of what you changed and why. The ledger is
  evidence to be checked; your reasoning is what the reviewer must not be able to lean on.

Then:

- **Below 4.5 → file no ticket and open no PR.** Fix the findings and re-score. Steps 9 and 10
  both wait on this gate; a ticket raised for a draft that then changes shape is noise.
- **Cap it at three rounds.** If it is still short after the third, stop looping: report the
  standing score, the findings you did not resolve and why, and hand the decision to the user.
  An unbounded loop over 0.10 formatting deductions converges on nothing.
- Re-run `lint-page.sh` after every fix and before resubmitting: fixes routinely introduce new
  formatting defects, and a review round should never be spent on a nit the script can catch.
- Report the final score and the fixes made along the way.

### Step 9 — File the NXDOC ticket

The ticket comes **before** the PR, so the branch and the PR title carry its id from the start
and nothing has to be renamed afterwards. Both lines share one PR now, so **one ticket covers
both**: the Confluence *Documentation Process Ownership Matrix and Life Cycle* has the development
team create one NXDOC ticket for the documentation work, and the repo's first developer PR
(`NXDOC-3071`) covered both LTS folders with one.

**First, check whether the Product Owner already raised one.** They often do, in their own
wording (`Release notes for WebUI 2025.20.0` → `NXDOC-3027`). A duplicate is worse than a late
one:

```
project = NXDOC AND summary ~ "WebUI" AND created >= -60d ORDER BY created DESC
```

If a ticket for this release already exists, **use it** — do not create another — and say so in
the handover. If the PO raised a pair (one per line, as before the move), use both: the LTS 2025
one goes in the branch and the title, and both are linked in the PR body.

Otherwise create one with the Atlassian MCP `createJiraIssue`:

| Field | Value |
|---|---|
| `cloudId` | `252cce86-035e-4b0e-abd2-3c002935632f` |
| Project | `NXDOC` ("Nuxeo Documentation") |
| Issue type | **Task** |
| Summary | `Release notes for Web UI <2025 version> and <3.1 version>` |
| Description | the summary again as an H1, then one line naming the two pages in `nuxeo/nuxeo-documentation` |
| Priority | Medium |
| Assignee / Reporter | you (`atlassianUserInfo`), unless the user names someone |
| Labels, Components, Fix Version | leave **empty** |

**Read it back** and confirm the fields landed. A create that silently drops a field looks
identical to success. Then move it to **In Progress** — step 1 of the documented life cycle, and
the development team's to do — and read the status back as well.

### Step 10 — Raise the PR and close the loop on the ticket

Read `references/doc-repo.md` first. Summary of what matters:

- **One PR, both lines**, from a branch off `main` on `nuxeo/nuxeo-documentation`. Never on
  `doc.nuxeo.com-content`, which still accepts PRs.
- **Branch `task-NXDOC-<id>-web-ui-release-notes-<2025-dashed>`, title
  `NXDOC-<id>: Release notes for Web UI <2025 version> and <3.1 version>`.** The id comes from
  Step 9, so both are right from the moment the PR opens. **Never invent an id.**
- **Run `check-docs-pr.sh` on the committed branch before pushing.** It simulates the governance
  check for a developer's PR — front matter of existing files unchanged (rule 4), `toc.yml` and
  `originids.json` untouched (rule 5), nothing outside the release-notes paths, nothing deleted or
  renamed — and prints the `toc.yml` and `originids.json` entries for the PR body. A FAIL there is
  a PR the governance check will reject.

  ```shell
  "$SKILL/scripts/check-docs-pr.sh"        # from inside the docs clone; base defaults to origin/main
  ```

- **The outgoing page is not edited at all.** The old flow flipped it to `hidden: false` in this
  PR. There is no `hidden` key any more, and rule 4 would reject the edit anyway.
- **Ask the Documentation team for the navigation and the ids.** You cannot add them (rule 5), and
  without them a new page is missing from the left-hand navigation.

The PR body:

```markdown
[NXDOC-<id>](https://hyland.atlassian.net/browse/NXDOC-<id>)

Web UI release notes for **<2025 version>** (LTS 2025) and **<3.1 version>** (LTS 2023), planned
for release on **<date>**. Please publish them only once the release has shipped: I will confirm
on NXDOC-<id> the day it does.

### Changes
- New: `lts-2025/web-ui/web-ui/web-ui-release-notes-<2025-slug>/index.md`
- New: `lts-2023/web-ui/web-ui/web-ui-release-notes-<2023-slug>/index.md`
- Both index pages, body only: "Recently Released Changes" now shows this release, and
  <outgoing versions> moved into "Previous Release Notes".
- <Only when the migration gap applied: ported unchanged from doc.nuxeo.com-content — …>

### For the Documentation team
Developers cannot edit `toc.yml` or `originids.json` (GOVERNANCE.md rule 5). Please add:
<the toc.yml and originids.json entries check-docs-pr.sh printed>

### Notes
- `lts-2027/` is not updated: it is the seed copy of LTS 2025, and Web UI has no LTS 2027 line
  yet. Tell me if you want the notes there too.
```

Then:

1. **Push and open the PR** (`gh pr create --repo nuxeo/nuxeo-documentation --base main`).
   CODEOWNERS requests `editorial-reviewers` and `admins-documentation` automatically. The PR
   creates pages, so the governance check also needs an approval from a member of `developers`
   (rule 2): add the Web UI teammate the user names for the technical review. If nobody was named,
   ask — do not pick someone.
2. **Never merge it.** The Documentation team merges and publishes (Confluence ownership matrix).
3. **Comment the PR URL** on the NXDOC ticket — a bare
   `https://github.com/nuxeo/nuxeo-documentation/pull/<pr>`, which Jira renders as a smart link.
   That comment is how the ticket links its PR, so it is not optional.
4. **Read the ticket back** and confirm the comment landed.

**A rehearsal or dry run stops before item 1**, and creates no NXDOC ticket in Step 9 either. No
push and no PR: CODEOWNERS requests two whole teams on every PR here, so a rehearsal PR pages
the Documentation team for nothing. Keep the branch local, run every check, write the PR body to
a file, and hand over its path.

Report the ticket key and the PR in the handover.

### Step 11 — Feed what you learned back into this skill

The docs repo is a **different repo** from the one this skill lives in. Its only CI is the
governance check, which knows nothing about release-notes format, and its conventions can drift
without warning — the whole repo was replaced in November 2026. Treat every surprise as a defect
in this skill.

This step covers what you learn *while drafting*. For what the human reviewers tell you *after*
the PR is open — the richer source — see **Step 12**.

If you hit anything not already documented here — a front-matter key you had to add, a
governance-check failure, a changed template convention, a new category name, a reviewer
preference — then **in the same session**:

1. Add **the rule** to the right reference file (repo mechanics → `references/doc-repo.md`, under
   *Conventions learned the hard way*). Write it as a rule — "do this, not that" — **not** as a
   story about what went wrong. The narrative belongs in the Confluence log (Step 12); keeping it
   in both places is how a register stops being trusted.
2. Mirror the change into every tree the repo keeps in sync.

   **Edit `.cursor/skills/…` — it is the canonical tree** (see `.agents/skills/README.md`).
   `.agents/skills/…` is a plain copy of it, and **`.claude/skills/…` is a symlink into
   `.agents/`** — so an agent that edited the skill through `.claude/` has written into
   `.agents/`, and mirroring `.cursor` → `.agents` would delete those edits. Check where your
   edit actually landed before running this:

   ```shell
   set -euo pipefail
   cd "$(git rev-parse --show-toplevel)"
   src=.cursor/skills/web-ui-release-notes          # canonical
   dst=.agents/skills/web-ui-release-notes          # plain copy; .claude/ symlinks here

   # If you edited via .claude/ (i.e. in $dst), swap src and dst before this line.
   rsync -a --delete "$src/" "$dst/"
   diff -r "$src" "$dst" && echo in-sync
   ```

   `rsync --delete` rather than `rm -rf` + `cp -R`: it is idempotent, it never leaves the
   destination missing, and a failed `cd` cannot turn it into a destructive command.

3. **Check the skill is still visible to Claude Code.** The `.claude/skills/` symlink farm is
   regenerated from the **git-tracked** skills, so while this skill is untracked its symlinks
   are dropped on every regeneration and the skill silently stops loading. Observed 2026-09-18:
   both release-notes symlinks vanished mid-session. Re-link, and commit the skill to make it
   stick:

   ```shell
   for s in web-ui-release-notes web-ui-release-notes-review; do
     [ -e ".claude/skills/$s" ] || ln -s "../../.agents/skills/$s" ".claude/skills/$s"
   done
   ```

4. Tell the user what you changed and why, so the next run does not pay the same cost.

### Step 12 — Act on the human review comments, and close the loop

The PR gets reviewed by people — an editorial review by the Documentation team and a technical
review by a developer — usually days after the drafting session ended. **Those comments
are the most valuable signal this skill will ever get**: someone who owns this documentation is
telling you, for free, exactly where the skill is wrong. Work them as follows.

**1. Fix the comment on both pages, and in both index copies.** A comment on one line's page
almost always applies to its twin — the bodies are identical, so a wording fix on one is a
wording fix on both, and on the copy each index holds under "Recently Released Changes". Re-run
`lint-page.sh` (both pages and both indexes) and `check-docs-pr.sh`, and push **once** per review
round: the repo's ruleset dismisses every approval on each push and requires the last push to be
approved by someone else (`references/doc-repo.md`, *Governance*), so a push per comment costs
the reviewers a round each. If the Documentation team edited the branch themselves, pull first
and lint their change too.

**2. Re-score if the content changed.** A formatting or typo fix needs no re-score. A changed
claim, a merged or split bullet, or a new or removed item does: hand it back to
`web-ui-release-notes-review` (Step 8) before pushing, because a late edit is exactly where an
unsupported sentence slips in.

**3. Reply to the comment saying what changed, then resolve it.** Name the fix, not just
"done" — the reviewer needs to see that you understood the point.

**4. Classify the comment. This is the step that makes the skill improve.**

| The comment was… | Then |
|---|---|
| **A fact about this release** — wrong ticket detail, a sentence they want phrased differently | Fix the page. Nothing to learn; the skill was not wrong. |
| **A rule this skill has wrong, or does not have at all** — a convention, a category name, a template detail, a house style preference, something the linter should have caught | **Fix the skill**, per Step 11: the rule into the right reference file, and mirror the trees. If a script could have caught it, add the check. The *issue* is recorded in the Confluence log, not in the skill. |

Be precise about which it is. **Fixing the page without fixing the skill guarantees the same
comment next release** — and the reviewer will rightly be less patient the second time.

**5. If the comment contradicts a convention this skill documents**, do not silently switch.
Check the published pages first, then either correct the skill *with that evidence recorded*, or
explain to the reviewer why the current form is what the published pages use. Both outcomes are
fine; guessing is not.

**6. Write it to the Feedback & Lessons Log — always.** Confluence page `4309167086`, in the
user's personal space. This is the one destination that is **not** conditional: even an issue you
are not fixing today goes here, which is the whole reason it exists.

**The page is grouped by release, one `##` section per release, newest first.** Find that
section and add a row to its table; add the section if this is the release's first entry. The
release is therefore carried by the heading and is *not* repeated in a column:

| Column | What goes in it |
|---|---|
| Date | `YYYY-MM-DD` |
| Source | `Review gate`, `PR review — <reviewer>`, `Release execution`, `Jira scope`, `Historic` |
| What went wrong | The observable problem, specifically. Not "formatting issue". |
| Root cause | Why it happened — the rule that was missing or wrong |
| Fix / Action | What was done, or why it was not done yet |
| Status | `Skill updated` · `Captured` · `Upstream` · `Won't fix` |

Use `Captured` honestly. A row that claims `Skill updated` when nothing changed is worse than no
row, because the next run will trust it.

**7. Point the NXDOC ticket at the log — do not duplicate it there.** One short comment, so the
release ticket is discoverable from the record and no more:

```
Release-notes review feedback for <version pair> is recorded in
"Web UI Release Notes — Feedback & Lessons Log" (Confluence page 4309167086):
<n> issues, <n> of which changed the skill.
Re-scored after the content changes: <score>/5.
```

Issue detail lives in **one** place. A Jira comment that restates the table will drift from it,
and then nobody can tell which one is current.

Then tell the user the same thing in the handover, so nothing depends on someone reading a page.

**One register, one fix, one pointer.** In priority order:

| Destination | Job | Written when |
|---|---|---|
| **The Feedback & Lessons Log** (Confluence `4309167086`) | **The register.** The single canonical record of what went wrong, why, and what was decided — including issues captured but not yet fixed. It survives a skill rewrite and spans releases. | **Always** |
| The skill's reference files | **The fix.** The corrected rule only, phrased as a rule — never the incident narrative. | Only for a rule-level issue |
| A comment on the release's NXDOC ticket | **A pointer**, so the release ticket is discoverable from the register. Never a copy of it. | Once per review round |

The reason the register is not kept in the skill or in Jira is that both get lost: a skill file
is rewritten and its history goes with it, and a Jira comment is buried on a ticket nobody opens
again. One durable page, linked from both.

### Step 13 — Release day, publication and closing the ticket

The Documentation team publishes "after receiving notification of the release" (Confluence
ownership matrix), and nothing in the repo holds a page back any more. So:

1. **On release day, notify.** Comment on the NXDOC ticket — and on the PR if it is still open —
   that the two versions shipped and the notes can be published. Nothing else triggers it.
2. **Verify once it is published.** Each new page's origin id must resolve:

   ```shell
   curl -s -o /dev/null -w '%{redirect_url}\n' \
     'https://docs.hyland.com/access?ft:originId=nuxeo_nxdoc_web-ui-release-notes-<2025-slug>_index'
   ```

   A redirect to `/r/deeplink/unresolved?…` means it is not published yet. Then open both pages,
   check the release appears in the left-hand navigation (that needs the `toc.yml` entries) and
   that both index pages show it. Publication lags, so do not promise a live link before it
   resolves.
3. **Move the NXDOC ticket to Done** — step 6 of the documented life cycle — and read it back.

The release checklist expects the notes PR merged in **Phase 5.3 (Wrap up)**.

---

## Guardrails

- **Never invent a change.** If no ticket supports a sentence, delete the sentence. Writing a
  missing *summary* from real ticket evidence (Step 3) is not inventing; writing a bullet with no
  ticket behind it is.
- **Never publish before the release ships.** There is no `hidden` flag any more: the PR body
  gives the release date and asks the Documentation team to publish only after it ships, and
  Step 13's comment is the go-ahead.
- **Stay inside what governance lets a developer change.** Never edit `toc.yml`,
  `originids.json`, the front matter of an existing file, or anything outside the release-notes
  paths, and never write under `lts-2027/`. Run `check-docs-pr.sh` before every push.
- **Never merge the docs PR.** The Documentation team merges and publishes.
- **No internal identifiers in the prose** — no Jira keys, PR numbers, branch names, element
  names, file paths, CSS variables, scanner names or CVE ids. A `nuxeo.conf` property is the one
  legitimate exception.
- **The two pages never differ in content.** Same codebase, same set of changes. An uneven pair
  of buckets is never a reason to write different notes per line: write the change once, put it
  on both pages, and note the unevenness in the handover.
- **Do not restate the ticket title.** The title is the bug as reported; the note is the outcome
  as delivered.
- **The docs repo (`nuxeo/nuxeo-documentation`) is public and shared across all Nuxeo
  documentation.** Nothing customer-confidential, nothing internal-only, and no edits outside the
  release-notes paths.
- **Ask before writing to Jira or opening PRs on someone else's ticket.** Filling an empty
  Release Notes Summary during a release you were asked to write is in scope, as is filing the
  release's own NXDOC ticket and moving it through its documented life cycle (Steps 9 and 13).
  Transitioning any other ticket, editing someone's existing summary, and filing any *other* new
  ticket are not.
- **Never invent an NXDOC id.** A guess collides with another team's ticket. Take the id from the
  ticket you actually created, and search for an existing one before creating anything (Step 9).
- **Always produce the draft.** This skill's output is two pages and a ledger. Anything odd
  about the buckets is reported alongside them, never instead of them.
