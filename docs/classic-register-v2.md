# Classic discovery register v2, revision 5

[Register](classic-register-v2.json) for #34, slice B. Run
`node scripts/check-classic-register.mjs` for the reconciliation and
`node --test tests/classic-register.test.mjs` for rejection cases.
The original worksheet, pilot and their validators remain independent.

## Schema and evidence boundary

The register overlays the v1 worksheet by stable candidate ID. Join each
facet's candidate IDs to the [worksheet](classic-procedures.json) for
printed/PDF locators, applicability and existing evidence. Join pilot facet
IDs to the [pilot](classic-unit-pilot.json) for the finer locator, disposition,
open questions and review scope. A facet has one proposed procedure owner,
multiple candidate links and outstanding variants. Each owner names its
prerequisites and interactions. Invert these edges to find consumers.
All proposals are pending. Catalogue checks are disabled. Unsupported claims
including aliases, exclusions, splits, supersession, joint contracts, completion
and signed precedence require a later schema with independent evidence.

The manifest pins edition observations, source and correction hashes, retrieval
and applicability. The working external ledger was hashed locally at discovery.
By default the checker reads repository metadata only and returns a null
ledger report. To cross-check the external ledger explicitly, run

```sh
node scripts/check-classic-register.mjs --ledger /path/to/coverage/ledger.json
```

This checks the ledger digest before parsing, verifies the selected publication
hash and complete PDF index, and compares every candidate, open obligation
and pilot facet against the printed mappings. It follows no reference paths.
A disagreement stops the check. Null mappings remain gaps, listed by ID and
PDF index. The pinned ledger has 18 recorded mappings and 46 null mappings.
All cited indices have mappings for 77 of 356 candidates, zero of four open
obligations and four of 17 pilot facets. Among the 342 candidates outside
the proposal, 272 lack at least one mapping. The 13 facets with mapping gaps
are a different set from the 13 without a proposal. For example, portable
use has a proposal and a mapping gap, while ramplate contact has recorded
mappings and no proposed owner. A recorded mapping is no evidence of page
completeness, numerical verification, filtering or source approval.

## Supplemental printed page check

From the external library's `coverage` directory, supply both files by path
to the checker in the worktree. For example, with `$coverage` set to that directory,

```powershell
node scripts/check-classic-register.mjs --ledger "$coverage/ledger.json" --footers "$coverage/34-footer-observations.json"
```

The separate `footers` report compares a second digest-pinned record against
the original ledger and all v1 locators. The PDF checksum matched the manifest.
Numeric footer text was checked visually against the rendered outer corners
of all 64 pages in PDF index order (external `34-footer-audit.png`, eight
columns, left to right). The checker reads only the metadata files. It cannot
authenticate or independently repeat the visual inspection.

Printed numbers 3 through 63 match their PDF indices. All 18 existing mappings
agree and 43 more have direct evidence. No number was verified for indices
1, 2 or 64. A separate check on 2026-12-24 read the PDF's own text
layer and found the same numbers on indices 3 through 63. No current candidate,
open obligation or pilot facet cites the other three
indices, so all 356, four and 17 respectively have matching locators in this
comparison. The ledger, discovery revision, conflicts and admission state
remain unchanged. The check establishes page numbering only.

The profile and equipment pins cover existing alpha definitions. Option enumeration,
complete allocation and oracle approval remain open.
The context comparison checks equality of supplied snapshots only. It neither
authenticates inputs nor supports conversion. Keep installed definitions,
options, rulings and profile fixed for comparisons.

Use `node scripts/check-classic-register.mjs --pins` to print current repository
input hashes. Normal invocation compares them with the stored pins and lists
moved files under `drift`. Hashes cover UTF-8 files with repository LF endings.
Several pinned files, such as the equipment definitions, change with ordinary
work, so drift alone does not fail the project checks. The structural checks
still run on the current files: source manifest, worksheet links, counts, pilot
references and conflicts. While anything has drifted, an evidence packet gets
`stale-inputs` and a nonzero exit. A new reviewed revision clears it.

Revision 2 records Sacha's curb ruling and pins the inputs as they stood on
2026-12-24. Since revision 1 the pinned equipment files, worksheet and pilot had
moved. Counts, owners and links are the same. Revision 1 stays in Git history
at `ece9572f` and was never on `main`.

