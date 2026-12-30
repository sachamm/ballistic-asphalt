# Rendered record-sheet verification

This check (#36) renders the system's real templates, and the chat markup it posts,
with the real stylesheet in a headless browser and measures what a source check cannot: computed contrast,
forced-colors rendering, reflow at 320 CSS px and at 200% zoom, and the Tab order
with its focus indicator.

**It is not a live Foundry check.** The window around the sheet, the fonts and the
core color variables are a plain stand-in, not Foundry's stylesheet, and every record
is synthetic. No screen reader, real High Contrast theme or person was involved.

## How to run it

```sh
# once, outside the repository
npm install --prefix <tools-dir> handlebars@4.7.8
# from the repository root
node scripts/check-rendered-sheet.mjs --handlebars <tools-dir> --report <file.json> --screenshots <dir>
# with +40% word-length pseudo-locale expansion
node scripts/check-rendered-sheet.mjs --handlebars <tools-dir> --pseudo-locale --report <file.json>
```

- It needs Node 22 or later and a local Chrome, Chromium or Edge. Set `BA_BROWSER` to
  choose the executable.
- Handlebars is not a repository dependency, so the script takes its location.
- `--part 1/4` to `--part 4/4` split the pages between four copies that can run at the same time. Give each its own
  report file. All the parts together are the full check.
- `--pseudo-locale` expands rendered template and localized words by at least `+40%`
  via `scripts/rendered-sheet/pseudo-locale.mjs` while preserving `{placeholders}`,
  Handlebars expressions, HTML tags/attributes (including quoted `>` inside attribute
  values), and record data values.
- The browser runs headless with a throwaway profile, which is removed on exit. It
  loads no network resource.
- The exit code is 1 when any measurement fails. The script is not part of
  `scripts/check.mjs` or CI, which have no browser.

`tests/rendered-sheet-tools.test.mjs` runs in CI. It tests the check's color
arithmetic, every pass/fail rule against inputs built to fail, the recursive
`templates/**/*.hbs` command-button guard, `pseudo-locale.mjs`, `{placeholder}`
`localize` interpolation, multi-part `:where()` stand-in background precedence, and
WCAG 1.4.12 text-spacing overrides.

## What it renders

The pages are in `scripts/rendered-sheet/window-fixtures.mjs`, each with as many
template branches switched on as it can hold, including refusal explanations, field
errors, disabled controls and long text. The Driver Hub's are drawn from the three
Driver contexts in `scripts/rendered-sheet/fixtures.mjs`: on foot in an encounter as
GM and as player, and between encounters as GM. No page uses the legacy vehicle and
item template, `record-sheet.hbs`, so that sheet is not measured while it still ships
(#978). They cover:

- the Vehicle Blueprint: its view, in and out of an encounter; each step of the Builder,
  with a body change to review, a save to recover and a draft closed to changes; and the
  public exterior;
- the Driver Hub: each of its four views, in and between encounters where they differ,
  and all four as a read-only observer;
- the Equipment Catalogue: installing, stopped part-way and with nothing found;
- the weapon and component sheets as GM, locked during an encounter and as a read-only
  observer, with an imitation weapon, a raised turret and a guard that still needs its
  settings;
- campaign record review, with a full record and with nothing to show;
- the Tactical Bar (its Move tray, also in Deluxe with ten phases at both densities, its Fire tray with a firing arc shown, and its side view at both densities) and the participant drawer, without a window frame, as Foundry shows them;
- the practice window, idle and busy;
- the rules-edition window: the first choice, a change with records it would touch, and closed by an encounter;
- the terrain form for a Region, idle and saving;
- the three kinds of chat card the system posts (a report, a refusal and a pending
  notice), inside a stand-in for Foundry's chat log.

Every `<details>` is opened before measuring, so closed sections are covered.
A radio group counts as one Tab stop, its chosen button, as browsers treat it.

## What it measures

The run counts are from the 20 pages of the time; each page adds the same runs. On
December 30, 2026 the 59 pages gave 947 runs and no failure.

| Check | Runs | Rule |
| --- | ---: | --- |
| Contrast | 40 (20 pages × dark, light) | Text the system colors on a surface the system colors reaches 4.5:1, or 3:1 when large. This includes disabled controls. Button edges and custom check marks reach 3:1. |
| Forced colors | 40 | With `forced-colors: active` emulated: no element opts out, every button keeps an edge, disabled buttons are dashed and differ in color, invalid fields have a 3px double edge, warnings keep a 3px inline-start edge, the banner keeps a frame, no box-shadow remains, and text reaches 4.5:1 in the forced palette. |
| Layout | 140 (20 pages × 7 views) | No sideways scrolling, nothing outside the viewport, no clipped text, the window ends inside the viewport with its title bar visible and its content scrolling, and every control is at least 24 CSS px each way. The two WCAG 1.4.12 text-spacing views also verify `line-height >= 1.5`, `letter-spacing >= 0.12em`, `word-spacing >= 0.16em`, paragraph `margin-bottom >= 2em`, and no vertical clipping. |
| Keyboard | 80 | Real Tab and Shift+Tab presses reach every enabled control once, in document order and in reverse (at 1280 × 720 dark/light, 400% zoom dark, and 1280 × 720 WCAG 1.4.12 text spacing dark). A scroll area with nothing focusable inside is a Tab stop too, as it is in current browsers. Each stop is scrolled into view, has an outline of at least 2px, has two contrasting bands, and its ring is not clipped. |
| Forced-colors focus | 20 | The same walk in forced colors: each stop has an outline of at least 2px. |
| Native keys | 1 | On the Driver Hub, Enter and Space toggle a `<summary>`, and each clicks a `<button>`. |
| Builder | 1 | With a real Blueprint draft and the real construction rules: a budget typed in its field is a problem on the last step and stops the save, Enter on the problem goes back to that field, a larger budget clears it, and Space sets a check box. The page is drawn again from the draft by the check, not by the sheet's own class. |
| Tab keys | 1 | With the system's own tab code on the Equipment Catalogue: the arrow keys, Home and End move the focus and leave one tab in the Tab order, only Enter chooses, and a stacked list uses Down Arrow. |

The seven views are 1280 × 720 at 100%, the same at 200% zoom (640 × 360 CSS px),
1280 × 1024 at 400% zoom (320 × 256 CSS px), 320 × 480 at 100%, 1280 × 720 with text
alone at 200%, 1280 × 720 with WCAG 1.4.12 text spacing, and 320 × 480 with WCAG
1.4.12 text spacing.

**Multi-part fixtures and stand-in precedence.** `scripts/rendered-sheet/page.mjs`
supports Foundry-style `localize` `{placeholder}` hash interpolation and multi-part
fixture assembly (`parts` arrays rendered into non-`data-host` `[data-application-part]`
roots inside a `[data-audit-root]` wrapper). Stand-in surface rules are wrapped in
`:where(...)` so real stylesheet backgrounds on part roots win and are audited as owned
surfaces rather than host-dependent stand-ins.

**Host-dependent pairs.** Where the system sets only one side of a text pair and the
window behind it sets the other, the check does not pass or fail the pair. It reports
the color the system fixed and how dark or light Foundry's side must be for the pair to
reach its ratio.

## Results on December 25, 2026

Chrome 159.0.8154.113 on Windows 11, 79 runs.

| | Before this slice | After |
| --- | ---: | ---: |
| Failures | 148 | 0 |
| Host-dependent pairs | 2 | 0 |

The three causes, each fixed in `styles/ballistic-asphalt.css`:

1. **Disclosure summaries were under 24 px tall** (110 measurements). Every `<summary>`
   on a record now has the same 2.75rem minimum height as the buttons beside it.
2. **A long option made a select wider than the sheet at 320 px** (30 layout and 8
   keyboard measurements). The record body then scrolled sideways, a focused select
   could sit out of view, and focus rings at the right edge were clipped. Selects,
   inputs and text areas on a record now have `max-width: 100%`.
3. **Warning text depended on the window's color.** `#e26755` warnings reached 4.5:1
   only on a surface of `#262626` or darker, and `#a02a21` only on `#cbcbcb` or lighter.
   Warning paragraphs now sit on the opaque surface that practice and review alerts
   already used: `#ffb4a8` on `#202936` (8.62:1) dark, `#a02a21` on `#faf2de` (6.61:1)
   light. Inline field errors are unchanged and keep the surrounding text color.

`tests/stylesheet-accessibility.test.mjs` gains three source tests for these rules.
They fail on the previous stylesheet.

One note remains and is not a failure: tabbing to the multi-line notes field scrolls far
enough to show its first line and caret, not always the whole box. That is the browser's
own behavior for text fields.

## Other windows, added December 25, 2026

The same run then had 209 runs over 16 pages (222 over 17 since the between-encounters
character page was added, still with no failure). With the stylesheet as it was, the ten
new pages gave 8 failures and 2 host-dependent pairs. With the fixes below they give
none. Item sheets, campaign review and the terrain form needed no change.

1. **A refusal in chat depended on the chat log's color, and lost its edge in forced
   colors** (2 failures, 2 host-dependent pairs). The system's refusal card now has
   the same opaque surface and 3px edge as warnings on a sheet, in both themes, and a
   forced-colors rule.
2. **A long identifier widened the chat log** (5 layout failures on the stand-in).
   Reports, refusals and pending notices now wrap anywhere. Foundry's own chat styles
   may already wrap message text; that was not checked.
3. **The busy practice window had a 1px browser focus ring** (1 failure). While its
   one button is disabled and the window is too short for its text, the scrolling
   content becomes the Tab stop. It now shows the two-band ring, drawn inside the
   window.

One more note is reported and not judged: the stand-in chat log's own scroll area is a
Tab stop. That element is Foundry's, so its focus ring is Foundry's.

`tests/stylesheet-accessibility.test.mjs` gains two source tests for these rules, and
`tests/rendered-sheet-tools.test.mjs` checks that every shipped template is rendered
and that the chat fixture uses the markup the services post.

## Keyboard and pointer reach the same commands

The system adds no pointer-only path, so there is nothing for a keyboard user to miss:

- All command controls in the templates are native `<button type="button">`
  elements. Foundry dispatches their `data-action` on click, and a browser clicks a
  button on Enter or Space.
- The system registers no canvas click, drag or drop workflow. Its only pointer listener
  (`pointerenter` on the GM encounter buttons) refreshes help text and has a `focus`
  twin on the same control.
- Targets, the acting counter, ground squares, grenade landing points and exit squares
  are chosen with selects and number fields. A pointer user has no map shortcut for
  them.

`tests/rendered-sheet-tools.test.mjs` guards this at source level. It is not evidence
that a command succeeds in Foundry, and it does not cover Foundry's own canvas tools.

## WCAG 1.4.12 text spacing and `--pseudo-locale`, added December 27, 2026

With the two WCAG 1.4.12 text-spacing layout views (`line-height: 1.5`,
`letter-spacing: 0.12em`, `word-spacing: 0.16em`, paragraph `margin-bottom: 2em`),
the extra text-spacing keyboard walk, and `--pseudo-locale` (+40% word expansion),
Chrome 159.0.8154.113 on Windows 11 ran 290 runs (55,263 measurements) with 0 failures
in both normal mode and `--pseudo-locale` mode.

## What this does not establish

- **Foundry's own chrome.** Text and surfaces that Foundry colors (plain paragraphs,
  labels, ordinary inputs and selects, panel borders) were counted but not judged. They
  need a licensed runtime, tracked under #186.
- **Real forced colors.** Chrome's emulation applies the mode with its default palette.
  Windows contrast themes and other browsers were not run.
- **Browser zoom itself.** 200% and 400% were emulated by viewport size and device
  scale, which is what zoom does to layout. No one pressed Ctrl and +.
- **Scene authoring.** Drawing Regions, Walls and counters on the map uses Foundry's
  canvas tools, which are outside this system.
- **Foundry's chat log and message frame.** The chat page is a stand-in. Only the
  markup the system writes inside a message was measured.
- **Dialogs.** The system opens none of its own; Foundry's confirmation and
  document-creation dialogs were not rendered.
- **Screen readers and people.** Names, roles, announcements and task success need
  assistive-technology and human sessions.
