# Page format — exact skeleton

Everything here is taken from the pages in `nuxeo/nuxeo-documentation` as the November 2026
migration left them: the old content, with the old site's wrappers converted and some whitespace
normalised (`doc-repo.md`, *The move*). The site is Fluid Topics. There is **no templating**, so nothing is transcluded any more: each index
page carries its own copy of the latest release.

## Where the files live

| | LTS 2025 | LTS 2023 |
|---|---|---|
| Repo, branch | `nuxeo/nuxeo-documentation`, `main` | the same repo and branch |
| Version form | `2025.N.0` | `3.1.Z` (`Z = N + 15`) |
| Package | `lts-2025/web-ui/web-ui/` | `lts-2023/web-ui/web-ui/` |
| Page | `lts-2025/web-ui/web-ui/web-ui-release-notes-2025-22-0/index.md` | `lts-2023/web-ui/web-ui/web-ui-release-notes-3-1-37/index.md` |
| Index | `lts-2025/web-ui/web-ui/web-ui-release-notes/index.md` | `lts-2023/web-ui/web-ui/web-ui-release-notes/index.md` |
| Origin id | `nuxeo_nxdoc_web-ui-release-notes-2025-22-0_index` | `nuxeo_nxdoc_2023_web-ui-release-notes-3-1-37_index` |
| Live link | `https://docs.hyland.com/access?ft:originId=<origin id>` | the same form |

**Folder slug** = the version with every `.` replaced by `-`: `2025.24.0` → `2025-24-0`,
`3.1.39` → `3-1-39`. No `v` prefix, no zero padding. The file inside is always `index.md`.

## Front matter

```yaml
---
"ft:title": "Version 2025.24.0"
"ft:originId": "nuxeo_nxdoc_web-ui-release-notes-2025-24-0_index"
---
```

- Two keys, both quoted, in this order, and nothing else.
- `ft:title` is `Version <version>`.
- `ft:originId` is `nuxeo_nxdoc_web-ui-release-notes-<slug>_index` on LTS 2025 and
  `nuxeo_nxdoc_2023_web-ui-release-notes-<slug>_index` on LTS 2023 (`doc-repo.md`, *Origin ids*).
- **None of the old keys exist any more.** No `title`, `description`, `review`, `toc`, `labels`,
  `tree_item_index` or `hidden`. The navigation order is `toc.yml`'s job, and publication timing is
  the Documentation team's (`SKILL.md` Step 13).
- You write front matter **only on a page you create.** On every existing file — both index
  pages, every published release — it is frozen to developers (governance rule 4).

## Body skeleton

```markdown
---
"ft:title": "Version 2025.24.0"
"ft:originId": "nuxeo_nxdoc_web-ui-release-notes-2025-24-0_index"
---

!!! Tip
    **Release Notes:** This page mentions what's new. Refer to the [upgrade notes](https://docs.hyland.com/access?ft:originId=nuxeo_nxdoc_web-ui-upgrade-notes_index) to transition to this version.

## What’s New in Web UI for LTS 2025 (Version 2025.24.0)

<body — see the two layouts below>

<br>
```

- The `!!! Tip` is the old shared "refer to the upgrade notes" callout, now a literal copy on every
  page. Its second line is indented **four spaces**. On LTS 2023 the link is
  `…ft:originId=nuxeo_nxdoc_2023_web-ui-upgrade-notes_index`. `what's` keeps its **straight**
  apostrophe.
- The `##` heading uses a **curly apostrophe** in `What’s`, and names the LTS line:
  `for LTS 2025 (Version 2025.24.0)` / `for LTS 2023 (Version 3.1.39)`. It is the page's only H2.
- Everything from the heading down is the customer-facing body. It is also exactly what the index
  copies, so it must stand on its own.
- Close with a blank line, `<br>` (not `<br/>`), and a single final newline. Nothing after it.
- The migrated pages also carry `<!-- source: nxdoc\…\index.html -->` under the front matter and
  a double blank line under the Tip. Both are conversion artefacts: a page you create has neither.

## Layout A — compact (small and medium releases)

Bold category label, then one bullet per change whose title is wrapped in `***…***` and whose
prose sits in a nested bullet indented **four spaces**. This is the majority of published pages
(2025.15.0 to 2025.18.0, and the 2025.21.0 / 2025.23.0 hotfixes).

```markdown
**User Experience Improvements**
- ***Improved comment author display:***
    - Comments now display the author's full name instead of their username, providing a more
      user-friendly experience and aligning with the behaviour found in the legacy JSF UI.
- ***Improved avatar rendering:***
    - User avatars now display only the first and last name initials, preventing initials from
      overflowing the avatar circle for users with multi-part names.

**Accessibility Improvements**
- Improved keyboard accessibility in modal dialogs by keeping focus within the active window.
- Date picker dropdowns can now be dismissed using the Esc key.
```

