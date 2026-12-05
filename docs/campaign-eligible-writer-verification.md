# Eligibility-guarded writer verification

The [prepared contract](campaign-eligible-writer-contract.md) and 59 frozen cases
were committed at `23ca99a907961f1f79066d73a2d143514721def5` before source.
Independent engineering and semantic reviewers checked 38 writer and 21
advancement cases, complete original pending/settled texts and the independently
hashed owner binding. Review added same-role default-owner replacement during
post-write hashing, strict current ownership/Actor capture, and declared-prepare
to guarded-commit interoperability before implementation.

Source `ac4680fe3cadfeca1915101789926368c4c54ed0` adds guarded operations to
the existing unregistered session. Both paths share its busy, registry, drain and
closure state. Guarded operations check original eligibility at entry and after
awaited derivation/encoding, including no-ops. Native completion, strict current
subject/ownership capture, verified expected-text advancement and issuance of the
next eligibility token stay inside the registered callback. Original request bytes,
digest and client preconditions remain unchanged. Declared result shapes remain
compatible; old pre-prepare tokens cannot refresh the advanced session.

All 59 new behavioral tests pass and the full suite passes 3,269. Independent
engineering review ran 386 related tests; semantic review separately checked the
new and existing adapter/drain cases. Required source checks pass six JSON / 288
JavaScript modules, installed-core/model/template checks pass and external-reference
prose checks pass 434 files at the source commit. Existing selector/shared-drain
implementations are unchanged. No rule-source outcome or inventory count changes.

## Actual archive matrix

The identified clean ZIP runs in world `ba-p0-lab` in the reserved isolated
`complete-plan` runtime on Foundry 14.370 / Node 24.22.3 / Chromium 159.0.8154.6.
All 126 installed files and
252 served GM/owner responses match the archive. Fourteen temporary GM storage
Users supply independent scenarios, alongside one initial setup storage User,
one temporary role-1 requester and two temporary Drivers. Both Drivers have only
default OWNER ownership: exact saved maps and core permission results are checked.
The requester therefore has no explicit key in the selector's ownership User set.

The probe passes an explicit temporary requester ID. This is not an actual
production hook or proof of its origin; the earlier
[actual-hook identity evidence](campaign-request-admission-verification.md)
is separate. Original records/work come from prepared synthetic fixtures with
native identities/namespaces rebound and request digests independently recomputed
in Node. Declared work remains unverified historical input. No campaign authority,
production hook, administrative adoption or private workflow is activated.

| Scenario | Adapter calls | Observed result |
| --- | ---: | --- |
| Guarded prepare/commit and matching retries | 2 | Both acknowledged; pending/settled retries add zero calls |
| Declared prepare, fresh eligibility, guarded commit | 2 | Both acknowledged; old token refused; original preconditions retained |
| Native cancellation | 1 | Native return undefined; initial raw retained; uncertain/closed |
| Applied native result followed by synthetic rejection | 1 | Native fulfillment proved; pending raw retained; uncertain/closed |
| Synthetic wrong native reference after fulfillment | 1 | Same retained pending effect; uncertain/closed |
| Subject role changed immediately after native fulfillment | 1 | Refused before any post-write request hash; uncertain/closed |
| Subject role changed during pre-write encoding hash | 0 | One deliberate User update; closed with no callback/uncertainty |
| Drain during pre-write encoding hash | 0 | Closed before registration; no callback/uncertainty |
| Subject role changed during post-write hash | 1 | Pending raw retained; uncertain/closed |
| Same-role canonical subject replacement during post-write hash | 1 | Final role restored to one; changed reference still refused; uncertain/closed |
| Post-write crypto rejects with numeric zero | 1 | Original rejection retained; pending raw; uncertain/closed |
| Drain during post-write hash | 1 | `write-1` remains pending until release, then acknowledged/closed |
| Cloned eligibility token | 0 | Token refusal; otherwise current session stays open |
| Old eligibility after acknowledged preparation | 1 | Old-token commit adds zero calls; new current token remains valid |

