// SPDX-License-Identifier: GPL-3.0-only
// Declared synthetic data prepared before the candidate schema. Not rule outcomes.
export const CAMPAIGN_BINDING_FIXTURE=Object.freeze({worldId:"ba-p0-lab",namespaceId:"original-campaign-namespace-a",actorUuid:"Actor.ABCDEFGHIJKLMN12"});
export const CAMPAIGN_SKILL_FIXTURE=Object.freeze([
  ["driving",0,0],["gunnery",0,7],["cyclist",-1,0],["handgunner",-1,0],
  ["mechanic",-1,0],["running",0,0],["climbing",0,0],["areaKnowledge",0,0],
  ["computerTech",-1,0],["fastTalk",-1,0],["luck",-1,0],["martialArts",-1,0],
  ["paramedic",-1,0],["security",-1,0],["streetwise",-1,0]
].map(Object.freeze));
export const CAMPAIGN_RESOURCE_FIXTURE=Object.freeze({fundsDollars:"0.25",general:10,availableMonths:120,prestige:5,clock:Object.freeze({turn:2,phase:3}),
  skills:Object.freeze(CAMPAIGN_SKILL_FIXTURE.map(([key,level])=>Object.freeze({key,level}))),
  skillPoints:Object.freeze(CAMPAIGN_SKILL_FIXTURE.map(([key,,points])=>Object.freeze({key,points})))
});
export const CAMPAIGN_STATE_FIXTURE=Object.freeze({version:1,kind:"campaign-state-candidate",definitionVersion:1,binding:CAMPAIGN_BINDING_FIXTURE,
  rules:Object.freeze({schemaVersion:1,profileId:"legacy-alpha",profileVersion:1,conformance:"unverified",equipmentVersion:0}),
  informationMode:"public",status:"paused",revision:0,resources:CAMPAIGN_RESOURCE_FIXTURE
});