Revision 3 follows the worksheet corrections from the
[page reread](classic-inventory.md#page-reread) of 2026-12-24 and refreshes the
pins. It also restores two open questions the curb ruling left unsettled, on
`terrain.high-curb-contact` and `handling.hazard-classification`. Counts, owners, links and variants match revision 2, which is on `main`
at `cc2850f`.

Revision 4 records Sacha's ruling of 2026-12-26 that handling recovers at the
beginning of a turn, and refreshes the pins. Counts, owners, links and variants
match revision 3, which is on `main` at `c430a27`.

Revision 5 follows wording changes and a licence scope note in the worksheet and
refreshes the pins.
Counts, owners, links and variants match revision 4, which is on `main` at
`a734ef9`.

Since revision 5 the worksheet has been sorted by ID and its fact lists moved to the
external library ([where they are](classic-inventory.md#where-the-facts-are-kept)).
Candidates, counts, owners and links are the same. The worksheet, pilot and
inventory page are reported as drift.

Revision identity hashes the parsed register serialized with JSON.stringify
in file key order. Preserve old revisions and pin a new reviewed revision for
changes, with an explicit diff of links, variants and scope. Recheck affected
consumers, adjacent boundary/failure pairs and higher-order interactions.
This integrity check supplies no signature.

## Reconciliation and comparison limits

The validator derives 64 PDF indices, nine matching corrections, 356 candidates,
16 partial mappings, four typed open obligations, eight pilot groups and 17 pilot
facets. Fourteen candidates have links in this slice. The other 342 remain
outside, and 13 pilot facets have no proposal here. Even linked candidates
remain incomplete. No denominator or playable percentage is available.

* Phase order and distance can identify comparison inputs. Keep equal-speed
  discretion, alternating increments, intermediate interpretations, reverse
  eligibility and stop history separate. Alpha observations cannot set expected
  results. A changed allowance reaches phase order through interaction and
  the contact chain through prerequisites. Interaction cycles are permitted.
* PDF 15 and 62 give different values for classic.curb-hazard. Sacha ruled on
  2026-12-24 that any curb is D3, once per phase, with no tire damage. The
  worksheet keeps both printed values and the ruling. It no longer blocks the
  four contact owners, whose contracts are still pending. An unresolved conflict
  would block its direct owners and everything downstream. Absence from this
  graph supplies no proof of independence.
* The [mass audit](mass-precision-audit.md) informs pilot.trip-mass-values
  and pilot.trip-mass-lifecycle. Preserve raw design, completed load, departure
  value and retained modifier independently. The [ordinary review](skill-advancement-contract-review.md)
  supports acquisition and improvement settlement only. The [stage review](mechanic-stage-contract-review.md)
  concerns four bounded transitions. Neither has a matching v1 pilot facet.
  Keep separate proposals for these two scopes. Creation, awards, use, campaign
  time and entitlement remain separate questions.
* Portable use retains the eligibility cross-reference. Refill has its own
  obligation. Neither follows from checking a catalogue value.

Further admission needs P0, source and referee review, signed contracts and
separate frozen publication, section, procedure and catalogue baselines.
No rules, runtime or installation changes are made here.

## PDF target revision 5

Sacha selected the existing 2014 PDF with its applicable corrections and
all documented options tracked separately. The [target](classic-pdf-target-v1.json)
pins the PDF, manifest, correction artifact, nine matching item IDs and unchanged
discovery revision. Both local source files matched their SHA-256 pins at
selection. The nine corrections are already present. No second application,
future revision or physical printing equivalence is implied. Revision 2 of the target
follows register revision 2 and drops the settled curb gate. Revisions 3
to 5 follow the register's own with no other change.

Run `node scripts/check-classic-register.mjs --target` to check repository
metadata and list each candidate's open applicability review. The command
does not load external originals. Nineteen worksheet records mention options
outside the general applicability field. Their links form 17 provisional
review groups because three references concern the same named option.
These groups are discovery leads. Some references may describe choices within
a procedure and some may contain multiple options. The other 337 candidates
lack a group and remain open, as do four unresolved obligations. The worksheet
does not establish a complete option list, defaults or exclusions. No option
is enabled by this selection. The runtime profile is unchanged.

The PDF target digest is part of every evidence subject. Earlier packets
without it cannot be reused. Source review, independent referee review and human and assistive technology
evidence remain open. Scope selection grants no approval.

## Evidence preflight

Run `node scripts/check-classic-register.mjs --evidence <packet.json>` with
an explicit external metadata packet. The command reads no linked artifacts.
The [synthetic tests](../tests/classic-evidence.test.mjs) show the version 1
shape. The only successful status is `metadata-only` with an empty admission
list. No real signatures, approvals or frozen totals are supplied.

* Use `evidenceScope(register, procedure)` to bind the complete register digest,
  revision, proposed owner and all of its facets, candidate links and variants.
  The checker reconciles repository inputs first. It rejects known conflict
  dependencies and operations relying on unchecked entries. Changes to any
  register input require a reviewed revision before this check can pass again.
* Supply a canonical author ID and distinct SHA-256 digests of the selected
  PDF edition record (the `printing` field), enumerated options, rendered source audit, dependency proof,
  contract, independently derived oracle, harness and scenario selection.
  The proof must address unresolved and unallocated work outside this graph.
  Scenarios must account for boundary pairs, failures and interactions.
* Name the source checker, rules and gaming reviewers and referee using
  canonical lowercase IDs distinct from the author. Each role supplies a
  separate signed record digest and the same subject from `evidenceDigest`.
  The subject covers version, scope, author, artifact digests and role-to-ID
  assignments in that order using UTF-8 JSON.stringify and SHA-256. Preserve
  nested key order. A change invalidates the previous subjects.

This check compares metadata only. A digest cannot prove the contents,
identity, actual independence, timing or authenticity of a review. Inspect
the originals and signed records independently before considering a future
admission schema. The discovery revision cannot resolve precedence, establish
printing equivalence, attest a complete procedure or accept coverage claims.

## Coverage and change review

Run these read-only reports from the repository root. Each invocation checks
the PDF target and source manifest before writing the report, and lists other
moved pins as drift without failing. No external inputs are needed. Keep the output outside Git.

```sh
node scripts/classic-coverage.mjs
node scripts/classic-coverage.mjs --markdown
node scripts/classic-coverage.mjs --all
node scripts/classic-coverage.mjs movement.phase-order movement.phase-distance movement.reverse-eligibility
node scripts/classic-coverage.mjs combat.phase-fire-declaration damage.record-resources
node scripts/classic-coverage.mjs character.temporary-effects
```

Use `--markdown` alone for a compact, whole-register report on standard output.
JSON includes the bounded review record and limits for each obligation.
The summary always covers the whole worksheet. Its section counts describe
discovery gaps. A partial mapping can also lack an owner. Missing evidence
counts refer to empty worksheet lists, and existing evidence keeps its
original limits. There are no frozen totals. The full view includes all
356 candidates, four obligations, 17 pilot facets, the proposed graph,
source conflict, correction IDs and unchecked catalogue entry. Named
queries select candidate and obligation rows in worksheet order. They
include the graph and facets reachable for recheck. Select additional
IDs explicitly to see their worksheet rows. Co-selection adds no edge.

* For movement, compare the two proposed facets on phase order. A change
  to distance reaches downstream consumers and also reaches phase order
  through interaction. Movement itself has no signed clearance. The curb
  ruling settles the reading on PDF 15 and 62 for the four contact owners.
* For simultaneous resolution, inspect the declaration's open option lead,
  questions and resource link. The worksheet supplies no proposed owner
  here. Keep the baseline separate from each eventual option run. Neither
  the trusted-player assumption nor an alpha result settles these questions.
* Each graph node lists its prerequisites, direct consumers and declared
  interactions. Impact starts at proposed owners, follows consumers, then
  reports additional reach through any bidirectional interaction and its
  consequences. Recheck the whole union. The 1,345 directed worksheet
  references remain untyped in both lookup directions. Review them and
  unknown dependencies separately. An empty result gives no independence
  guarantee. An obligation may identify affected candidates without
  acquiring their owners.
* The provisional option catalogue keeps enumeration, applicability and
  evidence open by group, with separate reviews for each candidate link.
  The 24 proposed facet variants are scoped by facet ID. They do not
  establish 24 options. All candidate and obligation option reviews stay
  open, including those without leads. Family targets are questions only.
  Catalogue operations retain separate checks.

Run `node --test tests/classic-coverage.test.mjs` for reconciliation and
rejection cases. The reports do not sign contracts or establish source,
independent oracle, workflow, human or NVDA acceptance.
