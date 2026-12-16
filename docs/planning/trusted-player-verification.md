# Trusted-player verification

A local development snapshot combined eight branches based on `7a07204`.
The test read each changed file from its committed Git object and checked
all 559 files against the expected blob IDs. The source branches remain
separate. This run used the development staging script on a fresh disposable
world, with no publication, upgrade or changes to an existing world.

| Area | Local commit |
| --- | --- |
| Plan | `6b64e7dd25f7832852f3eac911f76cc449919dbc` |
| Sheets and baseline | `af0bcfe60c9925e2aa80cf6aec0d32d01bf41ad0` |
| Register | `34a6319bd8f79516e0cb62d739d66590d30c76b5` |
| Handoff experiment | `4dea78f7ec687e8b8d33158b026ef62e9d35d50a` |
| Comparison | `42ff9b3485e63354ea45b20984f2b089a33455a4` |
| Practice | `c2f382dc6d1c730de1a463974f324db622e2e9b4` |
| Timing | `d77e86881413830bbb76bf1d4c8e4b540d79ea63` |
| Movement | `67944cd08740e70dc1fa860c5dc876577bfb14dd` |

## Checks

The combined Node suite passed 3,964 tests with no skips. The source check,
installed-core tests and external page-metadata reconciliation passed.
The comparison ran 59 simulated interruptions and 46 committed restarts
across five archives. These counts cover synthetic tests. They do not
establish general recovery after lost writes or a source-conformance score.

All 140 staged system files matched the verified snapshot byte for byte.
The test used Foundry 14.371 on Windows with headless Chromium 159.0.8154.6
on loopback. It does not change the manifest version claim. Use synthetic
accounts and records for these tests. Leave shared chat history intact.

## GM and owner drill

1. Open the GM practice menu. The trusted-group notice was present and the
   creation button referenced it as its accessible description.
2. Start with a linked counter at (600, 800), facing north on a 100 px grid
   with 15 feet per square. The two-inch request failed without changing
   the sampled state. A one-inch request saved (600, 700), one unit spent
   and a 21-point trace. Both clients agreed with the prediction on reload.
3. Start another encounter. Cancel one Token update through a test hook
   after the Actor update. The saved allowance was spent, the counter
   remained at (600, 700) and the movement flag stayed false. Both clients
   reported failure and retained the partial state on reload.
4. Attempt movement again, phase advance and encounter end. Each was refused.
   The player lacked review controls and a direct player acknowledgment
   request failed. Open the GM chat sidebar and locate the original entry.
   In this synthetic case the GM deliberately accepted the spent move, entered
   a public reason and acknowledged it. Both clients retained that decision
   on reload. No action was replayed. Ending the encounter then succeeded.

The guard is scoped to retained marked chat commands in the current phase.
It cannot restore documents, undo a change or protect against deleting the
underlying messages. If the outcome is unclear, stop and reconcile the world
before acknowledging anything. Acknowledgment alone cannot fix a discrepancy.

## Change access with the sheet open

Keep the player's ownership of the vehicle. Select its driver while the player
has access to both records. Revoke the player's access to the driver while the
vehicle sheet stays open. The driver's name and document ID disappeared from
the player's sheet and the selector cleared. The GM retained the name.
Granting observer access restored the name without silently reselecting it.
The test checked rendered sheet content and controls. A browser may still
have received the underlying record.

The first combined test uncovered a setup issue when the chat sidebar was
collapsed. The GM review button was outside the viewport. Opening chat first
allowed the normal click to complete. The final test followed that path.

## Manual GM handoff experiment

A Node harness used the experimental manual handoff adapter with snapshots
of real Foundry documents. Browser sessions submitted updates through the
native document API. The harness refreshed its view after each write. It
kept the expected record outside the world. No experiment module was added
to the install.

1. Create two public synthetic Actors and a dedicated Journal. Start the
   fixture after the first Actor update in a three-step A, B, A sequence,
   before its checkpoint. Await all setup writes, close the writer ledger
   and disconnect the first GM. Sign in as a separate GM. Reload, verify
   the first user is inactive and compare the expected record to the saved
   Journal, Actor values and receipts before approving anything.
2. The first inspection stopped at the ownership check. The new Journal
   granted the creator Owner access even with Observer as the default.
   The adapter refuses any explicit ownership above Observer. This avoids
   leaving write access behind after a GM role change.
3. Repeat with a new disposable Journal. Set both the default and the
   creator's explicit entry to Observer at creation. The GM role still
   allowed the native updates. Inspection found one acknowledged effect.
   After explicit approval, only Actors B and A were updated, in that order.
   The other four updates saved journal progress. Reusing the approval
   failed. After reloading the second GM and reconnecting the player, both
   saw the expected final values, receipts and journal. The player lacked
   permission to update that journal.

The harness supplied a known writer list, confirmed exclusion and independent
evidence. A closed browser and an inactive flag alone cannot prove that a late
server request is impossible. This is a single controlled handoff experiment.
Automatic takeover, a general durable command journal, migration and distributed
concurrency protection remain outside this result.