Note the mixed usage: a category may use titled items *or* plain bullets. Plain bullets suit
short, self-explanatory accessibility and quality items (as in 2025.17.0); titled items suit
anything a customer might need to recognise by name.

### Legacy variant — recognise it, do not write it

On the old site, 2025.9.0 through 2025.14.0 put the prose on the line *after* the bullet with
**no indentation** instead of in a nested bullet, and the migration then joined it onto the title
line (`- ***Prototype Pollution Fix:*** Addressed risks …`). The old form:

```markdown
- ***Prototype Pollution Fix:***
Addressed risks in deep-merge logic by blocking unsafe keys …
```

Six consecutive releases shipped this way, so you will meet one form or the other whenever you
read a page from that era, and `lint-page.sh` rejects both in a page you write. It renders acceptably but is fragile — one stray blank line breaks the list item. **Use the
four-space nested form above for anything new.** If you are editing an existing legacy page, keep
its own style rather than half-converting it.

## Layout B — sectioned (large releases)

Used from 2025.19.0 / 3.1.34 onward, when the release is too big for a flat list. An intro
sentence, `###` categories, `####` sub-groups, flat bullets.

```markdown
## What’s New in Web UI for LTS 2025 (Version 2025.19.0)

This release introduces an optional Hyland-branded experience for Web UI along with a wide
range of navigation, browsing, search, workflow, accessibility, and reliability improvements.

### User Experience Improvements

#### Improved Navigation Experience

- Web UI now preserves the user's scroll position when navigating back from a document to a
  folder or search results.
- Navigation across multiple repositories is more seamless, helping users move between
  repositories without losing context.

### Accessibility Improvements

This release includes several enhancements designed to improve usability for keyboard and
assistive technology users.

#### Improved Navigation and Screen Reader Support

- More consistent and descriptive page titles.
```

Pick Layout B when the release has roughly 20+ bullets or spans more than about five
categories; otherwise Layout A. Never mix the two on one page.

### Documenting a flag-gated feature — rare

This is **not** a routine pattern. It applies to a deliberate, flag-gated feature rollout where
the customer has a real decision to make. The only published precedent is the Hyland branding
work in 2025.19.0, and those bullets were written specifically for that release. Most releases
contain no flag-gated change at all.

So: **do not manufacture a flag-on/flag-off split for an ordinary change.** Use this shape only
when the release genuinely ships a feature behind a property and the customer must choose. When
it does apply, state both states explicitly and give the property verbatim — this is the one
place a `nuxeo.conf` property belongs in customer-facing notes:

````markdown
**When the flag is off**

The default experience remains classic Nuxeo. …

**When the flag is on**

Customers receive the full Hyland-branded experience …

To enable the Hyland-branded experience, add the following property to `nuxeo.conf`:

```
org.nuxeo.web.ui.branding.rebrand=true
```
````

## Index page update

Each index holds, in order: the front matter (frozen — never touch it), the same `!!! Tip` (the
LTS 2023 index also has a `!!! Caution` about NodeJS 18; leave it alone), `## Recently Released
Changes` with a copy of the latest release, `## Previous Release Notes` with a pre-staged
commented row, and an HTML table of every earlier release, newest first.

A release makes three edits to each index, and nothing else:

1. **Recently Released Changes — replace the copy.** Delete everything from the outgoing
   release's `## What’s New …` heading down to its `<br>`, and paste the new page's lines from its
   `## What’s New …` heading down to its `<br>`, verbatim. The linter diffs the copy against the
   page, so do not retouch it.

   ```markdown
   ## Recently Released Changes

   ## What’s New in Web UI for LTS 2025 (Version 2025.24.0)

   <the new page's body, verbatim>

   <br>

   ## Previous Release Notes
   ```

2. **Previous Release Notes — the outgoing release becomes the first row** of `<tbody>`, using
   the summary from its pre-staged comment:

   ```html
   <tbody>
   <tr>
   <td><a href="https://docs.hyland.com/access?ft:originId=nuxeo_nxdoc_web-ui-release-notes-2025-23-0_index">Web UI 2025.23.0</a></td>
   <td>Platform Reliability and Security</td>
   </tr>
   ```

   Two `<td>` per row, each on its own line, exactly like the rows below it. Cell text is HTML:
   `&` is written `&amp;`, and there is no Markdown inside a cell. Link with the origin id, never
   with a path. The summary cell is a short phrase: the categories the release produced, or its
   headline theme.

