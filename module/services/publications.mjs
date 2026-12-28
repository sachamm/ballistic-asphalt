// SPDX-License-Identifier: GPL-3.0-only
// World settings that allow or hide each optional publication (#27).
import {OPTIONAL_PUBLICATIONS,PUBLICATIONS,allowedFamilies,allowedPublications,publicationSettingKey} from "../rules/publications.mjs";
import {worldRuleset} from "./ruleset.mjs";
const ID="ballistic-asphalt";

// One GM-only checkbox per optional publication, off until the GM allows it.
export function registerPublicationSettings(onChange) {
  for(const id of OPTIONAL_PUBLICATIONS)game.settings.register(ID,publicationSettingKey(id),{
    name:`Allow equipment from ${PUBLICATIONS[id].label}`,
    hint:"When off, equipment from this publication is not offered or sold in this world. Items already on a vehicle or character stay and keep working.",
    scope:"world",config:true,type:Boolean,default:false,onChange
  });
}
// The publications this world allows. A setting that cannot be read counts as off.
export function worldPublications() {
  const choices={};
  for(const id of OPTIONAL_PUBLICATIONS){try{choices[id]=game.settings.get(ID,publicationSettingKey(id))===true;}catch{choices[id]=false;}}
  return allowedPublications(choices,{ruleset:worldRuleset()});
}
export function worldAllowedFamilies() {
  return allowedFamilies(worldPublications(),worldRuleset());
}
