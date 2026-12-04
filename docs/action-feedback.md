# Last gameplay request feedback

This bounded UI contract tracks the last gameplay request initiated from an open
record sheet. It adds persistent text across sheet renders, not durable command
recovery, receipt discovery after reconnect or a cancellation/retry protocol.
Existing gameplay admission, randomness, writes, authority and timing remain the
responsibility of the command service.

The panel distinguishes saving record changes, creating a request, the returned
report's pending/running/complete/failed/blocked status, and an unavailable or
unsupported report. A local pre-request rejection says the gameplay request was
not sent; record changes may already have been saved. Once request creation starts,
an exception means submission is unconfirmed. A failed/blocked report may follow
partial effects. None of these states offers an automatic retry or claims zero
mutations. Completion means the report is marked complete, not that every delayed
effect has occurred. Attack feedback retains phase-end damage timing.

Only the exact returned ChatMessage identity is tracked. Revalidate its author,
command version, actor, action and current content visibility before reading its
status or opening its report. Use the existing core ChatMessage popout; do not
copy rich report content or hidden error details into the sheet. A missing,
deleted, mismatched or inaccessible report becomes unavailable rather than
complete. Read the current collection document after creation to handle a report
that advances before the create promise returns. Older requests cannot replace a
newer request's panel. Their processing is not canceled.

The polite live status remains in a fixed, labeled panel. Repeated renders must
not repeat an unchanged announcement or steal action focus/scroll. Hook bindings
must be unique and removed on close, including failed-close reattachment. Closing
the sheet does not cancel an accepted request or an already-started save/submission
flow. Reopening starts a new local panel;
existing reports remain in Chat. This is explicit session feedback, not P2 proof.

Verification must cover local/creation failures, real pending/running/terminal
statuses, advanced-before-return and older-versus-newer races, malformed identity,
permission loss, deletion, repeated renders, report opening and close cleanup.
Native package checks must include GM/owner keyboard actions, phase-end attack
wording, synchronized renders and narrow/zoom cases. Automated/browser evidence
does not replace human or assistive-technology rounds.

See [the recorded verification](action-feedback-verification.md) for the corrected
identified archive, actual observations, failed candidates and remaining gates.
