# The docs repository — `nuxeo/nuxeo-documentation`

Read this before touching it. It is **not** the Web UI repo, it is **public**, it is **shared by
every Nuxeo documentation area**, and a governance check rejects some edits outright, whoever
approves them. A careless PR here is visible to customers and lands in other teams' territory.

## The move, November 2026

The documentation moved from `nuxeo/doc.nuxeo.com-content` (published on doc.nuxeo.com) to
`nuxeo/nuxeo-documentation` (published on docs.hyland.com, a Fluid Topics portal). The new repo
was created on 2026-11-19 by converting the old one. Page **content** came across intact, but
not byte for byte: the conversion normalised whitespace and indentation, added blank lines to
some pages, and joined the prose of 2025.9.0–2025.14.0 onto its item-title lines. Compare a
migrated page with its old version ignoring blank lines (`diff -B`); never expect identity.
Everything around the bodies changed:

| | `doc.nuxeo.com-content` (old) | `nuxeo-documentation` (now) |
|---|---|---|
| Versions | one long-lived branch each: `2025`, `2023`, … | one `main` branch, one folder each: `lts-2025/`, `lts-2023/`, … |
| A page | `src/nxdoc/web-ui/web-ui-release-notes/web-ui-release-notes-<slug>.md` | `<lts>/web-ui/web-ui/web-ui-release-notes-<slug>/index.md` |
| The index | `src/nxdoc/web-ui/web-ui-release-notes.md` | `<lts>/web-ui/web-ui/web-ui-release-notes/index.md` |
| Front matter | `title`, `description`, `review`, `toc`, `labels`, `tree_item_index`, `hidden` | `"ft:title"` and `"ft:originId"`, nothing else |
| Navigation order | `tree_item_index` | the package's `toc.yml` — Documentation team only |
| Page identity | URL slug | `ft:originId`, registered in `<lts>/originids.json` — Documentation team only |
| Templating | Handlebars: `multiexcerpt`, `callout`, `{{page}}` | none. `!!! Tip` admonitions, HTML tables |
| "Recently Released" | transcluded from the release page | a literal copy of the release body, inside the index |
| Unreleased pages | `hidden: true`, flipped by the next release's PR | no flag. The Documentation team publishes once told the release shipped |
| PRs per release | two, one per version branch | **one**, both folders on `main` |
| CI | none | the required `governance` check |
| Who merges and publishes | the PR author's team | the Documentation team |

**The old repo is not archived**, and other teams still had PRs open on it in December 2026. Do
not open Web UI release-notes PRs there. It is still worth reading: it holds the history of
every page, and it is the source for porting a page the migration missed (below).

## What it is

| Fact | Value |
|---|---|
| Repo | `nuxeo/nuxeo-documentation` — **public** |
| Branch | `main`, the only long-lived branch. Nobody pushes to it; every change is a PR from a short-lived branch |
| Size | ~500 MB in full; ~110 MB as a sparse checkout of the two Web UI packages |
| Our slice | `lts-2025/web-ui/web-ui/web-ui-release-notes*/` and `lts-2023/web-ui/web-ui/web-ui-release-notes*/` |
| Package | `<lts>/web-ui/web-ui` — one folder, one `toc.yml`, one Fluid Topics publication |
| Live site | docs.hyland.com — link a page as `https://docs.hyland.com/access?ft:originId=<origin id>` |
| Governance | `GOVERNANCE.md`, `.github/CODEOWNERS`, `.github/workflows/governance.yml` |
| Process | Confluence space ND, folder **Nuxeo Documentation Process** (`4419977879`) |

### Version folders

- `lts-2025/` holds LTS 2025 (`2025.N.0`); `lts-2023/` holds LTS 2023 (`3.1.Z`).
- **`lts-2027/` is not a target.** The Documentation team created it on 2026-12-01 (DOCU-110929)
  as a full copy of `lts-2025/`, so it carries the 2025.x Web UI pages too. Web UI has no LTS 2027
  line yet. Write nothing there, and say so in the PR body so the Documentation team can tell you
  if they want the notes copied.
- The older folders (`lts-2021/` and before) are frozen.

### Origin ids

Every page has one, and every cross-reference uses it. They were derived from the old site's URL
paths, which put the current LTS at `nxdoc/<slug>` and LTS 2023 at `nxdoc/2023/<slug>`:

| | LTS 2025 | LTS 2023 |
|---|---|---|
| Release page | `nuxeo_nxdoc_web-ui-release-notes-<slug>_index` | `nuxeo_nxdoc_2023_web-ui-release-notes-<slug>_index` |
| Index page | `nuxeo_nxdoc_web-ui-release-notes_index` | `nuxeo_nxdoc_2023_web-ui-release-notes_index` |
| Upgrade notes (the Tip links it) | `nuxeo_nxdoc_web-ui-upgrade-notes_index` | `nuxeo_nxdoc_2023_web-ui-upgrade-notes_index` |

