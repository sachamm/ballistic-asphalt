// SPDX-License-Identifier: GPL-3.0-only
// Local counter choice and presentation, not movement or attack legality.
import {sceneTokenCandidates} from "./scene-targets.mjs";

function savedPosition(document) {try{return document.toObject(true);}catch{return null;}}
function position(saved,grid={}) {
  const scale=grid.size*15/grid.distance;
  if(!saved)return "Position unavailable";
  if(!Number.isFinite(scale)||scale<=0||![saved.x,saved.y,saved.width,saved.height,saved.rotation].every(Number.isFinite))return "Position unavailable";
  const x=(saved.x+saved.width*grid.size/2)/scale,y=(saved.y+saved.height*grid.size/2)/scale;
  if(![x,y].every(Number.isFinite))return "Position unavailable";
  const number=value=>String(Number(value.toFixed(3)));
  return `center X ${number(x)}, Y ${number(y)} inches; facing ${number(saved.rotation)} degrees`;
}
export function sceneSourceView(snapshot) {
  const options=[{value:"",label:"Choose a source counter"}];let uuid,value="",status;
  if(!snapshot.permitted)status="Source counter selection is unavailable for this read-only or unsupported record.";
  else if(!snapshot.ready)status="Open a scene to choose your source counter.";
  else {
    const tokens=(snapshot.tokens??[]).filter(t=>t.isVisible===true&&t.isOwner===true&&!t.isPreview&&t.document?.parent?.id===snapshot.sceneId&&t.document.parent.tokens?.get(t.document.id)===t.document&&(!t.document.hidden||snapshot.isGM)&&(!snapshot.boundUuid||t.document.uuid===snapshot.boundUuid)&&t.actor?.uuid===snapshot.actorUuid);
    const saved=new Map(tokens.map(t=>[t.document.uuid,savedPosition(t.document)])),positions=new Map(tokens.map(t=>{const pose=saved.get(t.document.uuid);return [t.document.uuid,{x:Number.isFinite(pose?.x)?pose.x:0,y:Number.isFinite(pose?.y)?pose.y:0}];}));
    const rows=sceneTokenCandidates({...snapshot,tokens},{positions}).map(row=>{
      const token=tokens.find(t=>t.document.uuid===row.value);
      return {...row,label:`${row.label} · ${position(saved.get(row.value),snapshot.grid)}`,controlled:Boolean(token.controlled)};
    });
    const chosen=snapshot.boundUuid??snapshot.choice;
    if(chosen!==undefined) {
      const row=rows.find(r=>r.value===chosen);
      if(row){uuid=row.value;value=uuid;status=`Source counter: ${row.label}.`;}
      else if(chosen){value="unavailable";options.push({value,label:"Selected source counter unavailable",disabled:true});status=snapshot.boundUuid?"This sheet's counter is not available in the current scene. Open its scene or restore access.":"Your selected source counter is not available in this scene. Review the scene and choose a counter.";}
      else status="Choose a source counter before using map actions.";
    }else {
      const controlled=rows.filter(r=>r.controlled),row=controlled.length===1?controlled[0]:controlled.length===0&&rows.length===1?rows[0]:null;
      if(row){uuid=row.value;value=uuid;status=`Source counter: ${row.label}.`;}
      else status=rows.length?"Several counters represent this vehicle. Choose the source counter for your map action.":"No owned, visible counter for this vehicle is available in this scene.";
    }
    options.push(...rows.map(({value,label})=>({value,label})));
  }
  return {uuid,value,status,disabled:!snapshot.permitted||!snapshot.ready||Boolean(snapshot.boundUuid),options:options.map(row=>({...row,selected:row.value===value}))};
}
export function chooseSceneSource(value,snapshot) {
  if(snapshot.boundUuid)throw new Error("This sheet uses its bound counter. Open that counter's scene.");
  const view=sceneSourceView({...snapshot,choice:value});
  if(!snapshot.permitted||!snapshot.ready||value&&!view.uuid)throw new Error(view.status);
  return value;
}
export function requireSceneSource(snapshot,expectedUuid) {
  const view=sceneSourceView(snapshot);
  if(!view.uuid)throw Object.assign(new Error(view.status),{code:"source-unavailable"});
  if(expectedUuid!==undefined&&view.uuid!==expectedUuid)throw Object.assign(new Error("The source counter changed while saving. Review your choice and try again."),{code:"source-changed"});
  return view.uuid;
}
