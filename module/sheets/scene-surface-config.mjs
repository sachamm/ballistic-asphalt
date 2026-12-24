// SPDX-License-Identifier: GPL-3.0-only
// The unmarked-ground setting on Foundry's own Scene configuration form (#245). The form saves the choice as the
// Scene's `flags.ballistic-asphalt.unmarkedGround`: "road", "offroad", or "" for no setting. Ground that no
// surface Region covers takes that surface. With no setting it is road on a scene that has surface Regions, and a
// scene with neither keeps the GM's recorded road surface.
import {UNMARKED_GROUND_FLAG,unmarkedGroundSetting} from "../rules/surface-footprint.mjs";

const ID="ballistic-asphalt",NAME=`flags.${ID}.${UNMARKED_GROUND_FLAG}`,MARK="data-ba-unmarked-ground";
const CHOICES=[["","Not set (road where the scene has surface Regions)"],["road","Road (paved)"],["offroad","Off-road"]];

// The fieldset added to the form, with the scene's saved setting selected. An unreadable saved value selects none.
export function unmarkedGroundFieldsetHTML(saved) {
  let current="";try{current=unmarkedGroundSetting(saved)??"";}catch{current="";}
  const options=CHOICES.map(([value,label])=>`<option value="${value}"${value===current?" selected":""}>${label}</option>`).join("");
  return `<fieldset ${MARK}><legend>Ballistic Asphalt road surface</legend>`
    +`<div class="form-group"><label>Unmarked ground is</label><div class="form-fields"><select name="${NAME}">${options}</select></div>`
    +`<p class="hint">The surface of ground that no surface Region covers. A vehicle is on the worst surface under any part of its counter.</p></div></fieldset>`;
}

// renderSceneConfig: adds the fieldset (once, GM only) to the form's basic settings, or the end of its body.
export function addUnmarkedGroundField(app,element) {
  if(!globalThis.game?.user?.isGM)return;
  const root=element instanceof HTMLElement?element:element?.[0];
  const form=root?.tagName==="FORM"?root:root?.querySelector("form");
  if(!form||form.querySelector(`[${MARK}]`))return;
  const body=form.querySelector('.tab[data-tab="basics"]')??form.querySelector(".standard-form")??form;
  body.insertAdjacentHTML("beforeend",unmarkedGroundFieldsetHTML(app.document?.flags?.[ID]?.[UNMARKED_GROUND_FLAG]));
}