A link to an id that is not published redirects to `/r/deeplink/unresolved?…`. That is how to
tell whether a page is live (`SKILL.md` Step 13).

The ids belong to the Documentation team ("Creating a New Version" describes a planned script
that appends `_<version-id>` to every id in a newly copied version folder). If a neighbouring page
ever uses a different form from this table, the neighbour wins: copy it, and fix this table.

## Governance: what the check rejects

`governance.yml` runs on every PR and is a required check. A Web UI engineer is in the
`developers` team, and the check applies these rules to a developer's PR:

| Rule | What it means for a release-notes PR |
|---|---|
| 1 | One approval from `editorial-reviewers` or `admins-documentation`. CODEOWNERS (`*`) requests both teams on every PR. |
| 2 | Creating a page creates a folder and a `.md` file, which is a **structural** change, so the PR also needs an approval from a member of `developers`. Ask a Web UI teammate for the technical review. |
| 4 | **A developer cannot change the front matter of an existing `.md` file.** The check compares the block between the `---` fences against the base branch tip. Both index pages are existing files, so their front matter is frozen to you. |
| 5 | **A developer cannot modify `toc.yml` or `originids.json`.** The check fails the PR outright, whatever the approvals, and it goes by the PR author, so it still fails if an editor pushes that commit to your branch. The Documentation team adds the entries in their own PR; you hand them the exact lines. |

The `main-governance` ruleset adds three things the workflow does not show: a **code-owner
review is required**, **any push dismisses the approvals already given**
(`dismiss_stale_reviews_on_push`), and **the last push must be approved by someone other than
its author** (`require_last_push_approval`). So every push after a review costs a fresh round of
approvals: batch the fixes for one review round into one push (`SKILL.md` Step 12).

The PR author must be in one of the three teams, or the check fails at once. Confirm with
`gh api orgs/nuxeo/teams/developers/memberships/<login>` (expect `"state": "active"`).

`scripts/check-docs-pr.sh` runs rules 4 and 5 and this skill's scope rules locally, and prints
the `toc.yml` and `originids.json` entries to hand over. Run it before every push.

## How our PR looks

When this skill was moved to this repo (2026-12-11) no release-notes PR had been raised here
yet. The shape below follows the repo's only developer PR at the time (#1, `NXDOC-3071`, which
covered both LTS folders in one PR) and the Confluence process pages. Correct it from the first
real review (`SKILL.md` Step 12).

| | Value |
|---|---|
| Base | `main` |
| Branch | `task-NXDOC-<id>-web-ui-release-notes-<2025-dashed>`, e.g. `task-NXDOC-3080-web-ui-release-notes-2025-24-0` |
| Title | `NXDOC-<id>: Release notes for Web UI <2025 version> and <3.1 version>` |
| Body | the NXDOC link, the planned release date with a request to publish only after it ships, the file list, the Documentation team's `toc.yml`/`originids.json` lines, the `lts-2027` note, any ported page |
| Files | two new pages, two index bodies, and any outgoing page that had to be ported |
| Reviewers | `editorial-reviewers` and `admins-documentation` (automatic), plus one member of `developers` |
| Merge | **by the Documentation team.** Never merge it yourself, even if you can |

- **One NXDOC ticket, one PR.** Both lines live on one branch now, so there is nothing to split.
  If the Product Owner already raised a pair, use both: put the LTS 2025 ticket in the title and
  both in the body.
- **The id can go in the branch name now.** The old rule kept it out because a branch renamed
  under an open PR closes the PR. Step 9 files the ticket before the branch exists, so the name is
  right from the start and never changes.
- The last old-repo pair, for the record: `NXDOC-3045`/`NXDOC-3046`, PRs #2871/#2872 (2025.23.0 /
  3.1.38), branches `webui-release-notes-<dashed-version>` into `2025`/`2023`.

## Working locally

```shell
# Sparse: the two Web UI packages and the governance doc, ~110 MB instead of ~500 MB.
gh repo clone nuxeo/nuxeo-documentation docs -- --depth 1 --filter=blob:none --sparse
cd docs
git sparse-checkout set --no-cone /lts-2025/web-ui/web-ui/ /lts-2023/web-ui/web-ui/ \
  /lts-2025/originids.json /lts-2023/originids.json /GOVERNANCE.md
git checkout -b task-NXDOC-<id>-web-ui-release-notes-<2025-dashed>
```

