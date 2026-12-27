// SPDX-License-Identifier: GPL-3.0-only
// Classic (2014) p. 52, in our words: a wreck that has burned out is worth nothing. A vehicle destroyed by an exploding
// fire is marked `system.burnedOut` (the GM can set or clear the mark), and nothing can then be taken off it to store or
// sell, or repaired, loaded or fitted on it. Parts already in its parts inventory were not aboard, so they keep their normal price. Pure helpers only.
export const BURNED_WRECK="A burned-out wreck is worthless: nothing can be salvaged from it, repaired or refitted. The GM can clear its burned-out mark if it did not burn.";
// The refusal for one service operation (or "refit", any campaign purchase or refit), or "". Handing over a part from
// its parts inventory is the one service that does not touch the wreck.
export const burnedWreckRefusal=(system,operation)=>system?.burnedOut===true&&operation!=="transferStock"?BURNED_WRECK:"";
