# Live verification

Task: `foundry-verification`, using Foundry 14.370, port 30142, and a separate
UserData directory under this task's development runtime. The user explicitly
authorized reuse of the installed server's license on December 2, 2026. License
data stays in runtime/Config, outside Git and both archives. No campaign data
was copied. No new EULA acceptance was required.

## Initial archive: 0.1.0, source commit 8c97828

- Installed the actual root-manifest ZIP into the isolated system directory.
- License verification succeeded and the disposable world launched.
- Foundry hides systems without verified-build metadata from new-world creation.
  An original empty world fixture allowed testing before claiming verification.
- The system settings menu created two original cars, drivers, equipment and an arena.
- Vehicle sheets render; explicit command submission persists notes and resources.
- Changing speed to 5 mph produced a half-inch phase allowance. Preview and
  committed movement succeeded; the sheet persisted the spent allowance.
- A live shot consumed one ammunition unit through the GM command processor.

## Issues found and fixes

- A focused notes edit followed immediately by closing could be lost. Record
  sheets now await final submission before closing; lifecycle regression tests
  cover owner and observer behavior.
- Practice setup viewed the new arena only for the GM. It now activates the
  scene so joining players see the same tabletop.

- Foundry reordered bulk-created drivers, pairing the practice cars with the wrong
  named pilots. Assignment now matches pilot identity; a reordered-results test
  and a fresh live practice setup confirm the correction.
- Player resource inputs now use disabled controls during encounters, omitting
  GM-managed values from form submissions. Weapon flags use the same restriction.
  Encounter changes refresh open actor and equipment sheets. Live testing confirms
  these controls lock and unlock without reopening the equipment window.
- Light-theme error text now uses a darker red for contrast.

## 0.1.1 live results on Foundry 14.370

- The 0.1.0 to 0.1.1 server restart preserved notes, ammunition, speed and phase.
  The schemas remain additive; no destructive migration ran.
- Independent GM and player clients connected simultaneously through separate
  localhost hostnames. The player owned Amber and observed Slate. Observer inputs
  were disabled; owner notes saved immediately on closing and appeared for the GM.
- Driver and embedded weapon notes survived immediate close/reopen. Vehicle notes
  and ammunition survived a full browser reload and reconnect.
- Practice activation brought both users into the same arena. Fresh practice
  records paired Amber and Slate with their corresponding pilots.
- A player speed command at 5 mph produced a half-inch phase allowance. Committing
  half an inch updated movement on both clients through the active GM.
- Both clients declared attacks before phase end. Both armor values stayed at 20
  until the GM advanced the phase; queued damage then applied together and cleared.
- The duel continued through six turns until Slate's gun reached zero durability.
  Both guns had 14 shots left; Amber's gun retained 3 DP. An explicit +20 manual
  attack modifier accelerated hit coverage; attack and damage dice were real rolls.
  This tests the combat workflow, not unmodified hit probabilities.
- An over-budget designer submission failed with `Budget exceeded.` Returning to
  an unlimited budget allowed repair/refill and restored armor, tires and ammunition.
- An oil dispenser placed a visible road drawing and reduced ammunition to 24.
  A severe hazard at 100 mph produced a pending vault. The crash movement resolved,
  injured the driver, and a later start correctly rejected that incapacitated crew.
- After restoring disposable records, counters were placed in contact. A 30 mph
  head-on collision applied 2/2 damage and resulting speeds 15/0 mph. Front armor
  became 18. Counter positioning and conforming movement remain GM responsibilities.
- Dark and light sheets were visually inspected at 1280×900. Fields and section
  labels remain readable; tab focus reaches the next action; scrolling reaches notes
  and equipment. This is a focused review, not a full screen-reader audit.
- Client logs contained only the expected validation errors from deliberate invalid
  actions, with no unexpected system errors during this test sequence.

Thirty automated tests, source/import checks, installed-core model/template checks
and the external-reference prose scan pass. These live results support declaring
`compatibility.verified` as `14.370`; other builds are not claimed as tested.

Final candidate ZIP installation and ordinary world creation are recorded with
the archive's commit and checksums in the isolated runtime verification evidence.
No public release is published by this work. Advanced maneuvers, edition variants
and exhaustive combinations of weapons/hazards remain outside this focused test.
