# System implementation plan

The order of the remaining work, what each package depends on and what closes it,
for issues #33 to #41. It is checked against `main` at `44286c05` (December 24, 2026).

- The [reviewed design](../implementation-plan.md) keeps the detailed test
  protocols, budgets and matrices. Where it conflicts with this plan, this plan wins.
- [Architecture](../architecture.md) describes what is built. A ruling by Sacha on
  an issue wins over all three.
- GitHub issues hold ownership and live status. This plan does not repeat them.
- The [council record](system-council.md) covers the December 15–16 review behind
  this plan. Its scores belong to earlier texts, not to this one.

## Decisions in force

| Decision | Consequence |
| --- | --- |
| **Trusted players, standard Foundry permissions** (Sacha, December 15) | No private store, encryption or custody service. Foundry sends every world document to every client, so GM-only records are hidden from view and never confidential. The interface still redacts them. |
| **Foundry facilities before custom recovery** (Sacha, December 22) | Roll first, validate synchronously, then make one atomic document update that carries an idempotency marker. Trust its return value, except for a Token's position: core can shorten a move, so compare the saved position too. A general journal, archive or replay service is not planned. |
| **One writer** (Sacha, December 22) | Writes that must not interleave run on the active GM, one at a time, through chat commands or user queries. With no active GM they are refused or wait. |
| **Hooks, modules and world scripts are trusted** (Sacha, December 22) | Detect a canceled write from its return value. Do not defend against a hook rewriting data. |
| **An encounter is bound to its scene** (Sacha, December 23) | Commands use counters on the recorded scene. A command through a counter also needs the GM to be viewing it. |

New work follows these patterns. A proposal for extra recovery machinery must name
the operation, show a reproducible failure that an atomic update with a marker
cannot prevent, and say when the extra code can be removed.

## What changed since the council

