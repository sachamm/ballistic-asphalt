# Native requester eligibility verification

The [prepared contract](campaign-request-admission-contract.md) and 65 policy
cases were committed at `1a670c2c03f69535e9f81bba10fe406ee85fb995` before
implementation. Independent engineering and semantic reviews approved 37 initial,
sixteen asynchronous and twelve freshness cases, then separately approved source
`b802b3ecea93e3dc54beff8d7dee5135afda1e24`. The reused complete request and
domain-separated digest were independently checked before source.

The unregistered service copies a strict incoming request, separately binds the
trusted caller's hook User ID, checks current canonical subject/role and root
Driver OWNER or GM permission, hashes the complete binding, then repeats native
checks. The genuine selector covers all selected relationships/ownership/text;
the additional subject capture detects default-owner User replacement or exact
role changes even without an explicit ownership key. Private-token freshness
requires the same original selection. Restored native values may pass; there is
no CAS or intervening-change proof.

Sixty-five new tests pass, bringing the full suite to 3,210. Independent review
also ran 290 related codec/selector/writer/eligibility tests and a separate
214-test subset. Required source checks pass six JSON / 286 JavaScript modules,
installed-core checks pass three templates and existing model/adapter checks,
and external-reference prose checks pass 430 files at the implementation commit.
No rule-source outcome or inventory allocation changes.

## Installed archive and native principal

The clean identified archive runs in isolated Foundry 14.370 / Node 24.22.3 /
Chromium 159.0.8154.6. All 126 installed files match, with 252 exact served
responses across the original role-4 active GM and role-1 owner clients. Two
temporary Users (GM storage and role-1 subject), two temporary Drivers and three
temporary messages provide synthetic data. The world stays paused; the original
active encounter is temporarily made inactive for selector admission, then restored.
No production hook or writer is registered.

Twelve programmatic cases cover default and explicit OWNER, a temporary default
owner, current GM, explicit NONE over default OWNER, root explicit INHERIT,
missing permission, GM without ownership, missing hook subject, wrong calendar,
an extra claimed requester field and selection refusal on the owner's client.
Thirteen ownership setup passes retain exact saved maps for both Drivers and
native `getUserLevel` / `testUserPermission` results. The setup uses the same
ForcedReplacement operator as installed core's ownership form, with normal hooks
enabled. Root explicit INHERIT is observed as NONE despite default OWNER.

A transient GM observer receives actual native `createChatMessage` callbacks,
without setting legacy command/status flags. The callback passes its third
argument to the eligibility service. These are the three actual outcomes:

| Message creation | Stored author | Callback User ID / bound subject |
| --- | --- | --- |
| Owner creates an ordinary message | Owner | Owner |
| GM creates a message authored as Owner | Owner | GM |
| Owner requests GM as author | Owner, normalized by core | Owner |

The second row directly distinguishes author from the initiating hook subject.
The third records creation, returned/stored author and callback identity
separately: a created message does not prove that its requested author persisted.
Every binding/digest is checked against independently computed Node bytes.
These observations describe this build and path; they do not establish arbitrary
caller provenance, historical authentication, private results or a server-side
authorization endpoint. Direct programmatic cases are not authenticated-hook cases.

## Held hashing, measurements and cleanup

Six held digest cases cover unchanged completion, caller mutation, permission
loss, temporary subject role change, raw selected text change and rejection with
numeric zero. Unchanged and caller-mutation cases retain original binding bytes.
The three changed native dependencies refuse `request-admission-stale`; falsy
crypto rejection issues no token. The role update also replaces the canonical
User reference in this native build. Unit tests separately isolate same-reference
supported role changes. Inactive/display-name changes remain deliberately unused.

There are 27 measured windows: twelve direct calls, three actual-hook eligibility
calls and two segments for each held case. Every window has zero observed
User/Actor mutation hooks and zero `modifyDocument` requests, unchanged measured
fixed flags and restored socket instrumentation. Three deliberate native
injections (Actor ownership, temporary User role, selected User flag) occur
between held capture/completion windows. Fixture setup/restoration and message
creation/deletion are outside those windows; this is not zero native activity.

Two paired reload states give four individual GM/owner observations of the public
records, not reconnects after every case. Final cleanup removes all temporary
documents and matches all twenty original comparison fields in both clients.
The Setting hash excludes only `modifiedTime` / `lastModifiedBy` of the identified
`ballistic-asphalt.encounter` row; every other Setting retains its full DTO.
Separate full encounter source comparison permits only those two bookkeeping
fields. The sole actual difference is `modifiedTime`,
`1796485755914` → `1796485848732`; `lastModifiedBy` is unchanged. All other
encounter fields, original User/Actor/Scene data and message ID sets match.

There are zero page errors. The transient hook is removed, observed hook jobs
joined, held crypto released/restored and socket descriptors restored before
reload. Failure cleanup independently joins hook jobs even if another held
operation rejects. Message IDs are retained immediately in the Node ledger and
in the observer's partial ledger. No original documents are deleted.

## Retained diagnostics and limits

Independent pre-execution review narrowed an overly broad Setting normalization,
strengthened partial message cleanup/hook-job joining and added exact native
ownership readbacks. Four unsuccessful harness runs are retained separately:

1. The initial reload cleared the browser fixture ledger. Extra User creation
   succeeded before its ledger access failed; no measured case ran. Initial
   cleanup detected that extra User. A guarded rescue deleted only the exact new
   User after checking original-ID exclusion, name, role and inactive state.
   `rescue.json` confirms all twenty normalized baseline fields in both clients.
   The workflow now initializes the partial ledger before awaiting creation.
2. The first ownership setup failed its exact saved-map assertion before any
   measured case. Both original baselines were restored. The harness switched
   to core's ownership replacement operator; final maps and permissions are
   explicitly checked rather than inferring setup from a refusal.
3. An assumed core rejection of requested GM authorship was false: creation
   returned a message. Fourteen read windows and two prior actual-hook cases
   had passed. Both baselines were restored, including all three created messages.
4. A subsequent assumption that the requested GM author persisted was also false.
   Fourteen windows had passed and cleanup restored both baselines. A focused
   disposable-message check showed returned/stored author and hook subject all
   Owner, with both message-ID baselines restored. The final full replay records
   requested and actual authors explicitly and verifies the normalization.

These corrections change test setup/expectations, not the reviewed product
source. Diagnostic creation/rescue and author normalization are not promoted to
unobserved server behavior. Eligibility remains separate from transition legality,
retained-ID equivalence, administrative adoption, writer admission, all-writer
routing, durable recovery, private storage and human/AT acceptance. The existing
declared-binding writer does not accept this token; checking once before calling
it would leave later asynchronous permission changes unguarded.

Artifacts remain outside Git in the reserved task runtime. Runtime ZIP SHA-256:
`d1f19b1b4efa7532e270dc0568bd7ba918eb14159e15b7f8bf911c542ee7904a`.
Matching source ZIP:
`b168974f40db85c4057050c972770a959ce591123b7c06e75352ed7cc1882e29`;
all 430 Git files / 452 archive entries match the commit.
`campaign-request-admission-b802b3e-results.json`:
`34d2a17981c6362d5873fc12a3bf6d5459c6033d758ce26980095744b91f8869`.
Its two executed harness hashes and five source/fixture/test hashes are retained
in the raw report. The seven-file final evidence copy has manifest SHA-256
`5020ff66b0016a0e8bdce6263e13f737d6b14f2eaed51aca7a344ad52b917262`.
The four diagnostic directories retain their raw reports and exact harness copies;
the setup diagnostic additionally retains the guarded rescue result. No release
or deployment is published.
