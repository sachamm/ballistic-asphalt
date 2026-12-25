# North Loop practice cockpit

This [#96](https://github.com/sachamm/ballistic-asphalt/issues/96) prototype
exercises one part of the accessible cockpit backlog. Start it from this checkout
with `node scripts/practice-cockpit.mjs`. Open the printed loopback address.
Stop the server with Ctrl+C. The server only serves the practice files, vehicle
art and local rules modules. A page reload starts a new drill.

This public drill assumes trusted players. Anyone can switch views and
inspect the data in their browser. In a Foundry world, check ownership and
visibility first. See [what every client receives](data-visibility.md).

## Try the keyboard path

1. Start in Driver view. Choose a distance, preview it, then cancel. Verify the
   counter stays put. Preview again and simulate a scene change. The commit
   controls disappear until a fresh preview is available.
2. Preview a full inch. Change to Compact and check the same destination.
   Choose **Commit with lost reply**, then **Reopen view**. Inspect status.
   If you chose a shorter step, finish the remaining movement.
3. Load the two scripted declarations. Choose the GM test view, interrupt
   resolution after the first receipt and inspect the evidence. Cancel review
   once and reopen it. Switch to Observer to check the public projection.
4. Return to GM, inspect again and confirm the outstanding second receipt.
   Check that the phase advances once. Reset the drill to repeat without a fault.

## Evidence and limits

The synthetic public scene uses the existing alpha movement planner. The
other counter stays stationary except for the deliberate scene-change exercise.
The latter half is a scripted presentation of two receipts. It does not
calculate combat or roll dice. The installed system does not ask a GM to confirm
a second receipt: after most interruptions the GM advances the phase again and
hits already saved are skipped, with separate confirmation only where an outcome
is uncertain. The fixture also omits native walls, terrain, hazards and maneuvers. Test views exercise projection logic only.
The role selector confers no actual Foundry permissions. Reopening the view
shares the same in-memory authority. It cannot prove persistence across a
browser reload, client failure or reconnect.

Run `node --test tests/practice-cockpit.test.mjs` for transitions and server
scope. With an external Playwright installation selected by
`BA_PLAYWRIGHT_MODULE`, run `node scripts/check-practice-cockpit.mjs`.
Chromium 159.0.8154.6 passed the following keyboard drills in light and dark
themes with reduced motion. Screenshots stay under ignored `dist/practice`.

| Check | Evidence |
| --- | --- |
| Keyboard and focus | Tab, Enter, Home, End and arrow keys reach the controls by accessible name. Removing an action focuses the next heading. Persistent controls retain focus. The outline has vertical clearance and the center of the focused element remains unobscured. |
| Text and map | Chromium exposes the selected distance, balance, positions and both commit descriptions. The projected destination agrees with the preview marker. Observer text omits the draft, spending and GM receipt details after an interruption. |
| Status | One atomic polite status region. The test counts inserted messages across preview cancellation, stale choices, lost replies, reopen, role changes, inspection, cancellation, recovery and uninterrupted completion. Layout changes and unchanged reopens add no messages. |
| Size and reflow | 1920 × 1080, 1280 × 900 and 320 × 900 at the default 16 px. At 320 and 640 × 900 Chromium's standard font is set to 32 px and the computed body size is verified. The 640 px case adds 1.5 line height, 2 em paragraph spacing, .12 em letter spacing and .16 em word spacing. Checks cover horizontal overflow and 44 px control boxes. |
| Browser zoom | Each theme also runs the full keyboard drill in a separate temporary profile using Playwright's full Chromium build. A disposable unpacked extension verifies the sole tab is the loopback practice page, sets per-tab zoom and reads back 200%. The CSS viewport changes from 1280 × 900 to 640 × 450 and the device pixel ratio from 1 to 2. |
| Measured colors | On each checked transition, compare opaque HTML text to its background at 4.5 to 1 or higher. Require 3 to 1 for each button or select boundary or fill against its surroundings, and for the focused control or heading outline. Excludes track graphics, native menus, forced colors and transient interaction styles. |
| Long text and dense history | Substitute long German headings and control labels and 60 synthetic log entries after completion. Check reflow and that the final entry can be scrolled into view. This stresses wrapping without changing application strings. |

The browser zoom check is separate from standard font resizing. NVDA
speech, complete translations, independent WCAG review, human comprehension and
native system integration remain open. This prototype adds no runtime hooks
or install assets.

## Score observed human rounds offline

The [human protocol](implementation-plan.md#verification-and-playtesting-gates)
requires workflows beyond this prototype. Leave unsupported observations blank.
Reopening this page cannot demonstrate a native reconnect or a transfer of authority.

From the checkout, generate a fresh worksheet outside the repository once.
Use only the second command for an existing file. The generator refuses to
overwrite a file. Without a path it writes to ignored `dist/practice/rounds.local.json`.

```powershell
node scripts/score-practice.mjs init "$HOME/practice-rounds.local.json"
node scripts/score-practice.mjs score "$HOME/practice-rounds.local.json"
```

Keep worksheets and reports local. Record no names, accounts or contact details.
Use UTF-8 JSON and replace only `null` values. Keep each original observation
and use a fresh worksheet for retests with a new cohort. The scorer cannot
authenticate observations or detect edits to an earlier attempt.

1. Freeze role-appropriate scripts before testing. Assign anonymous participant
   numbers 1–12, unique within a round. Reuse a number only for a returning person.
   Use two novice, two experienced and two GM slots per round. Mark AT use,
   keyboard-only operation and a correct explanation of when declared damage
   takes effect with `true` or `false`. Each round needs an AT user and keyboard
   operation. Across rounds at least two different people must use AT.
2. Record each first attempt as `"pass"`, `"fail"`, `"assisted"` or `"skipped"`.
   Players inspect readiness and phase results, GMs configure and advance.
   Correction covers an illegal or cancelled action. Count assistance as failure
   even if the participant later succeeded. Leave unknowns as `null`. Skipped
   tasks and missing evidence prevent a pass. Each round requires 33/36 and
   5/6 per core task. Both GMs must also pass each listed check. Start, advance
   and end are checked individually outside the 36.
3. Mark whether both scripted variants ran in their respective fields. Record
   any irreversible mistake, outstanding system accessibility blocker or blocking
   incident as `true` in the relevant field. Blocking incidents include wrong
   results, lost choices, privacy or persistence failures and severe comprehension
   barriers. Enter `false` only after checking. Keep incident records separately.
4. Use whole seconds for wall time and nonoverlapping deliberation, network
   and source consultation tags. Use zero for observed absence. Keep time to
   assistance or abandonment. Active time includes consultation and excludes only
   deliberation and network waits. Use the protocol's start and stop points.
   Each role's nearest-rank active p90 must be at most 600 seconds for readiness
   and 60 seconds each for movement and attack. Record every experienced player's
   authoritative mutation requests after selection, up to three per routine
   attempt. Exclude previews and selections. Enter the actual count even over three.

Under `auxiliary`, use the same participant slots and first-attempt codes when
those workflows enter scope. Keep each suite's incident flag separate. Leave
unavailable tasks blank. AT participants attempt every applicable task.

| Per round | Total required | Each task |
| --- | --- | --- |
| Owned vehicle designer | 38/42 | 5/6 |
| Campaign transactions and sandbox distinction | 27/30 | 5/6 |
| GM approval or rejection and saved result verification | 8/8 | 2/2 |

Read `coreAndGM` independently of the two round results under each auxiliary
suite. A zero exit requires all human suites to pass both rounds. Even an
optional suite left blank therefore yields a nonzero exit. Inspect `failures`
and `missing` for details. Invalid input raises an error. Native verification
and independent accessibility acceptance still require separate evidence.
