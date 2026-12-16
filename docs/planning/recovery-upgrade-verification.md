# Recovery and saved-data verification

This internal alpha exercise used isolated copies of a synthetic world on
Foundry 14.371, Windows and Chromium 159.0.8154.6. The GM and an ordinary
player with ownership used separate sessions on loopback. Keep one
responding GM. World settings and review notes can reach players.
Use standard Foundry permissions and keep secrets elsewhere.

## Decisions for the GM

1. Pause shared actions if movement or phase settlement is uncertain. Keep
   chat, the world and the original system together. Open **Recovery review**
   as the active GM. Compare the original command ID, phase, Actor and Token
   with the saved outcome. Check the pending queue and affected records.
2. Resolve discrepancies before acknowledging a hold. A public note and
   explicit confirmation clear only the reviewed hold. If the chat result
   is missing, reload and compare the last saved decision with the original
   command ID. Leave ambiguous cases paused. Earlier chat-only receipts
   require retained messages. No automatic repair or replay is enabled.
3. Use **Saved-data preflight** to identify loaded records and unfinished
   work. It always withholds migration approval. It cannot certify the raw
   database, reconstruct missing history, fully resolve Token deltas or
   inspect pack contents. Restore and verify an offline copy before any
   conversion. Never treat a clean-looking report as permission to migrate.

## Reproduction

The source was assembled from Git blobs on local task branches sharing
`7a07204c7c145ca8a4878fcd84fdb9a4aec9e4c7`. Every path was checked against
its expected object ID. No two tasks supplied different versions of one path.
The offline packaging commits below are isolated lab snapshots. They do not
represent merges or release tags. The manifest stayed at 0.1.1 with SHA-256
`45e665cee5a4952bea0fa3c585f65830b3df2ab703015e94d29fff18c47487dc`.

The [prior record](trusted-player-verification.md) identifies the original
branch inputs. Replace the plan input with `4fd27152c7008ff14bcc40fa2fb2144bab2096eb`
for this exercise. The first target changed four additional inputs.

| Task | First target |
| --- | --- |
| #33 | `6ebd7b0fdd79f8d2d39ffd581afb754b9411e56b` |
| #35 | `af07da78c8bae503a5c0ee550eda23a54fc33437` |
| #95 | `146a35ed3ddeb1ea61d4072153617536de88eae4` |
| #98 | `b3195e63655594ea0565fcb5790ec6110443a902` |

| Snapshot | Install SHA-256 | Source SHA-256 |
| --- | --- | --- |
| Baseline `248de5b50ebb513c41f1dfe8bd49ee1dc7407913` | `1b2ee698f6ad7ed10cf64270eade4b994abd690fdbe67aabc7e938987f488951` | `a0f937a2e43510b7044022231714648f1b03f44458650c4e3f08a19b51d74719` |
| First target `ec9b19963476a35e75b44a366471d95c5b664abf` | `568612d965d2c63fc9dea98eac53bc5831042d8d2d37bde60d1b8cb135f9993b` | `68357abdc5f5ac8e7f0a110e8a5c0f5b7ceff76425832b246440a8f83cc9321e` |
| Decision display `5040e486e09af6959d647cc464fed36458482747` | `d8c6298d30b00d660b4c4a3271590e7c4c2c206eac9efffcb8b9d41889bfa5fa` | `d17197b3188f1648735e337e71064803e4af5cf32ac5350bd9338e74a7ef4a50` |
| Final target `2e34ac42fb0dad753047189a828f93ec113050cd` | `2ce9dc8adffd18409a9b3b98b2dd231560308d0826d07fbdb84d2004b1d61308` | `ce0d14595c0548aadad1425e27b65a7825b7aef64645a800fd125ef6ef6270de` |

For the decision display change #95 to `1e70099017b08a18f5f330b61398489e17b2311d`
and #98 to `b1f56c7362868e749e7f099a6bfda7e04662dcdc`. For the final
target advance only #98 to `3bb8295e2e339e834a03b127d7cfc4c503d14351`.
All 151 entries in each target install and all 574 entries in each corresponding source
archive matched the identified files. The baseline counts were 145 and 560.

## Cold restore and change of build

The baseline and initial upgrade used development staging. The 140 and
146 installed files respectively matched the snapshots. The corresponding
archives include five additional notices and documentation files. Compare
every archive entry against its source. Keep generated files outside Git.

