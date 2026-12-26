# Catalogue check (Issue #38)

December 25, 2026. Every entry in the equipment catalogue was compared with the page image it names, one entry at a
time. This is one agent's reading of the pages. It is not the independent rules check or a sign-off (#34), and nothing
here was tried in a live Foundry world (#186).

## What was compared

For each entry: price, weight, spaces, damage points, to-hit number, damage, shots, the price and weight of a shot,
and what the entry says it can be fitted to. The numbers and pages are written out in
`tests/fixtures/catalogue-values.mjs`; the tests fail if an entry is added, removed or changed without its row.

| Publication | Pages | Entries |
| --- | --- | --- |
| Classic (2014) | 31–33, 35–36, 45–47, 48–54, 55–59 | All weapons, accessories, links, turrets, computers, grenades, personal gear and hand weapons. Also the body, armor, chassis, suspension, plant, tire, cycle, sidecar and trike tables the designer uses. |
| Compendium, second edition (1990) | 34–35, 46–48, 50–55, 75–92 | All vehicle weapons, ammunition, equipment and carried gear entered from it. Also body options, plant options, combustion engines, tanks, racing bodies and tire types. |
| Catalog from Hell (1992) | 19–20, 22–23, 27, 29–30, 67, 72, 85, 89, 133, 200–202 | All entries |
| 2035 Catalog (1985) | 33 | Tripod battery |
| 2036 Catalog Update (1986) | 22, 37 | High-output cells, turbo-supercharger |
| 2039 Catalog Update (1989) | 38 | Two-shot pistol |

**Numbers: no difference was found.**

## Compatibility errors, now fixed

| Page | The page | What the code did |
| --- | --- | --- |
| Classic p. 51 | One passenger rides behind a cycle's driver and takes no space. | Charged a space, and set no limit of one. |
| Classic p. 51 | Passengers may sit in a cargo area, and do unless the design says otherwise. | Charged body space even with an empty cargo area, which refused legal wagons, pickups, campers and vans. |
| Classic p. 51 | A passenger takes one space; weapon controls take another. | Charged two for a sidecar's rider even with no weapon there to fire. |
| Classic pp. 52, 54 | A reversed trike has one space fewer, and a facing holds a third of the space there is. | Worked the third out from the full space, so a reversed heavy trike could mount four spaces on a side in place of three. |
| Catalog from Hell p. 67 | The compact television is lost with the engine. | Left it working. |

How each was read, and what happens to vehicles already saved, is in
[rules-sources.md](rules-sources.md#catalogue-check-december-25-2026-issue-38).

## Conflicts inside or between the books

The code follows the entry named in each Item. These are readings, not errors.

- A rocket magazine has no damage points of its own in the Compendium (p. 84). Here it has one rocket's, and is lost
  when that much damage reaches it.
- The Compendium's weapon list (pp. 34–35) and its entries (pp. 76–81) disagree in a few places, such as the to-hit
  numbers of the oil and paint guns. The entry is followed.
- The Compendium (p. 82) lets a camper carry a three-space turret. Classic (p. 58) gives that to vans only, and is
  followed.
- The radar-guided missile costs $3,000 in the Compendium (p. 77) and $4,000 in the Catalog from Hell's table. The
  Compendium's price is used.
- The repair list (Classic p. 41) names no job for four parts with more than one damage point: the portable
  shop case, the armored searchlight, the sound system and the tow bar. They can be salvaged and refitted, not
  repaired (ruled by Sacha, December 25, 2026).

## The round trip

`tests/catalogue-round-trip.test.mjs` puts every vehicle entry through the same steps on a test vehicle: install it in
a design, add a second person, build, save and reopen, repair a lost damage point, take the part off and refit it, and
save and reopen again. At each step the vehicle's cost, weight and spaces must be the checked ones, and the Item must
keep its own numbers. Saving goes through the real data models' field lists with a small stand-in for Foundry.

- An integral roll frame is not taken off: it is part of the body.
- Parts sold by the wheel or by the point of armor have their price on the test vehicle worked out by hand in the test.
- Another test changes an installed Item's price and weight, as if the catalogue had been corrected after it was
  bought, and checks that building, saving, reopening and service all leave the Item's own values alone.

## Not checked

- Prices that are not catalogue entries: the Dueltrack (1986) engine care, boost refill and pit-crew prices.
- Classic p. 34 (grenade direction and distance); its table was compared in [scan-audit.md](scan-audit.md).
- What each entry does in play. The other audits in this folder and the procedure inventory cover that.