| Council item | Now |
| --- | --- |
| Trial two moves and a mutual phase in native Combat first | **Run on December 16** in isolated 14.371 worlds. Core clears movement history at round and turn changes, and a move that returns `false` can still have moved the Token part of the way. The guard against started Combats stays. |
| Move phase and pending work to typed `Combat` data | **Not adopted.** The encounter is still one world setting, now with a single serialized writer, revisions and conflict detection (#149). See the questions below. |
| Reservation journal, archive and suffix replay | **Superseded** by hidden per-hit records and atomic, marked steps (#181–#183), the keyed funds ledger (#141) and the GM queue (#197). |
| Private journal storage | **Dropped** under the trusted-player decision. |
| Explain every refused action | **Done** for encounter-time controls on both sheets (#36). |
| P4 waits for P1 to P3 | **Changed in practice.** Classic mechanics have been built in parallel on Sacha's rulings. The dependencies now govern *acceptance*, not when building may start. |
| Curb conflict between pages 15 and 62 blocks its dependents | **Ruled** by Sacha on #12: any curb is a D3 hazard, once per phase, with no tire damage. The register should record a ruling, not a source certification. |

## Order and dependencies

```text
P0 #33 ──> P1 #34 ──> P2 #35 ─┬─> P3 #36 ──> P4 #37 ─┬─> P6 #39 ──> P7 #40
                              └─> P5 #38 ────────────┘
P8 #41 checks each release scope, at any stage
```

Work may run in parallel wherever its inputs are known. Accept packages in this
order. A disputed rule blocks only the affected operation and its dependents.

1. **Fix the known unsafe path.** #98: a ground move spends the Actor's allowance,
   then updates the Token, and checks neither result. A canceled write is reported
   as a completed move. Airborne moves already confirm both writes.
2. **Land the finished December 16 work** that still applies to `main`: the
   discovery register (#34), traces (#33), movement comparison (#95), practice
   page (#96) and timing (#97).
3. **Close P0 and P1 gates**, then audit P2 operation by operation.
4. **Finish P4 rules** already ruled on, and P5 beside them.
5. **Run live and human checks** (below) before accepting P3 or a Classic scope.

## Packages

### P0 · Baseline and architecture, #33

- **Done:** the architecture comparison, shared movement planner, browser movement
  benchmark, and GM/player draft and render checks. The retain-or-replace decision
  is settled: keep the native modules, four data models and ApplicationV2 sheets.
  [Adapter traces](../architecture-spike.md#adapter-traces) for a move, a
  declaration, phase settlement and a conditional miss run against current code and
  fail when a write is omitted or a cost is charged twice (#303). Their expected
  values were written by hand from the fixture, not by a referee.
  The [December 26 legality and preview matrix](../public-movement-timing.md)
  at `a86bd140` covers both baseline sizes and five 12/100 variants. Node and
  isolated Chromium each passed all 48 reference cells. Raw samples are retained.
  [Live checks](https://github.com/sachamm/ballistic-asphalt/issues/33#issuecomment-8084828132)
  covered the traces, partial renders and the Chromium rendering matrix (#186).
- **Left:**
  - broader movement and geometry parity and a decision on retaining or deleting
    `codex/33-baseline-traces`.
  - independently derived expected results, which need a rules checker other than
    the author (question 3 below).
- **Accept when:** each trace runs against current code, the budgets in the reviewed
  design are measured with their raw samples kept, and each architecture decision
  has recorded evidence. Expected results come from a referee, never from the output
  of the code under test.

#95 compares a plan made from saved data with the real document adapter. The
[movement comparison](../shadow-movement.md) stays in `experiments/` and checks one
straight move against today's service, including each write failing.

### P1 · Rule inventory and profiles, #34

- **Done:** a reviewed source range map, a worksheet of 356 candidates with 16
  partial mappings, a unit pilot, and explicit `legacy-alpha` admission.
- **Left:** complete enumeration and allocation, printed-page mapping, independent
  source checks and signed Classic contracts. #25 (scan audit) feeds this.
- **Accept when:**
  - every operational fact has exactly one owning procedure, and links to other uses
    are explicit;
  - prerequisites have no broken links or cycles, and unresolved items stay visible;
  - someone other than the author has checked each entry against the rendered page;
  - the totals are frozen before any percentage is published.

A register entry records its basis: printed source, Sacha's ruling, or house rule. A
ruling settles what the system does. It does not certify the source. Keep reference
material and extracts in the external library.

### P2 · Command recovery, #35

- **Done:** the GM queue; the encounter store; the funds ledger; marked hit steps;
  terrain writes; and a gate that stops a duplicate or interrupted chat command from
  running twice in one browser.
- **Left:** operations that still write several documents without a marker or a
  visible stop. Ordinary ground moves (#98), on-foot steps, later special-maneuver
  stages and the counter move of a crash (#35) now confirm their writes. #35 lists
  what the audit of the other services found.

Audit each remaining multi-write operation and give it the first row that fits:

| Situation | Required behavior |
| --- | --- |
| All changes belong to one Actor and its Items | One atomic update, with a marker if it can be retried. |
| Several documents must change | Order the writes so an interruption never gives free play or a second charge. Keep a minimal marker so the retry or the GM can finish. |
| The outcome is uncertain | Stop, tell the GM what is known, keep the dice already rolled, and never retry blindly. |

- **Accept when:** for each audited operation, tests cancel or fail every write in
  turn, and lose the reply, reload and resubmit. Each run ends either with every
  effect applied once or with a visible stop and no unsafe retry. A normal run must
  also complete.
- **Known limits, kept documented:** no transaction across documents, no
  compare-and-set, and only one responding GM client. Automatic takeover by another
  GM is not promised.

The #35 replay and reservation rehearsals are on `main` as
[lab evidence](../recovery-v2.md), outside the install. Its filesystem archive and
handoff experiments were not landed; that page says why. The paused campaign command modules have only a read-only
review in the interface. Retiring or adopting them is part of closing P2.

### P3 · Accessible play, #36

"Cockpit" means focused controls on the existing sheet and chat, not a separate
application. #96 is a practice fixture and stays outside the install.

- **Done:** refusal explanations, text movement previews, collision previews on the
  sheet and canvas, targeting without the canvas, draft conflicts, focus
  restoration, forced-colors and reflow styling, and a phase summary on both
  sheets: who moves next, what is still due, what blocks the phase, and the
  interrupted results waiting for the GM. A [headless-browser
  check](../rendered-sheet-verification.md) measures contrast,
  forced colors, 200% zoom, 320 px reflow and the Tab order on synthetic pages, for
  the record sheet, item sheets, the practice, review and Region windows and the
  chat cards. Every command control is a native button with no pointer-only path.
  Placing terrain Regions on the map may need a pointer; Sacha accepted this on
  2026-12-25 as a limit of Foundry's own drawing tools.
  The area-sweep casualty choice (#352), tripod purchase, fire, deploy and reload,
  sidecar jettison, blade checks, starting an area sweep, and loading and firing a
  vehicle grenade launcher now have sheet controls.
- **Left:**
  - the same measurements inside Foundry, where its own chrome supplies the colors
    of ordinary text and fields;
  - the same results by keyboard as by pointer in a live encounter;
  - screen-reader and human sessions, listed in #454.
- **Accept when** the original two-car practice encounter passes, with a GM and a
  player on separate clients:
  1. Set up, preview, cancel, and reject a stale preview after an obstacle moves.
  2. Move, then declare fire from both cars. Refuse an early phase advance.
  3. Settle the phase. Repeat from the same state with an interruption after the
     first saved effect, reconnect both clients and reach the same result.
  4. Do all of it again using only the keyboard.

  The [reviewed design](../implementation-plan.md#verification-and-playtesting-gates)
  sets the two human rounds and their pass marks. Agent runs never count toward them.

### P4 · Complete Classic, #37

| Stream | Issues | Remaining order |
| --- | --- | --- |
| Movement and terrain | #12, #13 | Arena walls and bunkers, then curbs, crash barriers and banked turns. #13's own rules are merged and need only the live check. |
| Collisions | #22 | Corner-pivot conforming, then collisions of three or more vehicles and a second impact during contact. |
| Equipment | #9, #11 | Residual audit only. Communications have no Classic rules. |
| Grenades | #19, then #18, #17 | Tear gas, then foam. Then buildings, which need scene geometry. |
| People and gear | #15 | Open interpretations. #16 (carried and medical gear, blades, the hand-held launcher) is done. |

- **Each rule needs:** a source reference or recorded ruling, expected results
  written before the code, pure logic in `module/rules`, persistence following P2,
  accessible controls following P3, and a [rules sources](../rules-sources.md) entry.
- **Accept when** every applicable P1 procedure is implemented and workflow-tested,
  with its interactions, and full encounters have been played live. An unsupported
  option stays unavailable with a reason. It never resolves as a generic success.

### P5 · Designer and catalogue, #38

- **Done:** construction for cars, cycles and trikes, equipment search, and paid
  modifications (#23). Every entry's values and compatibility are
  [compared with the page images](../catalogue-check.md), and each entry is tested
  from design through service. Totals and problems follow unsaved edits, and each
  problem leads to its field. The designer and equipment search are checked by keyboard
  in a rendered page.
- **Tracked elsewhere:** use of search and the designer by a person with a screen reader
  is #454, the independent rules check is #34, and live Foundry checks are #186.
- **Accept when** each checked entry survives design, install, assign, save, reopen
  and service with the expected cost, mass and spaces, and installed Items keep their
  saved values. P4 and P5 together make Classic complete.

### P6 · Compendium and catalogues, #39

Needs an accepted Classic profile and #25. Reconcile the Compendium and the 2035,
2036, 2038 and 2039 catalogues, then Catalog from Hell (#26, #27). Accept when each
edition is an explicit profile, conflicts are recorded, novelty items stay separate
and no Classic behavior changes.

### P7 · Vehicle families and remaining books, #40

Needs P6 and complete references for the family (#24). Take one family at a time
(#28): trucks and trailers, engines and racing, boats and hovercraft, aircraft, then
military vehicles. Then audit guides, atlases, scenarios and magazines (#29). Accept
a family when design, movement, combat, damage, crew, terrain and one full encounter
all work. A preview or partial scan never closes a gap.

### P8 · Verification and release, #41

Applies to each intended release scope under the [release policy](../releasing.md).

- **Upgrades (#31):** follow the [U1–U6 protocol](../saved-data-upgrade-plan.md) on
  disposable worlds. A public upgrade claim needs a public predecessor, and none
  exists yet. Use Foundry's model migration and backups. Convert data explicitly only
  where core cannot.
- **Compatibility:** the manifest claims 14.370. Later local work used 14.371. Change
  the claim only after a live check of the packaged build.
- **Accept when** the packaged ZIP, not the working tree, passes fresh install,
  upgrade, multiplayer play, reconnect and restore, with source, license, automated,
  live and human evidence recorded separately.

Hosting and release automation (#32) and any publication need Sacha's request.

## Live and human checks

Almost everything merged since December 16 is tested in Node only. #186 collects many
of the live Foundry checks. Batch them in one disposable world, never in
`runtime/foundry/play` or a campaign. Agents can run the scripted ones. Real
screen-reader use, usability rounds and independent rules sign-off need people; #454
lists the accessibility checks and sessions, and nobody is named for them yet. A
missing observation stays open, and does not stop unrelated engineering.

## Questions for Sacha

1. **Foundry's Combat Tracker.** Should encounters appear in it? The plan assumes no,
   because the trial found history and partial-move hazards and the current store
   works. If yes, it becomes its own issue. It must pass the
   [adoption cases](system-council.md#if-the-combat-tracker-is-reconsidered) first.
2. **Human sessions (#454).** Who can take part? P3 needs two rounds of six people (two new
   players, two experienced players and two GMs), each with at least one
   assistive-technology user and at least two different ones overall.
3. **Independent rules checker.** Who signs the P1 contracts? Until someone other
   than the author does, no Classic certification or percentage can be claimed.

Open rules questions stay on their own issues, chiefly #15, #17 and #18.