- Create the driver, vehicle, linked Token and owner. Start an encounter,
  reject an invalid move and compare the accepted move after reload on
  both clients. Cancel a later Token update after the Actor write. The
  Actor showed one spent unit, the Token stayed at its old position and
  the encounter still reported movement had not started.
- Record Actor systems and ownership, embedded items, active scene ID,
  selected Token fields, encounter state, eight message IDs, contents and
  statuses. Both clients agreed. The inventory SHA-256 was
  `af5fc771e04b5ac89aff08cfdf8a64755c6024ef776e066bb03773c66d54c811`.
  Stop the server. Verify every file in two separate 76-file world copies.
  Restore one under the baseline. Open the other under the first target.
  Both clients matched the recorded inventory in each case.
- Preflight found the active encounter, failed requests, legacy marker
  and absent new setting. The owner could not run the scan. The GM could
  inspect the legacy hold. Ending play failed before acknowledgment.
  Reviewing did not change the sampled gameplay values.
- Repeat the cancelled move under the first target. Delete just its
  synthetic chat record and confirm the hold still blocks ending play.
  Stop the server. Verify a separate copy of all 96 world files and start
  it with the first target ZIP. The scan found the pending setting and
  missing message. Retry, end and the player's review all failed.
- The first browser harness mistook an earlier completed review for the
  new response and closed the GM session too soon. Reopening showed the
  original hold cleared and the decision saved, with its chat request
  still running. This prompted a persistent decision display and a check
  for a newly created response on the next run.
- Cancel the encounter update during phase advance. Observe a failed
  command and a saved phase hold. Reload, confirm end remains blocked,
  acknowledge and compare gameplay values. The new review succeeded and
  the encounter closed. Revoking and restoring access to the driver also
  cleared the player's selection without disturbing the GM view.
- With the decision display build, restore the same 96-file fixture
  and wait for a new review request to complete. After reconnecting,
  the saved decision showed the original command ID, user and note.
  Under load the window stayed visible after submission. The follow-up
  suppresses forced refresh during submission and closing.
- Add an unlinked Token with a delta on an inactive scene, one world Item,
  an embedded Item and a Journal with one page. Reload and scan twice.
  Both reports agreed and flagged the unlinked Token for base comparison.
  Serialized Actors, Items, Journals, chat, scenes and world settings
  matched the values captured just before the scans.

- Repeat from a new copy of all 96 stopped-world files with the final ZIP.
  All 151 installed files matched. A forged player review failed. The
  active GM confirmed the move, the menu closed and the sampled gameplay
  values stayed unchanged. Reload both sessions and compare the saved
  decision with the missing message ID, GM and note. Repeating the phase
  failure drill also passed. The hold survived reload and stopped encounter
  closure until acknowledgment. No gameplay replay occurred.

## Separate recovery lab

The final combined suite passed 4,002 tests with zero skips. Installed
core checks, the external prose check and register reconciliation passed.
The comparison covered 59 simulated interruptions, 46 committed restarts
across five archives, three successive restarts in a single history and
two further restarts after conversion. These are synthetic cases.

Run `node scripts/compare-shadow-recovery.mjs --disk --sequence` in the
combined snapshot. Rehearse the three captured commands against a common
history. Retain the first completed single-command archive and its separate
witness, preview the conversion, check its approval and publish a fresh
sequence. Compare the receipt, run the other two commands with process
exits, verify the final values and compare all source bytes. No command
is executed to convert the completed archive. An unresolved source must
stay on its original version.

Independent local review found that a prepared record could fit the
storage limit while a later write exceeded it. The regression test now
confirms that admission checks all serialized steps, receipt growth and
the index before any write. A rejected oversized plan leaves the history
idle and usable. Review also extended tests for pending timed state,
older markers, losing both chat updates and keeping review counts current.
The final four implementation heads above received independent local
review. No high or medium findings remained in those reviews.

## Limits

These are internal snapshots with trusted synthetic records. The offline
converter does not change Foundry databases. It assumes a surviving
independent witness and a single writer. The alpha reserves movement
and phase advance. Other commands respect those holds but do not all
create their own. Direct document edits, simultaneous GM writers, delayed
server writes and data lost from both a world and its backup remain
outside this evidence. Keep the replacement coordinator disabled.
Supported-release artifacts, independent rules adjudication, human
sessions and NVDA observations remain outstanding. No release or live
campaign change follows from this test.
