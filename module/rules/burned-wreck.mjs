// SPDX-License-Identifier: GPL-3.0-only
// Classic (2014) p. 52, in our words: a wreck that has burned out is worth nothing. A vehicle destroyed by an exploding
// fire is marked `system.burnedOut` (the GM can set or clear the mark), and nothing can then be taken off it to store or
// sell. Parts already in its parts inventory were not aboard, so they keep their normal price. Pure helpers only.
export const BURNED_WRECK="A burned-out wreck is worthless: nothing can be salvaged from it or refitted on it. The GM can clear its burned-out mark if it did not burn.";
// The services that take a part, a tire or armor off the vehicle and keep it.
export const TAKE_OFF_OPERATIONS=Object.freeze(["salvage","salvageTire","removeSidecar","removeArmor","salvageMetalPlate","replaceDisposable"]);
// The refusal for one service operation (or "refit", any campaign purchase or refit), or "".
export const burnedWreckRefusal=(system,operation)=>system?.burnedOut===true&&(operation==="refit"||TAKE_OFF_OPERATIONS.includes(operation))?BURNED_WRECK:"";
