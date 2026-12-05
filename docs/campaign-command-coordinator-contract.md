# Checked Mechanic request coordinator candidate

Implementation and actual-archive observations are recorded in
[verification](campaign-command-coordinator-verification.md).

Task #8 links this bounded component to P2. Compose the existing verified native
selection, requester admission and guarded writer for one Mechanic-stage request.
Keep it unregistered: no native hook, menu, administrative adoption, new Actor
authority, mirror update, general queue or recovery path is activated. Public
User flags and trusted caller-supplied hook provenance retain their existing limits.

## One original request, two guarded transitions

Create a new coordinator only from a genuine current paused command-store selection.
Associate it with the existing physical writer session, so a fresh selection or
another factory call cannot create a second wrapper or reopen a closed session.
Follow the writer factory's existing opaque-alias policy: an already associated
original selection may retrieve that same coordinator after advancement. Retrieval
does not refresh its retained selection or reopen admission. A clone still refuses.
For a new wrapper around an existing writer, the supplied selection must also be
that writer's exact current opaque selection, checked by a private assertion-only
association. An independently reread equivalent selection refuses without closing
the healthy writer. The writer-returned advanced selection can initialize it.
An unknown/counterfeit writer cannot satisfy this check through supplied methods.
It retains its own current selection; callers cannot redirect it with later
choices. External use of the underlying writer can stale that retained selection;
the coordinator must refuse and close rather than silently reselect.

`resolve(request, hookUserId)` first registers one local in-flight lifetime before
calling any asynchronous admission/hash code. It admits/copies the complete
request with the supplied subject, performs guarded prepare, retains the returned
advanced selection, then commits using ONLY prepare's returned advanced admission.
Retain the original immutable binding, digest and client revisions throughout;
never rebuild intent with newer preconditions. Matching saved pending/settled
requests use the store's existing exact-match policy. A matching settled request
is a zero-write result; matching pending needs only its commit write. No implicit
retry, repeated selection or re-admission occurs within a resolve operation.

The wrapper stays busy through admission hashing, prepare acknowledgement and
commit completion, including the interval between writes. A second concurrent
resolve refuses before doing admission or persistence. Return the final writer
result unchanged only after verified commit (or its exact settled no-op). Expose
a frozen diagnostic snapshot of wrapper admission/busy plus the existing writer
snapshot; no extra status write or claimed historical authentication is added.

## Closure and bounded drain

`drain()` synchronously closes wrapper and underlying writer admission. Its
retained promise waits for both the entire registered resolve lifetime and the
writer's registered callbacks. Registration must precede even a reentrant drain
inside an admission digest implementation. Repeated drains cannot reset state.
Drained means only these known local promises settled; no cross-client/server
quiescence, durable closure, cancellation or fencing is established.
An admission digest can invoke and retain a reentrant drain promise. Awaiting
that drain from the same registered resolve would create a circular dependency;
such self-await is unsupported and is not a cancellation mechanism.

If closure is observed after admission or successful prepare, stop before the
next write. A prepare already in native/post-write verification may finish and
leave acknowledged pending data; do not commit it after closure. A commit whose
native callback already started may finish its verification and return the
confirmed settled result while admission remains closed. If closure occurs in
commit's pre-write hashing, leave the acknowledged pending record and refuse.
The same closure priority applies to a settled retry's commit hashing: without
an already-started commit callback, refuse after closure even if it would be a
zero-write settled no-op.

Any failure after successful prepare closes the wrapper and writer, including
falsy failures and a prepare no-op followed by failure. Native uncertainty also
closes through the existing writer. A stale retained selection closes. An initial
invalid request, unauthorized subject or crypto rejection before prepare can
leave admission open if selection and writer remain current/open; no callback
has started. Preserve the original rejection value without truthiness tests or
automatic normalization. No outcome labels a saved pending/settled effect as
confirmed absent. Inspection/reconciliation is a separate caller operation; the
coordinator does not inspect, retry, reinitialize, adopt or resume automatically.

A default-OWNER subject's role or same-role native reference can change during
initial admission hashing while the selected-store readset stays current. Pin
these separately: the original resolve refuses with `request-admission-stale`,
and the wrapper may stay open when its retained selection/writer remain current
and no successful prepare or native callback occurred for this resolve. A later
explicit resolve makes a new admission; it is never automatic resumption. This
zero-callback statement excludes changes by external writers.

## Prepared verification

Reuse independently checked full initial/pending/settled envelope texts, original
owner binding and digest. Freeze orchestration cases before implementation.
Cover healthy two writes; pending/settled retry; copied inputs; malformed/reused
identity; factory identity and stale selection; busy across every await; reentrant
admission drain; drain during admission, prepare native/post-hash, commit pre-hash,
native/post-hash; and cancellation, applied rejection, wrong reference, falsy
crypto and role/permission changes before/after the first native effect.

Tests must assert exact saved envelopes, native call counts, original binding and
revisions, closed/open/busy state, drain waiting and sticky uncertain IDs.
Native exact-archive replay must distinguish explicit temporary subject IDs from
the earlier authenticated-hook evidence, and native effects from deliberate fault
injections. Record both clients' saved text/reload and original-world cleanup.
Prepared policy/source/artifacts need independent engineering and semantic review;
required checks and Repository CI precede PR integration. No rules inventory,
profile, production command, durable recovery or human/AT gate closes here.

Initial source inspection identified the new-wrapper/existing-writer identity
edge before final implementation. Four separately prepared construction cases
pin stale old alias, equivalent reread, exact advanced token and counterfeit
writer behavior. These extend the original 39 lifecycle cases. The fixture's
explicit const aliases preserve its previously reviewed values while matching
the repository's static named-export check.
