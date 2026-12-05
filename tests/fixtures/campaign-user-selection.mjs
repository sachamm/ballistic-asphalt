// SPDX-License-Identifier: GPL-3.0-only
// Original preimplementation native read-policy expectations; no rule outcomes.
import {USER_STORE_CONTEXT,USER_STORE_INITIAL} from "./campaign-user-store.mjs";
const freeze=v=>{if(v&&typeof v==="object"){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
// Storage is distinct from the resolving GM so their roles/identity vary independently.
export const USER_SELECTION_INPUT=freeze({storageUserUuid:"User.QRSTUVWXYZabcd34",namespaceId:USER_STORE_CONTEXT.namespaceId});
export const USER_SELECTION_STORE=freeze({...USER_STORE_INITIAL,storageUserUuid:USER_SELECTION_INPUT.storageUserUuid});
const rebind=v=>v===USER_STORE_INITIAL.entries[0].actorUuid?"Actor.Z000000000000001":Array.isArray(v)?v.map(rebind):v&&typeof v==="object"?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,rebind(x)])):v;
export const USER_SELECTION_MULTI_STORE=freeze({...USER_SELECTION_STORE,entries:[...USER_SELECTION_STORE.entries,rebind(USER_SELECTION_STORE.entries[0])]});
export const USER_SELECTION_EMPTY_STORE=freeze({...USER_SELECTION_STORE,entries:[]});
export const USER_SELECTION_CASES=freeze([
  {case:"valid-no-canvas-selection",expected:"selected"},
  {case:"explicit-empty-store",expected:"selected"},
  {case:"same-controller-storage-user",expected:"selected"},
  {case:"non-gm-resolver",expected:"user-selection-controller"},
  {case:"different-active-gm",expected:"user-selection-controller"},
  {case:"noncanonical-controller-matching-id",expected:"user-selection-controller"},
  {case:"noncanonical-active-gm-matching-id",expected:"user-selection-controller"},
  {case:"game-not-ready",expected:"user-selection-context"},
  {case:"different-system",expected:"user-selection-context"},
  {case:"disconnected-socket",expected:"user-selection-context"},
  {case:"unpaused-world",expected:"user-selection-paused"},
  {case:"active-encounter",expected:"user-selection-paused"},
  {case:"encounter-state-missing",expected:"user-selection-paused"},
  {case:"malformed-encounter-active",expected:"user-selection-paused"},
  {case:"missing-storage-user",expected:"user-selection-unavailable"},
  {case:"non-gm-storage-user",expected:"user-selection-controller"},
  {case:"missing-store-flag",expected:"user-selection-unavailable"},
  {case:"embedded-storage-user-identity",expected:"user-selection-document"},
  {case:"missing-actor",expected:"user-selection-unavailable"},
  {case:"embedded-actor-identity",expected:"user-selection-document"},
  {case:"non-driver-actor",expected:"user-selection-actor"},
  {case:"missing-non-first-actor",expected:"user-selection-unavailable"},
  {case:"non-driver-non-first-actor",expected:"user-selection-actor"},
  {case:"unknown-actor-ownership-user",expected:"user-selection-ownership"},
  {case:"unsupported-actor-ownership-level",expected:"user-selection-ownership"},
  {case:"wrong-world-record",expected:"user-store-binding"},
  {case:"wrong-storage-record",expected:"user-store-binding"},
  {case:"wrong-namespace-record",expected:"user-store-binding"},
  {case:"duplicate-raw-version",expected:"user-store-canonical"},
  {case:"future-raw-version",expected:"user-store-version"},
  {case:"counterfeit-selection",expected:"user-selection-token"},
  {case:"unchanged-selection",expected:"selected"},
  {case:"changed-controller-after-selection",expected:"user-selection-stale"},
  {case:"changed-active-gm-after-selection",expected:"user-selection-stale"},
  {case:"changed-world-after-selection",expected:"user-selection-stale"},
  {case:"changed-system-after-selection",expected:"user-selection-stale"},
  {case:"disconnected-after-selection",expected:"user-selection-stale"},
  {case:"replaced-socket-after-selection",expected:"user-selection-stale"},
  {case:"changed-pause-after-selection",expected:"user-selection-stale"},
  {case:"changed-encounter-active-after-selection",expected:"user-selection-stale"},
  {case:"changed-storage-user-role-after-selection",expected:"user-selection-stale"},
  {case:"changed-flag-after-selection",expected:"user-selection-stale"},
  {case:"changed-actor-type-after-selection",expected:"user-selection-stale"},
  {case:"changed-actor-ownership-after-selection",expected:"user-selection-stale"},
  {case:"changed-owner-role-after-selection",expected:"user-selection-stale"},
  {case:"replaced-owner-user-after-selection",expected:"user-selection-stale"},
  {case:"replaced-canonical-user-after-selection",expected:"user-selection-stale"},
  {case:"replaced-canonical-actor-after-selection",expected:"user-selection-stale"},
  {case:"restored-dependency-before-recheck",expected:"selected"},
  {case:"unused-actor-system-change",expected:"selected"},
  {case:"unrelated-user-role-change",expected:"selected"}
]);
