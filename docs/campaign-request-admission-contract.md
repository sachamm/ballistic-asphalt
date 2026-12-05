# Native campaign requester eligibility candidate

The implementation and bounded actual-hook evidence are recorded in the
[verification record](campaign-request-admission-verification.md).

Prepare an unregistered, read-only native eligibility adapter for the existing
complete-request candidate. A trusted Foundry `createChatMessage` callback must
supply its authenticated third argument, `userId`. The adapter never obtains a
subject from message author, content, options, a request field or saved history.
No missing-subject fallback is allowed. An arbitrary caller can pass a valid ID;
this helper alone cannot prove hook provenance or turn client code into a server
authorization boundary. Actual-hook provenance needs separate native evidence.

This slice registers no hook, submits no message, opens no writer and changes no
Actor or User. It checks current eligibility against a genuine selected public
store. It does not establish administrative adoption, verified work, complete
transition legality, retained-ID equivalence, result retrieval permission, commit
authorization, deduplication after archival or durable recovery. Existing alpha
routes remain unchanged.

## Admission and native read set

Add asynchronous `admitPausedCampaignRequest(selection, incoming, hookUserId)`.
Require the genuine current v2 selector token through its existing checker; do
not accept v1 tokens, reconstructed records or another selected scope. Copy the
entire strict incoming request and bind the separate hook subject before the
first await using the existing request codec. Extra requester/author fields,
bound-envelope input, accessors and coercion remain errors. Compute the existing
domain-separated digest; never accept a supplied hash.

The hook subject must be a primitive bare sixteen-character User ID resolving to
the canonical root world User in the selected game's collection. Require a
supported integer role 1–4 and consistent native `isGM`; role zero refuses.
Pin that User reference and exact role, including supported-to-supported changes.
Do not require the requester to be connected/active: queue delay may outlive a
connection. The resolver's connected active-GM/paused/inactive-encounter requirements
remain supplied by the genuine selection checker.

Require exact world, namespace and physical storage User equality with the
selection. Require an entry for the requested canonical Driver Actor and exact
calendar equality. No Actor subset, calendar, namespace or storage fallback is
created. A current supported GM subject is permitted. Other subjects require
OWNER permission over the root Driver: use explicit subject ownership if present,
otherwise default, otherwise NONE. On a root document explicit INHERIT (-1) is
NONE rather than fallback to default. This matches installed v14.370
`Document.getUserLevel` / `testUserPermission`; parent/pack Actors are already
excluded by selection. Capture the complete strict ownership inputs through
selection, together with the separate subject reference/role even when default
ownership supplies permission and that subject has no ownership key.

The adapter does not compare original expected revisions to current revisions or
consume work. Matching retries retain original preconditions after preparation;
the verified transition must decide exact retained identity, current legality and
appropriate revision guards. An eligible stale or conflicting request can still
fail that transition. Eligibility must never return a prior result under an ID.

After digest completion, recapture the genuine selection and subject/permission
inputs. Require the original game, exact selected token, canonical subject
reference and exact role unchanged. Selection covers raw text, all selected
Actor/User relationships and ownership; the separate subject capture closes the
default-ownership gap. A missing or changed used dependency refuses without
issuing a token. Crypto rejection, including falsy values, must reject and issue
no token. Copying before await prevents caller mutation from changing the bytes.
There are no native writes or authority effects to reconcile on refusal.

## Private token and freshness

Return a deeply frozen `{binding, digest}` with no native document references.
Retain the actual object in a private WeakMap with original selection and native
subject capture. Add synchronous
`assertCampaignRequestAdmissionCurrent(admission, selection)`, requiring that
original token and exact original selection reference, then repeating selection
and subject checks. A clone, v1/v2 selection token, unrelated object, different
valid selection or an old token after a write refuses. Freshness does not consume
the token. A later matching native snapshot cannot prove that no intervening
change occurred; restored values/references may pass. It supplies no CAS/fence.

No writer accepts this token in this slice. A later guarded writer integration
must check eligibility after its own awaited planning/encoding and at relevant
post-write boundaries, retaining local uncertainty when an effect may exist.
Merely checking once before invoking today's declared-binding writer is insufficient.
Native callbacks in other tabs, direct owner edits and unsupported macros remain
outside this read-only token's control.

## Prepared verification

Freeze explicit/default ownership, supported GM subjects, missing/forged subject,
scope, strict input, token and held-digest expectations before source. Preserve
existing pure request/hash and selector/writer regressions. Held checks cover
subject removal/replacement, role changes, permission loss, selected text/context
changes, copied input and restored-value limitations. Observe zero mutations.
Independent reviewers approve contract/fixtures, source and native evidence
separately. Native evidence must distinguish a trusted callback argument from a
claimed author and must not register a production writer or silently enable the
candidate during this inspection-only slice.