Healthy and cross-mode workflows retain the exact full pending/settled texts and
original binding/digest. Guarded results carry current immutable admission tokens;
factory acquisition through the advanced selection returns the same session.
The cross-mode workflow admits the unchanged original request against the declared
prepare result's selection before guarded commit. The native checks do not reset
or reopen a failed session. Unit tests separately cover fresh-factory closure;
browser reloads create new module realms and do not prove durable closure.

The two encoding cases stop on the second request-domain digest before the first
adapter invocation, with no registered write ID. Immediate post-native subject
failure reaches zero post-write hashes. The three held post-write cases and
numeric-zero failure reach exactly one targeted first-operation post-write digest.
The healthy workflows' broader counters also include later retry/commit hashes;
they are not counts of post-write advancement hashes alone.

The same-role replacement uses two real temporary User updates (role 1→2→1).
The final canonical User reference differs despite the restored supported role,
so this directly exercises after-await identity comparison under default ownership.
Other native role changes also replace the User reference; unit tests separately
isolate same-reference role changes. Pre-write refusal prevents callback admission;
post-write refusal retains the intended effect and marks local uncertainty.

## Accounting, reloads and cleanup

Fourteen measured operations contain thirteen adapter calls: twelve native User
update requests and one cancellation. Five deliberate temporary-requester User
updates are injected: one immediately after fulfillment, one during encoding, one
during post-write hashing and two for same-role replacement. The measured total
is seventeen User update requests and seventeen pre-update hooks, classified by
exact storage/requester IDs. No measured Actor mutation occurs. Fixture setup,
initialization, role restoration and deletion are outside those operations.

There are 28 per-scenario paired before/after reload states plus one initial setup
state: 29 paired states / 58 individual GM/owner observations. Both clients agree
on exact saved text and requester role; each scenario's two Actor DTO arrays match
before and after. These reloads inspect retained state after completed operations,
not a real crash, delayed server write or controlled global restart.

All sixteen temporary Users and two Drivers are removed. Both final clients match
all twenty original comparison fields, including original User/Actor/Scene data
and message ID sets. The Setting hash excludes only encounter-row
`modifiedTime` / `lastModifiedBy`; every other Setting remains complete. Separate
full encounter comparison allows only those bookkeeping fields. The sole actual
difference is encounter `modifiedTime`, `1796485848732` → `1796487172014`;
`lastModifiedBy` and all other encounter fields match. The original active
encounter is restored; the world remains paused. Viewport is restored and there
are zero page errors.

Native update/preflight, crypto and socket descriptors are restored before every
reload; pending operations/drains are joined on failure cleanup. Partial fixture
ledgers are initialized before awaited creation after reload. Both independent
reviewers approved the prepared harness; their native completion assertions prove
cancellation/fulfilled-response boundaries before synthetic faults are classified.
The first full native matrix passed without an execution failure or product fix.

This remains a bounded local candidate. It supplies no authenticated production
caller, all-writer routing, trusted administrative history, global quiescence,
CAS/fencing, durable uncertainty across reload, archive deduplication or conversion.
The declared API remains an explicit trusted-caller limitation. Human/AT and
recovery UI acceptance are separate; no new interface is introduced here.

Artifacts remain outside Git in the reserved task runtime. Runtime ZIP SHA-256:
`4b7f4c114c3d3df073c7ab189516b7f4de679678ea6ae74cfdb91bd3924f143f`.
Corresponding source ZIP:
`14ffbc668aa51ff0e0cf6bd6d1e053afa38b07098af6c158174e4262e3f8ea7d`;
all 434 Git files / 456 archive entries match the identified commit.
`campaign-eligible-writer-ac4680f-results.json`:
`922ffbb4c262a3299fa4873e29c60eb164ab2efdd03396d1b37cbd10252efed6`.
The raw includes six source/fixture/test hashes and both executed harness hashes.
The six-file final evidence copy `eligible-writer-ac4680f-final` has manifest
SHA-256 `69782d7b41c590bace2c02c8d72cbf855fdcd5fb1bec05be4b4c15b0f56768c4`.
No release or deployment is published.
