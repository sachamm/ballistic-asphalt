# Rendered record-sheet verification

This check (#36) renders the system's real templates, and the chat markup it posts,
with the real stylesheets, in the order `system.json` lists them, in a headless browser and measures what a source check cannot: computed contrast,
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
```

- It needs Node 22 or later and a local Chrome, Chromium or Edge. Set `BA_BROWSER` to
  choose the executable.
- Handlebars is not a repository dependency, so the script takes its location.
- `--part 1/4` to `--part 4/4` split the pages between four copies that can run at the same time. Give each its own
  report file. All the parts together are the full check.
- `--pseudo-locale` runs the same check with every word of the templates, the language
  file and the fixtures' prose 40% longer and unbroken, as a stand-in for a longer
  language. `{placeholders}`, markup and Handlebars expressions keep their text.
- The browser runs headless with a throwaway profile, which is removed on exit. It
  loads no network resource.
- The exit code is 1 when any measurement fails. The script is not part of
  `scripts/check.mjs` or CI, which have no browser.

`tests/rendered-sheet-tools.test.mjs` runs in CI. It tests the check's color
arithmetic and every pass/fail rule against inputs built to fail.

## What it renders

Eight synthetic contexts in `scripts/rendered-sheet/fixtures.mjs`, each with as many
template branches switched on as it can hold, including refusal explanations, field
errors, disabled controls and long text:

- a vehicle in an encounter, as GM, as player and as a read-only observer;
- a vehicle between encounters, as GM (designer, campaign service, purchases);
- a character on foot in an encounter, as GM and as player;
- a character between encounters, as GM (equipment and tripod purchase lists);
- a vehicle fitted with a fake weapon.

Ten more pages in `scripts/rendered-sheet/window-fixtures.mjs` cover the system's
other windows:

- an item's sheet three ways: a weapon as GM, an aerodynamic part locked during an
  encounter, and worn armor as a read-only observer;
- campaign record review, with a full record and with nothing to show;
- the practice window, idle and busy;
- the terrain form for a Region, idle and saving;
- the three kinds of chat card the system posts (a report, a refusal and a pending
  notice), inside a stand-in for Foundry's chat log.

Every `<details>` is opened before measuring, so closed sections are covered.

## What it measures

| Check | Runs | Rule |
| --- | ---: | --- |
| Contrast | 36 (18 pages × dark, light) | Text the system colors on a surface the system colors reaches 4.5:1, or 3:1 when large. This includes disabled controls. Button edges and custom check marks reach 3:1. |
| Forced colors | 36 | With `forced-colors: active` emulated: no element opts out, every button keeps an edge, disabled buttons are dashed and differ in color, invalid fields have a 3px double edge, warnings keep a 3px inline-start edge, the banner keeps a frame, no box-shadow remains, and text reaches 4.5:1 in the forced palette. |
| Layout | 126 (18 pages × 7 views) | No sideways scrolling, nothing outside the viewport, no clipped text, the window ends inside the viewport with its title bar visible and its content scrolling, and every control is at least 24 CSS px each way. |
| Keyboard | 72 (18 pages × 4 walks) | Real Tab and Shift+Tab presses reach every enabled control once, in document order and in reverse. A scroll area with nothing focusable inside is a Tab stop too, as it is in current browsers. Each stop is scrolled into view, has an outline of at least 2px, has two contrasting bands, and its ring is not clipped. |
| Forced-colors focus | 18 | The same walk in forced colors: each stop has an outline of at least 2px. |
| Native keys | 1 | Enter and Space toggle a `<summary>`, and each clicks a `<button>`. |
| Designer and equipment search | 1 | With the sheet's own live-totals code and a stand-in for the construction rules: typing in a field updates the totals and problems, each problem marks and describes its field, its button moves to that field by Enter, changing the field clears the problem, and the search keys move to the presets and clear the box. |

The five views are 1280 × 720 at 100%, the same at 200% zoom (640 × 360 CSS px), 1280 ×
1024 at 400% zoom (320 × 256 CSS px), 320 × 480 at 100%, and 1280 × 720 with text alone
at 200%. Since #821 two more repeat the first and the 400% view with the reader's text
spacing applied (WCAG 1.4.12: line height 1.5, paragraph spacing 2, letter spacing 0.12
and word spacing 0.16 times the font size), and a fourth keyboard walk is made at 400%
with that spacing.

Three rules were added with #821:

- **Text for assistive technology only.** An element with the class `ba-sr-only` that
  is clipped to nothing (`clip-path: inset(50%)`, at most 1px each way) is left out of
  the contrast and layout measurements, since nobody sees it. It fails when it is also
  hidden from assistive technology, which would leave it with no reader at all.
- **Focus not covered (WCAG 2.4.11).** At every Tab stop, nothing that stays in place
  while the content scrolls (`sticky` or `fixed`) may overlap the focused control or
  its ring. A bar that contains the focused control does not count against it.
- **Pinned bars stay small.** The tallest such bar met on a walk may be at most 5.5rem.

**Windows made of several parts.** A fixture may list `parts` in place of one template.
Each part is rendered into its own root inside one window body marked
`data-audit-root`. That body and the part roots are the system's, not a stand-in for
Foundry's, so they are given the system's own opaque surface and are judged.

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

The three causes, each fixed in the stylesheet (then one file, `styles/ballistic-asphalt.css`):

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

- All command controls in the four templates are native `<button type="button">`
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

## Phase 0 of the interface plan, December 27, 2026

Issue #821 split the stylesheet into eight files, set the palette on `.window-content`
as well as `.record-body`, and added the views, rules and flag described above. No
rule was meant to change what a page looks like, and the check is the evidence for that:

| Run | Runs | Measurements | Failures | Host-dependent pairs |
| --- | ---: | ---: | ---: | ---: |
| Chrome 159.0.8154.113 on Windows 11 | 290 | 35,917 | 0 | 0 |
| The same with `--pseudo-locale` | 290 | 35,917 | 0 | 0 |

Both runs report one note and do not judge it: a text area shows its caret line and not
always its whole box.

One defect was found and fixed on the way. The structured chat card added by #818 has a
"Details" disclosure, and a card is posted outside every sheet window, where the sheets'
summary rules do not reach. Before the fix its summary was 22.3px tall and had the
browser's 1px focus ring (9 failures here, 8 on main with the checks main had). The card
now sets its own 28px target and the two-band ring in `styles/chat.css`, with a
forced-colors rule, and `tests/stylesheet-accessibility.test.mjs` holds both.

What these runs do not show:

- **No shipped page has a pinned bar or `ba-sr-only` text yet.** The two new rules were
  tried in the same browser on a page given a pinned bar and three such elements for the
  purpose: a bar of 8rem failed the height rule and one of 4rem did not, controls reached
  under either bar failed the overlap rule, and hidden text that was also `aria-hidden`
  failed while exposed hidden text was skipped. `tests/rendered-sheet-tools.test.mjs`
  holds the verdicts' own cases. The first real bar is still unmeasured.
- **Longer words are not a translation.** The pseudo-locale lengthens English. It says
  nothing about another script, direction or a real language's line breaks, and the
  values a record holds (names, numbers, identifiers) are left as they are.
- **A split stylesheet in Foundry.** The eight files were loaded in order into the
  stand-in page, not by a running Foundry.
