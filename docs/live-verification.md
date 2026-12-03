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

Version 0.1.1 is the candidate for retesting. Multiplayer ownership, observer
restrictions, reconnects, a full duel, final archive installation and accessibility
review remain in progress. No verified compatibility build is claimed yet.