3. **The pre-staged commented row — replace it** with one for the incoming release, so the next
   release's author has the summary written by someone who knew this release:

   ```html
   <!--
   <tr>
   <td><a href="https://docs.hyland.com/access?ft:originId=nuxeo_nxdoc_web-ui-release-notes-2025-24-0_index">Web UI 2025.24.0</a></td>
   <td>User Experience Improvements, Accessibility Improvements, and Platform Reliability and Security</td>
   </tr>
   -->
   ```

   The comment the migration left (for 2025.23.0 / 3.1.38) is in the old Markdown-row form with a
   `/nxdoc/…` link. The first release after the move converts it into the HTML row of step 2.

On LTS 2023 every origin id carries the `nuxeo_nxdoc_2023_` prefix instead.

## Porting a page from the old repo

Only for an outgoing page that the migration skipped (`doc-repo.md`, *Migration gap*). Read it
from the old repo — `gh api 'repos/nuxeo/doc.nuxeo.com-content/contents/src/nxdoc/web-ui/web-ui-release-notes/web-ui-release-notes-<slug>.md?ref=<2025|2023>' -q .content | base64 -d` —
and convert it:

| Old | New |
|---|---|
| the seven-key front matter | `"ft:title": "Version <version>"` and `"ft:originId": "<id>"` |
| `{{{multiexcerpt 'matching-notes' page='web-ui-release-notes'}}}` | the `!!! Tip` block for that LTS line |
| `{{! multiexcerpt name='web-ui-updates'}}` and `{{! /multiexcerpt}}` | removed |
| `<br/>` | `<br>` |
| everything from `## What’s New …` to `<br/>` | unchanged, byte for byte from the **old repo** |

It was already reviewed and published once, so do not edit the prose. Take the body from the old
repo, not from the index: the migration inserted blank lines into the index's copy, which the
linter would reject as double blank lines. Before you replace that copy, compare it with the old
body **ignoring blank lines** (`diff -B`). If they still differ, ask rather than choose. Then lint
the ported pair like a new one.

## Navigation and origin ids — the Documentation team's part

A new page is invisible in the navigation until `toc.yml` lists it, and is not tracked until
`originids.json` does. Developers cannot edit either file (governance rule 5), so the PR body hands
the Documentation team the exact entries, and `check-docs-pr.sh` prints them:

- `<lts>/web-ui/web-ui/toc.yml` — the new pages as the **first** children of
  `web-ui-release-notes/index.md`, newest first. As the file holds it, at its own indentation:

```yaml
      - filepath: "web-ui-release-notes/index.md"
        children:
          - filepath: "web-ui-release-notes-2025-24-0/index.md"
          - filepath: "web-ui-release-notes-2025-23-0/index.md"
```

- `<lts>/originids.json` — one document per new page: its path relative to the version folder
  (`web-ui/web-ui/web-ui-release-notes-2025-24-0/index.md`) and its origin id.

## Checks before opening the PR

Run from the root of the docs clone. The linter covers every mechanical item in this list, and
`check-docs-pr.sh` covers what the governance check will reject:

```shell
SKILL=<repo>/.claude/skills/web-ui-release-notes
"$SKILL/scripts/lint-page.sh" \
  lts-2025/web-ui/web-ui/web-ui-release-notes-<2025-slug>/index.md \
  lts-2023/web-ui/web-ui/web-ui-release-notes-<2023-slug>/index.md
"$SKILL/scripts/lint-page.sh" --index lts-2025/web-ui/web-ui/web-ui-release-notes/index.md \
  lts-2025/web-ui/web-ui/web-ui-release-notes-<2025-slug>/index.md
"$SKILL/scripts/lint-page.sh" --index lts-2023/web-ui/web-ui/web-ui-release-notes/index.md \
  lts-2023/web-ui/web-ui/web-ui-release-notes-<2023-slug>/index.md
"$SKILL/scripts/check-docs-pr.sh"        # after committing
```

- Each page in its own LTS folder, as `web-ui-release-notes-<slug>/index.md`.
- Front matter exactly `ft:title` and `ft:originId`, with this line's id prefix.
- The `!!! Tip` pointing at this line's upgrade notes.
- Heading names the right LTS line and version, with the curly apostrophe; `<br>` last.
- No `{{…}}`, no Markdown tables, no `/nxdoc/` or doc.nuxeo.com links.
- The two lines' pages describe the same set of changes.
- Both index pages updated, the copy verbatim, the outgoing release the first row, its page present.
- One layout only, indentation exactly four spaces, no double blank lines, no trailing
  whitespace, file ends with a single newline.
- No change to `toc.yml`, `originids.json` or any existing front matter.
- Scored at **4.5/5 or better** by the `web-ui-release-notes-review` skill, with no hard
  failures. This is a gate, not advice.
- Only release-notes paths touched — see `doc-repo.md` for the governance, PR and scope rules of
  the shared public docs repo.
