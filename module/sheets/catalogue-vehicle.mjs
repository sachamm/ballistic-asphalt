// SPDX-License-Identifier: GPL-3.0-only
// The catalogue only passes keys and destinations across the Workshop boundary.
import {INSTALLABLE_PRESETS} from "../data/equipment.mjs";
import {presetAllowed,presetListLabel} from "../rules/publications.mjs";
import {worldPublications} from "../services/publications.mjs";
import {worldRuleset} from "../services/ruleset.mjs";
import {lowTechCampaignOn} from "../services/low-tech-campaign.mjs";
import {BlueprintDraft} from "./blueprint-draft.mjs";
import {classifyCatalogPreset,groupCatalogPresets} from "./view-models/catalog-categories.mjs";
import {buildVehicleSchematicVM,formatSpaceFraction} from "./view-models/vehicle-schematic-vm.mjs";

const primary=new Map();
for(const group of groupCatalogPresets(Object.entries(INSTALLABLE_PRESETS)))
  for(const {key} of group.entries)primary.set(key,group.primaryKey);

export function vehicleRequest(key,{destinationId="",hostItemId=""}={}) {
  const presetKey=primary.get(key),preset=INSTALLABLE_PRESETS[key];
  if(!presetKey||!presetAllowed(preset,worldPublications()))throw new Error(game.i18n.localize("BA.Catalogue.OnlyInDisabledBooks"));
  if(classifyCatalogPreset(preset,{key}).dedicatedCommand)throw new Error(game.i18n.localize("BA.Catalogue.Dedicated"));
  const destination=destinationId||(preset.type==="weapon"?"facing:"+(preset.system.mount??"front"):"interior");
  return {targetType:"vehicle",presetKey,variant:key===presetKey?"":key,hostItemId,destinationId:destination,options:{},label:presetListLabel(preset)};
}

// A disposable, read-only snapshot for View mode. Edit mode uses the editor's actual draft.
export function viewSnapshot(actor) {
  const source=doc=>doc.toObject?.()??doc;
  return new BlueprintDraft({vehicle:source(actor),items:Array.from(actor.items?.contents??actor.items??[],source),
    context:{save:false,ruleset:worldRuleset(),lowTech:lowTechCampaignOn()},publications:worldPublications()});
}

export function vehicleDestinations(draft) {
  const vm=buildVehicleSchematicVM({vehicle:{system:draft.system},items:draft.virtualItems,constructionResult:draft.validate()});
  return vm.pools.filter(pool=>pool.applicable).map(({destinationId,label})=>({value:destinationId,label}));
}

export function vehiclePreview(draft,request,t) {
  const {before,after}=draft.previewPreset(request);
  const delta=(field,format=n=>n.toLocaleString("en-US"))=>{
    const n=after[field]-before[field];
    return (n<0?"−":n>0?"+":"")+format(Math.abs(n));
  };
  return {text:t("BA.Catalogue.VehiclePreview",{name:INSTALLABLE_PRESETS[request.variant||request.presetKey].name,
    spaces:delta("usedSpaces",formatSpaceFraction),weight:delta("weight"),cost:delta("cost")}),tone:after.valid?"ok":"warn"};
}