A plain `git clone https://github.com/nuxeo/nuxeo-documentation.git` (the Confluence page's form)
works too, just bigger. Files outside the sparse set stay exactly as they are on `main`, so a
sparse checkout cannot leak a change into another team's area.

There is **no build to run** and no preview: Fluid Topics renders the package after the
Documentation team imports it. GitHub's file preview shows `!!! Tip` as plain text, which is not
a defect. That makes `lint-page.sh`, `check-docs-pr.sh` and the review gate the only checks before
a human reads it.

## Scope discipline

- **Touch only**
  - `lts-2025/web-ui/web-ui/web-ui-release-notes-<slug>/index.md` (new),
  - `lts-2023/web-ui/web-ui/web-ui-release-notes-<slug>/index.md` (new),
  - the **bodies** of the two index pages, and
  - an outgoing page that has to be ported (below).
- **Never** `toc.yml`, `originids.json`, `.github/`, the front matter of any existing file, or
  anything under `lts-2027/`.
- **No `hidden` flip, no edit to the outgoing page.** There is no flag, and rule 4 would reject
  it anyway. The outgoing page is not touched at all.
- **Do not run a formatter across the repo**, and do not fix unrelated content you notice. File it,
  mention it, move on.
- **Nothing confidential.** The repo is public: no customer names, no internal ticket detail, no
  support-case content, no unreleased roadmap.

## Migration gap: pages that never came across

The conversion skipped every page that was `hidden: true` on the old site at the time, which was
exactly the release in flight: **2025.23.0 and 3.1.38** (old PRs #2871/#2872, merged 2026-11-05).
Their bodies survived as the copy under "Recently Released Changes" in each index, but their own
pages do not exist and their origin ids are unresolved on docs.hyland.com.

**Rule:** before updating an index, check that the outgoing version's page exists in the new repo
(`resolve-release.sh` names it). If it does not, **port it in this same PR** — the conversion is in
`format-template.md` — say so in the PR body, and include its `toc.yml`/`originids.json` lines in
the request. `lint-page.sh --index` fails until the page exists. This should be needed once only,
for 2025.24.0 / 3.1.39. If it recurs, something else is wrong: ask the Documentation team.

## Conventions learned the hard way

These are **rules**, not history. Each one cost somebody time once; it is written here so it
costs nobody time again.

**The issue history does not live here.** When something goes wrong, the *narrative* — what
happened, why, and what was decided — goes to the Confluence **Web UI Release Notes — Feedback &
Lessons Log** (page `4309167086`). Only the resulting rule comes back into this file. Keeping
incident notes in two places is how a register stops being trusted; see `SKILL.md` Step 12.

| Convention | What to do |
|---|---|
| The pages are Fluid Topics Markdown, not Handlebars | Never write `{{…}}` — it renders literally |
| Tables are HTML (Confluence: *Updating Existing Documentation*) | Index rows are `<tr><td>…</td></tr>`; escape `&` as `&amp;`; no Markdown inside a cell |
| The front matter of an existing file is frozen for developers (rule 4) | Change the index **body** only; restore any front-matter drift from `origin/main` |
| `toc.yml` and `originids.json` belong to the Documentation team (rule 5) | Put the lines `check-docs-pr.sh` prints into the PR body; never commit them |
| The migrated pages carry `<!-- source: … -->` and a double blank line under the Tip, and some got extra blank lines or re-joined prose | Conversion artefacts: a page you create carries none of them, and a ported page takes the old repo's body |
| `## What’s New …` uses a **curly** apostrophe; the Tip's `what's` a straight one | Copy both lines, do not retype them |
| The migration dropped the pages that were hidden | Check the outgoing page exists; port it if not |
| CODEOWNERS `*` requests both documentation teams on every PR | A rehearsal never opens a PR here — write the PR body to a file instead |
| The old repo still accepts PRs | Never raise Web UI release notes there |
| The governance check compares front matter against the base **tip** | If `main` changed an index's front matter after you branched, rebase before pushing |
| A bucket query returns ~90–160 KB and overflows the tool result | Request only the needed fields and read the spilled file with `jq` (`SKILL.md` Step 2) |
| The Atlassian MCP returns custom fields **by name** under `fields.customFields` | Read the summary as `.fields.customFields["Release Notes Summary"].value` — the `customfield_13954` key is absent, and a recipe reading it reports every summary as empty |
| Any push dismisses the PR's approvals (`main-governance` ruleset) | One push per review round, with every fix in it |
| The ledger quotes page bullets, so a review fix round silently makes the quotations stale | After every fix round, re-check each quoted bullet against the **committed** page before resubmitting. Truncate long quotations with `…` and compare on the prefix |
| Formatting is reviewed strictly on the real PRs | Run `lint-page.sh`, `check-docs-pr.sh` and the review gate before pushing, not after |
