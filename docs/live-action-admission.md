# Live movement and attack admission checkpoints

Movement and vehicle attacks retain an encounter snapshot while asynchronous
preparation resolves documents. Application admission now rechecks current primary
GM authority, the current authenticated requester and vehicle ownership, canonical
Actor/source Token identity, current Token ownership and supported source/crew/
equipment/participant metadata. It compares the complete live encounter JSON to
the captured snapshot, including pending damage and movement state, not only the
phase key. Any difference, including property ordering, conservatively rejects
and asks the requester to refresh. The command refuses differences observed at
these checkpoints; later overwrite races remain open.
Legacy requests with no explicit source Token select once; a private payload pins
that UUID through both preparations and execution without changing the caller's
payload. Later active-Token ordering cannot switch the admitted source.

Checks run after early read-only preparation before handling refresh, immediately
after refresh, and after post-refresh preparation. Movement then invokes its
first Actor update directly. Attack firing still performs asynchronous work, so
a command-local callback checks again immediately before its first aimed roll,
dropped-field creation or unaimed no-solution ammunition update. The callback
marks the volley started only after a successful check; it does not compare the
original encounter again for later shots whose own effects can change pending
damage. If the command's first effect targets an Actor, it also checks supported
metadata on that actual target graph before rolling. After a drop or no-solution
member starts the volley, later target callbacks are intentionally no-ops.
Scheduled automatic fire is outside this increment.

A rejection before refresh performs no gameplay write or die roll. A rejection
after refresh can retain that derived handling write and external changes. These
are local observations before calling public APIs, not an atomic conditional
write, full game-input fingerprint, mid-volley fence, rollback or durable command
recovery. Changes after the first effect, target/general input drift between
preparation and execution, other commands, deletion/permission races inside
Foundry persistence and a GM handoff with outstanding writes remain unresolved.
No combat rule or Classic procedure is newly certified by these checkpoints.
