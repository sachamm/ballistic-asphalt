// SPDX-License-Identifier: GPL-3.0-only
// Edge fields on Foundry's own Wall configuration form (#209). The height is
// saved by the form as the Wall's `flags.ballistic-asphalt.edge`; an empty
// field (null) means the Wall is not an edge. Saves are checked before they
// are made, from any client, and the movement engine checks every edge again.
import {edgeWallRefusal,EDGE_FLAG} from "../rules/edges.mjs";
import {MAX_FALL_INCHES} from "../rules/jumping.mjs";
import {CLIMBING_TASKS,climbGradeText} from "../rules/characters.mjs";

const ID="ballistic-asphalt",NAME=`flags.${ID}.${EDGE_FLAG}`,MARK="data-ba-edge";

const escape=value=>String(value).replace(/[&<>"']/g,character=>`&#${character.charCodeAt(0)};`);
// The fieldset added to the form, for the Wall's saved height (or none).
export function edgeFieldsetHTML(height,grade="") {
  const options=Object.keys(CLIMBING_TASKS).map(key=>`<option value="${key}"${grade===key?" selected":""}>${escape(climbGradeText(key))}</option>`).join("");
  return `<fieldset ${MARK}><legend>Ballistic Asphalt edge</legend>`
    +`<div class="form-group"><label>Climb from below</label><div class="form-fields"><select name="flags.${ID}.edgeClimb"><option value="">No climb grade</option>${options}</select></div></div>`
    +`<div class="form-group"><label>Drop height (inches)</label><div class="form-fields">`
    +`<input type="number" name="${NAME}" min="0" max="${MAX_FALL_INCHES}" step="any" value="${height==null?"":escape(height)}" placeholder="not an edge"></div>`
    +`<p class="hint">Leave empty for an ordinary wall. An edge drops more than 0 and up to ${MAX_FALL_INCHES} inches. A height between the fall table's rows uses the next row up; over 4 inches the table's curve continues. Give it a one-way direction whose arrow points to the drop side, and set every restriction to none.</p></div></fieldset>`;
}

// renderWallConfig: adds the fieldset (once) at the end of the form's body
// part (Foundry's `.standard-form` div), so it sits above the footer part.
export function addEdgeWallFields(app,element) {
  if(!globalThis.game?.user?.isGM)return;
  const root=element instanceof HTMLElement?element:element?.[0];
  const form=root?.tagName==="FORM"?root:root?.querySelector("form");
  if(!form||form.querySelector(`[${MARK}]`))return;
  const body=form.querySelector(".standard-form")??form;
  const flags=app.document?.flags?.[ID];
  body.insertAdjacentHTML("beforeend",edgeFieldsetHTML(flags?.[EDGE_FLAG]??null,flags?.edgeClimb));
}

// Why a Wall with these saved values cannot be an edge, or null.
export function wallEdgeRefusal(source) {
  return edgeWallRefusal({flag:source?.flags?.[ID]?.[EDGE_FLAG]??null,dir:source?.dir??0,move:source?.move,sight:source?.sight,light:source?.light,sound:source?.sound});
}

// preCreateWall / preUpdateWall: refuses a save that would leave an unusable edge.
export function checkEdgeWallCreate(document,data) {
  return refuse(wallEdgeRefusal(foundry.utils.mergeObject(document.toObject(),data??{},{inplace:false})));
}
export function checkEdgeWallUpdate(document,changes) {
  return refuse(wallEdgeRefusal(foundry.utils.mergeObject(document.toObject(),changes??{},{inplace:false,performDeletions:true})));
}
function refuse(reason) {
  if(!reason)return true;
  globalThis.ui?.notifications?.warn(reason);
  return false;
}
