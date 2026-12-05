# Read-only campaign record review

This UI slice exposes loaded declared campaign records for GM inspection.
It does not initialize storage, adopt authority, submit commands, settle intent,
retry writes, resume admission or declare recovery complete. The existing alpha
Actor workflow remains active. Public User flags supply no secrecy guarantee.

## Explicit reading and retained text

Add a restricted settings menu named Campaign record review. Every render and
action independently requires the canonical loaded current GM User, supported
role 3/4, correct system/world and a connected loaded game. Reading is available
without an active-GM or inactive-encounter prerequisite: inspection must remain
available when production admission would refuse. No writer module is imported.

The GM explicitly chooses a canonical storage GM User and enters its declared
namespace, then presses Review saved record. Do not preselect a User, infer a
namespace from untrusted text or silently choose another record. A missing flag
explains absence without creating it. No valid text is rewritten or normalized.

Retain the exact primitive flag string read by that review, including unsupported,
empty, malformed, noncanonical and over-limit strings. Show at most 4,096 raw
characters with an explicit truncation notice. Download reviewed record saves the
complete captured string as UTF-8 text/plain with transparent line endings and
no added BOM. CRLF, an existing BOM and non-ASCII characters round-trip. If the
string contains an unpaired UTF-16 surrogate, ordinary UTF-8 would replace it:
instead download a JSON string (application/json, .json), whose parsed value is
exactly the captured string, and explain that preservation format. Do not split
a valid surrogate pair at the raw-preview boundary. Download never rereads a
different record or exports a whole User document. Missing/nonstring values have
no text download and remain untouched. Explain the nonstring boundary without
coercion or manufacturing a replacement value.

Decode supported text only against the explicit current-world/User/namespace
binding. Unsupported data keeps a readable explanation and its captured text
export. A decoded root shows its recorded revision, declared public/paused mode,
Actor identities, exact dollar text and saved resource/work/receipt information.
Identify missing/non-driver Actors without dropping their retained entries.
Label work as declared and pending intent as awaiting settlement, not verified
work, credited money, successful execution or permission to replay. No current
Actor gameplay field is treated as the authority for this candidate record.

## Interaction and accessibility

Use a heading, native labelled select/text input/buttons, ordinary readable values,
per-Actor headings and optional raw-text disclosure. Keep exact dollars as text;
use no color-only state. The result explains that it reflects the loaded record
when reviewed and that changes require another explicit review. Incoming document
events do not automatically rerender this window or replace its input drafts.
Changing either choice clears the old review/export. Every Review attempt clears
the prior review/export first, including missing/nontext/throwing reads and access
refusal. Captured download remains available after external storage change or
deletion until a choice change or another Review, subject to the current GM/context
guard on every download. It exports an identified snapshot, not current storage.
Missing/malformed choices receive persistent field-associated errors and
`aria-invalid`; focus the first invalid control. Keep the complete entered
namespace, including overlong text, and refuse invalid input instead of truncating
it into a valid prefix. Use the format-neutral Download reviewed record label
with associated .txt/.json preservation help. A completed review announces
one result and focuses its result heading, including missing/unsupported records.
Unsupported content must be
escaped throughout the DOM, including User/Actor names and raw text.
Reading is synchronous; guard asynchronous render/action completion with local
generations. Choice changes, a newer Review, close or current-GM loss must prevent
an older completion from restoring an obsolete result/export or stealing focus.
Even without a choice change, preserve any newer focus on another connected
control while rendering waits. Result-heading focus is conditional on the Review
action still owning focus, or there being no newer connected focus target.
Retain an unavailable storage selection explicitly in the select after its User
is deleted/demoted; rerendering must not silently choose the blank option and
discard an otherwise downloadable snapshot. Handle context/render failures in
the Review action by clearing its captured export and showing a refusal. Keep
the established live-status node outside replaced template parts; deduplicate
routine typing messages so every keystroke does not repeat the same mutation.

Major controls aim for 44 CSS pixels, visible focus in both themes, wrapped long
identities, 320 CSS-pixel ordinary-control reflow, 200% text zoom and text-spacing
overrides. Use existing system colors/controls where their measured contrast
applies; measure this screen in both themes rather than inheriting a whole-screen
accessibility claim. Test keyboard selection, review, raw disclosure and download,
draft preservation under unrelated native updates, missing records, unknown text
and exact local download bytes. No assistive-technology or human results are
claimed without those users actually participating.

## Prepared cases

Freeze read/refusal/raw-preservation and projection expectations before code.
Verify every supported read and refusal causes zero native document hooks and
modifyDocument requests. Native testing uses only temporary records in the task
runtime, checks both GM and owner delivery, records exact archive identities and
restores the original context. UI access restriction is separate from public
underlying delivery. An inspector's zero writes does not establish a write barrier,
quiescence or a safe authority transfer.

## Source implementation and native verification

The registered settings menu uses `module/sheets/campaign-review.mjs` and the
read-only `module/services/campaign-review.mjs`. Forty-four adapter tests and
twenty-six UI lifecycle tests pass; the full suite passes 2,717. The frozen
fixture has forty-two read cases and twenty-four UI obligations, including five
lifecycle/announcement obligations added during independent source review.
The tests do not supply native keyboard, layout, download-byte or AT acceptance.
Installed-core validation now compiles all three templates and checks escaping.
Initial native palette measurements found inherited read-only textarea text at
4.09:1 and weak unfocused dark field boundaries. The screen now explicitly uses
the existing button foreground/background/edge palette for its three fields;
the final native record verifies that palette under its exact archive.
Expanding native focus checks to the raw textarea also exposed a two-pixel
label gap under its six-pixel ring. Its label/textarea now use the same explicit
eight-pixel grid gap as the choice controls; the final archive rechecks this in
all sixteen measured layout cells.
Expanded text sampling also found pale inherited definition-list labels/values
in the light app theme. Scoped `dl`/`dt`/`dd` color inheritance now follows this
screen's readable body color instead of those core element overrides.
The [native verification record](campaign-review-verification.md) retains the
passing archive, measured scope, diagnostic artifacts and remaining acceptance gates.
