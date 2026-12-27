// SPDX-License-Identifier: GPL-3.0-only
// Pure Workshop access policy evaluation (spec §4.3, Sacha 2026-12-27 ruling, #841).
// Worlds default to "theatre-of-mind", allowing players to repair and refit owned vehicles between encounters without
// per-vehicle GM unlock. An active encounter always locks all Workshop edits under both policies.

export const WORKSHOP_POLICY_SETTING="workshopPolicy";
export const WORKSHOP_POLICY_DEFAULT="theatre-of-mind";
export const WORKSHOP_POLICIES=Object.freeze(["theatre-of-mind","campaign-locked"]);
export const WORKSHOP_POLICY_CHOICES=Object.freeze({
  "theatre-of-mind":"Theatre of the mind (players may refit owned vehicles between encounters)",
  "campaign-locked":"Campaign-locked (GM unlocks each built vehicle)"
});

export const WORKSHOP_LOCKED_ENCOUNTER="Update the design between encounters.";
export const WORKSHOP_LOCKED_CAMPAIGN="Workshop edits are locked after the first build under the campaign-locked policy until the GM unlocks this vehicle.";
export const WORKSHOP_REQUIRES_OWNERSHIP="Requires edit access to this vehicle.";

function normalizePolicy(policy) {
  if(policy===undefined)return WORKSHOP_POLICY_DEFAULT;
  return policy==="theatre-of-mind"?"theatre-of-mind":"campaign-locked";
}

function isGmRole(role) {
  if(typeof role==="number")return Number.isFinite(role)&&role>=3;
  if(typeof role==="string")return ["gm","gamemaster","assistant"].includes(role.trim().toLowerCase());
  if(role&&typeof role==="object")return role.isGM===true;
  return false;
}

function isOwnerAccess(ownership) {
  if(typeof ownership==="number")return Number.isFinite(ownership)&&ownership>=3;
  if(typeof ownership==="string")return ownership.trim().toLowerCase()==="owner";
  return false;
}

export function effectiveWorkshopAccess({policy=WORKSHOP_POLICY_DEFAULT,initialized=false,encounterActive=false,role=null,ownership=null,workshopOpenFlag=false}={}) {
  const effectivePolicy=normalizePolicy(policy);
  const built=initialized===true;
  const active=encounterActive===true;
  const gm=isGmRole(role);
  const owner=isOwnerAccess(ownership);
  const unlockedByFlag=workshopOpenFlag===true;

  if(active) {
    return {
      allowed:false,
      policy:effectivePolicy,
      mode:"locked-encounter",
      canResetBuild:false,
      canEditStructure:false,
      canEditService:false,
      canToggleWorkshopLock:false,
      originalConstructionLocked:built&&!gm,
      unlockedByFlag,
      reason:WORKSHOP_LOCKED_ENCOUNTER
    };
  }
  if(gm) {
    return {
      allowed:true,
      policy:effectivePolicy,
      mode:"gm",
      canResetBuild:true,
      canEditStructure:true,
      canEditService:true,
      canToggleWorkshopLock:true,
      originalConstructionLocked:false,
      unlockedByFlag,
      reason:null
    };
  }
  if(!owner) {
    return {
      allowed:false,
      policy:effectivePolicy,
      mode:"no-ownership",
      canResetBuild:false,
      canEditStructure:false,
      canEditService:false,
      canToggleWorkshopLock:false,
      originalConstructionLocked:built,
      unlockedByFlag,
      reason:WORKSHOP_REQUIRES_OWNERSHIP
    };
  }
  if(!built) {
    return {
      allowed:true,
      policy:effectivePolicy,
      mode:"draft",
      canResetBuild:false,
      canEditStructure:true,
      canEditService:false,
      canToggleWorkshopLock:false,
      originalConstructionLocked:false,
      unlockedByFlag,
      reason:null
    };
  }
  if(effectivePolicy==="theatre-of-mind"||unlockedByFlag) {
    return {
      allowed:true,
      policy:effectivePolicy,
      mode:effectivePolicy==="theatre-of-mind"?"theatre-of-mind":"gm-unlocked",
      canResetBuild:false,
      canEditStructure:false,
      canEditService:false,
      canToggleWorkshopLock:false,
      originalConstructionLocked:true,
      unlockedByFlag,
      reason:null
    };
  }
  return {
    allowed:false,
    policy:effectivePolicy,
    mode:"campaign-locked",
    canResetBuild:false,
    canEditStructure:false,
    canEditService:false,
    canToggleWorkshopLock:false,
    originalConstructionLocked:true,
    unlockedByFlag:false,
    reason:WORKSHOP_LOCKED_CAMPAIGN
  };
}
