// SPDX-License-Identifier: GPL-3.0-only
// Presentation/admission for the local Foundry target selection, not attack rules.
// A token this user can see in the viewed scene, and its name when its display mode shows it to them ("" otherwise).
const inView=(token,{sceneId,isGM=false})=>{
  const doc=token.document;
  return Boolean(doc)&&doc.parent?.id===sceneId&&!token.isPreview&&(!doc.hidden||isGM)&&token.isVisible===true;
};
function shownName(token,{displayModes={}}) {
  const doc=token.document,matches=names=>names.some(name=>Number.isFinite(displayModes[name])&&doc.displayName===displayModes[name]);
  const named=!doc.isSecret&&(matches(["ALWAYS","HOVER"])
    ||token.isOwner&&matches(["OWNER","OWNER_HOVER"])
    ||token.controlled&&matches(["CONTROL"]));
  return named?String(doc.name??"").trim():"";
}

// What a player's phase panel calls a participant: its token's name, never the
// Actor's, and only when Scene target would show that name to them. The owner
// always sees their own token's name. This decides what is shown; Foundry still
// sends every client the records.
export function participantLabel(actor,snapshot) {
  const tokens=snapshot.ready?[...(snapshot.tokens??[])].filter(token=>token.actor?.uuid===actor.uuid):[];
  if(actor.isOwner){
    const own=tokens.find(token=>token.document?.parent?.id===snapshot.sceneId&&!token.isPreview)?.document;
    return String(own?.name??actor.token?.name??"").trim()||actor.name;
  }
  const seen=tokens.filter(token=>inView(token,snapshot)&&!token.document.isSecret);
  return seen.map(token=>shownName(token,snapshot)).find(Boolean)??(seen.length?actor.type==="vehicle"?"a vehicle":"a person":"another participant");
}

export function sceneTokenCandidates({ready,sceneId,tokens=[],isGM=false,displayModes={}},{positions}={}) {
  if(!ready||!sceneId)return [];
  const rows=[];
  for(const token of tokens) {
    const doc=token.document;
    if(!inView(token,{sceneId,isGM})||!["vehicle","driver"].includes(token.actor?.type))continue;
    const kind=token.actor.type==="vehicle"?"Vehicle":"Person";
    const name=shownName(token,{displayModes});
    const position=positions?.get(doc.uuid);
    rows.push({value:doc.uuid,id:doc.id,label:doc.isSecret?"Unidentified token":name?`${name} · ${kind}`:kind,
      hidden:Boolean(doc.hidden),x:position?position.x:doc.x??0,y:position?position.y:doc.y??0});
  }
  rows.sort((a,b)=>a.y-b.y||a.x-b.x||a.id.localeCompare(b.id));
  const totals=new Map(),seen=new Map();
  for(const row of rows)totals.set(row.label,(totals.get(row.label)??0)+1);
  for(const row of rows) {
    const name=row.label,index=(seen.get(name)??0)+1;seen.set(name,index);
    if(totals.get(name)>1)row.label+=` (${index} of ${totals.get(name)})`;
    if(row.hidden)row.label+=" · hidden from players";
  }
  return rows;
}

export function sceneTargetView(snapshot) {
  const rows=sceneTokenCandidates(snapshot),targets=snapshot.ready?[...(snapshot.targeted??[])]:[];
  let value="",status=snapshot.ready?"No target selected.":"Open a scene to choose a target.";
  const options=[{value:"",label:"No target"}];
  if(targets.length>1){value="multiple";options.push({value,label:"Multiple targets — choose one",disabled:true});status="Multiple map targets are selected. Choose one here to replace them.";}
  else if(targets.length===1) {
    const row=rows.find(row=>row.value===targets[0].document?.uuid);
    if(row){value=row.value;status=`Target: ${row.label}.`;}
    else{value="unavailable";options.push({value,label:"Current target unavailable in this view",disabled:true});status="The current target is not available in this list. Choose another or select No target.";}
  }
  if(snapshot.ready&&!rows.length&&!targets.length)status="No visible vehicles or people in this scene.";
  options.push(...rows.map(({value,label})=>({value,label})));
  return {options:options.map(option=>({...option,selected:option.value===value})),value,status,disabled:!snapshot.ready};
}

export function chooseSceneTarget(value,snapshot,replaceTargets) {
  if(!snapshot.ready)throw new Error("Open a scene before choosing a target.");
  if(value===""){replaceTargets([]);return;}
  const row=sceneTokenCandidates(snapshot).find(row=>row.value===value);
  if(!row)throw new Error("That target is no longer visible in this scene. Choose another target.");
  replaceTargets([row.id]);
}

export function requireSceneTarget(snapshot,expectedUuid) {
  const targets=[...(snapshot.targeted??[])];
  if(!snapshot.ready||targets.length!==1)throw new Error("Choose one visible scene target first.");
  const uuid=targets[0].document?.uuid;
  if(!sceneTokenCandidates(snapshot).some(row=>row.value===uuid))throw new Error("Choose one visible scene target first.");
  if(expectedUuid!==undefined&&uuid!==expectedUuid)throw new Error("The target changed while saving. Choose the intended target and try again.");
  return uuid;
}
