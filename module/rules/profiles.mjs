// SPDX-License-Identifier: GPL-3.0-only
// Preserve the alpha's values without claiming complete Classic conformance.
import {DEFAULT_RULESET,resolveRuleset} from "./ruleset.mjs";
export const COMMAND_VERSION=1;
export function legacyRules() {
  return {schemaVersion:1,profileId:"legacy-alpha",profileVersion:1,conformance:"unverified",equipmentVersion:0};
}
export function validateRulesContext(value=legacyRules()) {
  if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Invalid rules metadata; preserve/export the record for GM review.");
  const context={...legacyRules(),...value};
  if(context.schemaVersion!==1)throw new Error("Unsupported saved schema version; preserve/export this record before conversion.");
  if(context.profileId!=="legacy-alpha"||context.profileVersion!==1)throw new Error("Unsupported rules profile/version; explicit conversion and checked source semantics are required.");
  if(context.conformance!=="unverified")throw new Error("This alpha record cannot claim certified rules conformance.");
  if(context.equipmentVersion!==0)throw new Error("Unsupported equipment definition version; retain the installed values for explicit conversion.");
  const known=Object.keys(legacyRules());
  if(Object.keys(context).some(key=>!known.includes(key)))throw new Error("Unknown rules metadata; do not normalize away newer semantics.");
  return context;
}
export function encounterRules(records,{options={},ruleset=DEFAULT_RULESET}={}) {
  if(!options||typeof options!=="object"||Array.isArray(options)||Object.keys(options).length)throw new Error("No optional-rule contract is certified in the legacy profile.");
  for(const record of records)validateRulesContext(record.rules);
  return {...legacyRules(),options:{},informationMode:"public",ruleset:resolveRuleset(ruleset)};
}
export function validateEncounterRules(value) {
  if(value===undefined)return {...legacyRules(),options:{},informationMode:"public",ruleset:DEFAULT_RULESET};
  if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Invalid saved encounter profile; GM review is required.");
  const {options,informationMode,ruleset,...rules}=value;
  validateRulesContext(rules);
  if(informationMode!=="public")throw new Error("Private-information resolution is unavailable until its storage boundary is verified.");
  return encounterRules([],{options,ruleset});
}
export function encounterRuleset(state,fallback=DEFAULT_RULESET) {
  const stored=state?.rules?.ruleset;
  if(stored===undefined||stored===null||stored==="")return resolveRuleset(fallback);
  return resolveRuleset(stored);
}
export function validateCommandVersion(version=COMMAND_VERSION) {
  if(version!==COMMAND_VERSION)throw new Error("Unsupported command version; refresh or export the pending request for GM review.");
}
