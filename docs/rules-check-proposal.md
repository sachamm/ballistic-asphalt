# Independent rules check: grouping and method

> **Approved by Sacha on 2026-12-25.** The grouping is approved and the total is
> frozen at 335 counted items. The check is under way, group by group. No share of
> the rules is reported until every counted item has a result.

This page governs the independent rules check for
[#34](https://github.com/sachamm/ballistic-asphalt/issues/34). The checker is an
agent that wrote none of the project's code and will not write or fix game code.
It sets out how the 356 entries of the [Classic worksheet](classic-procedures.json)
are grouped and counted, and how the check will run. The worksheet keeps each
entry's ID, page, status and open questions; its lists of facts are in the external
reference library.

The per-entry assignment is in [rules-check-grouping.json](rules-check-grouping.json).
`node --test tests/rules-check-grouping.test.mjs` confirms that it places every
worksheet entry exactly once and that the totals below are the ones it gives.

## What was read

The checker read the text of all 64 pages of the selected 2014 PDF against the
list of 356 entries, and read in full the entries that looked like duplicates,
headings or gaps. It looked at the page images for pages 19 and 32 only.

Two things from that reading shape the method:

- **The PDF's text layer drops decimal points.** A value such as 12.5 reads as
  "125". The system code has the right values where the checker looked (pedestrian
  speed, pushing a cycle backward, top-speed rounding). The check itself must read
  numbers from the page image, never from the extracted text.
- **Diagrams carry rules.** The collision arcs on page 19 and the area around a
  spike or mine counter on page 32 are drawn, not written. They can only be
  checked against the page image.

## How the entries are counted

Each entry gets one of five kinds. The policy behind them is the existing
[unit policy](classic-procedure-units.md); this page applies it to every entry.

| Kind | Counted | Meaning | Entries |
| --- | --- | --- | --- |
| Rule | Yes | One rule a player or the game can trigger, checked on its own. | 316 |
| Table | Yes | A table of values or a notation, checked cell by cell. | 19 |
| Part | With its parent | Every fact in it is already stated by another entry. It is still checked in full, and a wrong part makes its parent wrong. | 4 |
| Heading | No | A chapter heading. Its facts all belong to the entries under it. | 12 |
| Guidance | No | Advice on making maps and scenarios or on the referee, with nothing to compute. | 5 |

That gives **335 counted items**: 316 rules and 19 tables. Folding a part into
its parent can only make the result stricter, never better.

Of the 316 rules, 3 are marked optional by the book (concussion from rams, the
road shoulder's effect, and swapping high and low arena walls) and 7 apply only
when their scenario is played. They are counted and flagged. A choice inside a
rule, such as secret fire orders, is checked as part of that rule.

**The four parts** are the curb on page 62 (part of the hazard list on page 15,
settled by Sacha's curb ruling), the carrying limit on page 44 (the same limit as
page 34), the firing penalty for one hard-braking event (the maneuver firing
penalty applied to braking), and the area-effect tags (a column of the vehicle
weapon table).

**The headings** are the overall entries for handling class, maneuver difficulty,
debris and obstacles, off-road driving, dropped weapons, combat skills, campaign
records, a loaded design, chassis and suspension, cycles, trikes, and electronics.
During the check each is confirmed to hold no fact of its own. One that does
becomes a rule through a recorded change of scope.

**Left out on purpose.** The 16 stock designs on pages 6, 60 and 61 and their listed
variants have no entry. The worksheet records how a variant changes a design, and that
rule is checked. The designs themselves are not project data: the system does not ship
them or keep them for tests (see Changes of scope).

**Not counted and still open** are the four recorded questions: recovering a
stranded vehicle, how temporary effects share one lifecycle, vehicle radios, and
falling damage to people. The book gives no rule for them. They stay open
questions for Sacha and are not errors in the system.

**Out of scope.** The abbreviation list and index (pages 63–64), the introduction
(pages 3–4) and rules from later books. The code holds many later-book rules; this
check covers the 2014 Classic book only.

## The groups

The check runs one group at a time, in book order. A part is checked, and
rechecked, together with its parent, even where the two sit in different groups.

| # | Group | PDF pages | Rules | Tables | Not counted |
| --- | --- | --- | --- | --- | --- |
| 1 | Setup, maps and scenarios | 5, 6, 62 | 15 | 1 | 5 |
| 2 | Turns, speed and maneuvers | 7–9, 11–14 | 18 | 1 | 1 |
| 3 | Handling, control and crashes | 9, 10, 14, 15, 17, 18 | 15 | 1 | 1 |
| 4 | Hazards, jumps, falls, debris and off-road | 15, 16, 22–24, 62 | 24 | 1 | 3 |
| 5 | Collisions | 18–22 | 12 | 2 | 0 |
| 6 | Firing and targeting | 25–28 | 22 | 0 | 1 |
| 7 | Damage, injury and fire | 28–31 | 21 | 1 | 0 |
| 8 | Automatic, dropped and linked weapons | 31–34 | 15 | 0 | 1 |
| 9 | Hand weapons and grenades | 34–36 | 21 | 1 | 0 |
| 10 | Buildings, cover and height | 22, 36, 37 | 8 | 0 | 0 |
| 11 | Characters, skills, repair and campaign | 38–43 | 32 | 1 | 2 |
| 12 | Pedestrians | 24, 43–45 | 22 | 0 | 1 |
| 13 | Personal equipment | 45–47 | 20 | 1 | 0 |
| 14 | Car design, power and service | 6, 48–52, 60, 61 | 29 | 4 | 2 |
| 15 | Cycles and trikes | 52–54 | 12 | 3 | 2 |
| 16 | Vehicle weapons | 55, 56 | 8 | 2 | 1 |
| 17 | Accessories | 57–59 | 22 | 0 | 1 |
| **Total** | | | **316** | **19** | **21** |

## How the check will run

For every entry, counted or not, the checker records:

1. **Page.** The PDF page, read from the page image. For a table, every cell,
   as Sacha decided.
   For a diagram, the drawing.
2. **What the book says**, in the checker's own words, written before looking at
   the code. These notes stay in the external reference library.
3. **Code location.** The file and function that implement it, or "none".
4. **Test.** A test that exercises the rule, with its expected values compared to
   the page. Where no test exists, the checker runs the function itself with
   inputs taken from the page. Reading the code alone is not enough for a match.
5. **Ruling.** The link to Sacha's ruling in [rule sources](rules-sources.md)
   where the system differs from the printed text on purpose, or where the book
   is silent or disagrees with itself.

Each entry then gets exactly one result:

| Result | Meaning |
| --- | --- |
| Matches the book | The system does what the page says. |
| Follows Sacha's ruling | The system follows a recorded ruling. This is not an error. |
| Differs from the book | The system does something else and no ruling covers it. |
| Partly built | Some of the entry's facts match and the rest are missing. |
| Not built | The system does not have this rule, or refuses it with a reason. It stays in the total. |
| Needs a ruling | The book is unclear or contradicts itself, and no ruling exists. |
| Could not check | It needs live Foundry, a person, or something the checker lacks. |

**Disagreements.** Each "differs" or "needs a ruling" is listed on #34 with the
entry, the page, the code location, what the book says in our own words and what
the system does. The checker does not fix it. The code's authors may answer on the
issue. If they and the checker still disagree, Sacha decides, and the decision is
recorded as a ruling. An entry keeps its result until a fix is merged and
rechecked, or a ruling is recorded.

**Record.** Results go in [one file](rules-check-results.json) keyed by entry ID. It names the commit that was
checked for each group, or for a single item checked ahead of its group. A later code change to a checked rule makes
that entry's result stale until it is rechecked.

**Totals.** The counted total was frozen on 2026-12-25 and is 335. It changes only
through a dated change of scope that Sacha approves, listed on this page. A share
is reported only when every counted item has a result. "Matches the book" and "follows Sacha's
ruling" are reported as two separate numbers.

## The sample a person checks

A person checks a sample to test the checker, not the code.

- **Who and how many:** Sacha checks 10 counted items, from 10 different groups,
  at least one of them a table.
- **How it is picked:** by `node scripts/pick-rules-check-sample.mjs <commit>`,
  from the ID of the merge commit that froze the total. The checker could not
  predict that ID, so neither the checker nor the code's authors chose the items.
  Sacha may add any others. The checker checks these 10 first and sends them to
  Sacha with the page, what to look at, what the game does and how to see it.
- **What the person does:** reads the page, reads the checker's note and result,
  and marks agree or disagree.
- **If the person disagrees:** the checker rechecks that whole group, and the
  person checks a second item from it.

The sample was picked on 2026-12-25 from merge commit `c57f8006`. Its 10 items
are listed in the results file under `sample`, with the checker's results under `entries`.
Sacha agreed with the checker's result on all 10 on 2026-12-25.

The finished work is described as "checked by an independent agent, with a sample
checked by a person". It is not a guarantee, and it is not signed approval of the
individual rule contracts, which remains a separate gate on #34.

## Sacha's decisions, 2026-12-25

1. The five kinds and the counted total: approved, and frozen. It was 336 and is now
   335 (see Changes of scope).
2. Every cell of every table is checked, from the page images.
3. The stock designs are not part of the check (changed the same day; see Changes of
   scope). They were first added as one table of worked examples.
4. Sacha checks a sample of 10 items picked by the script.
5. Rules the system has not built stay in the total, reported as "not built".

## Changes of scope

- **2026-12-25, approved by Sacha ([#522](https://github.com/sachamm/ballistic-asphalt/issues/522)).**
  The added table `construction.stock-designs` is removed. The counted total goes from
  336 to 335: 316 rules and 19 tables. The named designs in a rulebook are their
  designer's own choices of parts, not values the rules need, so the project does not
  keep them as data or check them. The rule for changing a design into a variant stays
  in the check. The design arithmetic is tested with the project's own designs, and
  [#533](https://github.com/sachamm/ballistic-asphalt/issues/533) tracks a set of original
  stock designs. No recorded result changes.
