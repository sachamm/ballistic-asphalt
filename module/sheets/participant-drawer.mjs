// SPDX-License-Identifier: GPL-3.0-only
// Dedicated frameless Participant Drawer ApplicationV2 (UI/UX Workbench Spec v10.1 §§3.1, 7.4, 7.5; #868).
import {SheetLifecycleMixin,announceLiveText} from "./sheet-lifecycle.mjs";
import {HIDDEN_MOVER_NOTICE,projectParticipantMovement,projectPhaseObligations} from "./view-models/encounter-actions.mjs";
import {movesBefore} from "../rules/movement-order.mjs";
import {buildPhaseChart} from "../rules/phase-chart.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset,phasesPerTurn} from "../rules/ruleset.mjs";

const EPS=1e-8;
export const DRAWER_APP_ID="ba-participant-drawer";
export const DRAWER_APP_ROOT_ATTR="data-ba-app-root";
export const DRAWER_TEMPLATE="systems/ballistic-asphalt/templates/participant-drawer.hbs";
export const DRAWER_RESERVED_ACTIONS=Object.freeze(["close","tab","toggleControls"]);
export const DRAWER_DEFAULT_REGION_LABEL="Encounter turn order";
export const DRAWER_DESKTOP_CONTAINER_SELECTOR="#ui-right-column-1";
export const DRAWER_DESKTOP_BEFORE_SELECTOR="#chat-notifications";
export const DRAWER_DOCK_PANEL_SELECTOR="[data-ba-dock-panel]";
export const DRAWER_DOCK_SLOT_SELECTOR="[data-drawer-slot]";

function localize(key,fallback) {
  const i18n=globalThis.game?.i18n;
  if(i18n&&typeof i18n.has==="function"&&i18n.has(key))return i18n.localize(key);
  return fallback;
}

function formatInches(value) {
  const rounded=Math.round(Number(value||0)*100)/100;
  return `${rounded}"`;
}

function formatSpeed(speed,onFoot) {
  const numeric=Math.round(Number(speed||0)*100)/100;
  return onFoot?`On foot (${numeric} mph)`:`${numeric} mph`;
}

function escapeSelectorValue(value) {
  return String(value??"").replace(/\\/g,"\\\\").replace(/"/g,'\\"');
}

function isDisabledControl(element) {
  if(!element)return true;
  if(element.disabled===true||element.hidden===true)return true;
  if(typeof element.getAttribute==="function"&&element.getAttribute("aria-disabled")==="true")return true;
  if(typeof element.matches==="function") {
    try{if(element.matches(":disabled"))return true;}catch{}
  }
  return false;
}

export function isOwnedAppEvent(event,rootElement) {
  return Boolean(rootElement&&event?.target?.closest?.(`[${DRAWER_APP_ROOT_ATTR}]`)===rootElement);
}

function isPermittedMouseButton(event,buttons=[0]) {
  const allowed=Array.isArray(buttons)&&buttons.length?buttons:[0];
  const button=Number.isInteger(event?.button)?event.button:0;
  return allowed.includes(button);
}

export function syncDrawerOpener(openerButton,drawer,{controlsId}={}) {
  if(!openerButton||typeof openerButton.setAttribute!=="function")return false;
  const open=Boolean(drawer?.rendered&&drawer?.element&&drawer.element.isConnected!==false);
  openerButton.setAttribute("aria-expanded",open?"true":"false");
  if(open) {
    const targetId=String(controlsId||drawer.element.id||drawer.id||DRAWER_APP_ID);
    openerButton.setAttribute("aria-controls",targetId);
  } else {
    openerButton.removeAttribute?.("aria-controls");
  }
  return open;
}

function clearDesktopFlexStyles(element) {
  if(!element?.style)return;
  element.style.removeProperty?.("order");
  element.style.removeProperty?.("flex");
  element.style.removeProperty?.("min-width");
  if(!element.style.removeProperty) {
    element.style.order="";
    element.style.flex="";
    element.style.minWidth="";
  }
}

export function placeDrawerElement(element,{
  mode="desktop",
  doc=element?.ownerDocument??globalThis.document??null,
  desktopColumn=null,
  chatNotifications=null,
  dockPanel=null,
  dockSlot=null
}={}) {
  if(!element)return {mode,container:null};
  const resolvedMode=mode==="narrow"?"narrow":"desktop";
  if(resolvedMode==="narrow") {
    const panel=dockPanel??doc?.querySelector?.(DRAWER_DOCK_PANEL_SELECTOR)??null;
    const slot=dockSlot??panel?.querySelector?.(DRAWER_DOCK_SLOT_SELECTOR)??doc?.querySelector?.(`${DRAWER_DOCK_PANEL_SELECTOR} ${DRAWER_DOCK_SLOT_SELECTOR}`)??null;
    if(slot) {
      clearDesktopFlexStyles(element);
      if(element.dataset)element.dataset.drawerLayout="narrow";
      else element.setAttribute?.("data-drawer-layout","narrow");
      if(element.parentElement!==slot)slot.appendChild(element);
      return {mode:"narrow",container:slot};
    }
  }

  const column=desktopColumn??doc?.querySelector?.(DRAWER_DESKTOP_CONTAINER_SELECTOR)??null;
  if(column) {
    const before=chatNotifications??column.querySelector?.(DRAWER_DESKTOP_BEFORE_SELECTOR)??null;
    if(element.style) {
      element.style.order="99";
      element.style.flex="1";
      element.style.minWidth="0";
    }
    if(element.dataset)element.dataset.drawerLayout="desktop";
    else element.setAttribute?.("data-drawer-layout","desktop");
    if(before&&before.parentElement===column) {
      if(element.parentElement!==column||element.nextElementSibling!==before)column.insertBefore(element,before);
    } else if(element.parentElement!==column) {
      column.appendChild(element);
    }
    return {mode:"desktop",container:column};
  }

  clearDesktopFlexStyles(element);
  if(doc?.body&&element.parentElement!==doc.body)doc.body.appendChild(element);
  if(element.dataset)element.dataset.drawerLayout=resolvedMode;
  else element.setAttribute?.("data-drawer-layout",resolvedMode);
  return {mode:resolvedMode,container:doc?.body??null};
}

export function closeDrawerSafely(drawer,options={}) {
  if(!drawer||drawer._closing||(!drawer.rendered&&!drawer.element))return Promise.resolve(null);
  return Promise.resolve(drawer.close({...options,animate:false})).catch(()=>null);
}

function matchesSelection({tokenUuid,actorUuid,selectedTokenUuid,selectedActorUuid}) {
  if(selectedTokenUuid&&tokenUuid)return tokenUuid===selectedTokenUuid;
  return Boolean(selectedActorUuid&&actorUuid&&actorUuid===selectedActorUuid);
}

// Pure zero-Foundry view-model builder for the Participant Drawer.
// Strictly redacts hidden participants (name, count, and sorted position) for non-GM viewers.
export function buildParticipantDrawerContext({
  state=null,
  participants=[],
  obligations=null,
  viewerIsGM=false,
  blockers=[],
  activeTokenUuid="",
  activeActorUuid="",
  targetedTokenUuid="",
  targetedActorUuid="",
  sheetId=DRAWER_APP_ID,
  heading=null,
  regionLabel=null,
  phaseEndWaiting=false,
  canAdvance=true,
  blockerExpanded=false
}={}) {
  const gm=Boolean(viewerIsGM);
  const active=Boolean(state?.active);
  const resolvedHeading=heading||localize("BA.Drawer.Heading","Turn order");
  const resolvedRegionLabel=regionLabel||localize("BA.Drawer.RegionLabel",DRAWER_DEFAULT_REGION_LABEL);
  const list=Array.isArray(participants)?participants.filter(Boolean):[];

  const obligationMovers=Array.isArray(obligations?.movers)?obligations.movers.filter(Boolean):[];
  const obligationHiddenUuids=new Set(obligationMovers.filter(m=>Boolean(m.hidden)).map(m=>m.uuid).filter(Boolean));
  const hasHiddenActor=list.some(actor=>Boolean(actor?.hidden)||Boolean(actor?.uuid&&obligationHiddenUuids.has(actor.uuid)));
  const projectParticipants=()=>obligationHiddenUuids.size
    ?list.map(actor=>(!actor.hidden&&actor.uuid&&obligationHiddenUuids.has(actor.uuid))
      ?Object.create(actor,{hidden:{value:true,enumerable:true,configurable:true,writable:true}})
      :actor)
    :list;
  const projected=active
    ?(obligations&&!(!gm&&hasHiddenActor)
      ?obligations
      :projectPhaseObligations({state,participants:projectParticipants(),viewerIsGM:gm}))
    :null;

  const hiddenUuids=new Set([
    ...list.filter(actor=>Boolean(actor?.hidden)).map(actor=>actor.uuid).filter(Boolean),
    ...obligationHiddenUuids
  ]);
  const rawMovers=Array.isArray(projected?.movers)?projected.movers.filter(Boolean):[];
  const hiddenMoverUuids=new Set([...hiddenUuids,...rawMovers.filter(m=>Boolean(m.hidden)).map(m=>m.uuid).filter(Boolean)]);
  const hiddenTokenUuids=new Set([
    ...list.filter(actor=>Boolean(actor?.hidden)||(actor?.uuid&&hiddenMoverUuids.has(actor.uuid))).map(actor=>String(actor.tokenUuid??actor.token?.uuid??"")).filter(Boolean),
    ...obligationMovers.filter(m=>Boolean(m.hidden)||(m.uuid&&hiddenMoverUuids.has(m.uuid))).map(m=>String(m.tokenUuid??"")).filter(Boolean),
    ...rawMovers.filter(m=>Boolean(m.hidden)||(m.uuid&&hiddenMoverUuids.has(m.uuid))).map(m=>String(m.tokenUuid??"")).filter(Boolean)
  ]);
  const hiddenMoverNames=new Set([
    ...list.filter(actor=>(Boolean(actor?.hidden)||(actor?.uuid&&hiddenMoverUuids.has(actor.uuid)))&&actor?.name).map(actor=>String(actor.name)),
    ...obligationMovers.filter(m=>(Boolean(m.hidden)||(m.uuid&&hiddenMoverUuids.has(m.uuid)))&&m?.name).map(m=>String(m.name)),
    ...rawMovers.filter(m=>(Boolean(m.hidden)||(m.uuid&&hiddenMoverUuids.has(m.uuid)))&&m?.name).map(m=>String(m.name))
  ]);
  const visibleNames=new Set([
    ...list.filter(actor=>!actor?.hidden&&!(actor?.uuid&&hiddenMoverUuids.has(actor.uuid))&&actor?.name).map(actor=>String(actor.name)),
    ...rawMovers.filter(m=>!m?.hidden&&!(m.uuid&&hiddenMoverUuids.has(m.uuid))&&m?.name).map(m=>String(m.name))
  ]);
  const hiddenExclusiveNames=[...hiddenMoverNames].filter(name=>!visibleNames.has(name));
  const firstHiddenMoverIndex=rawMovers.findIndex(m=>Boolean(m.hidden)||(m.uuid&&hiddenMoverUuids.has(m.uuid)));
  const moverOrder=new Map();
  const visibleMovers=[];
  for(const mover of rawMovers) {
    if(!gm&&(mover.hidden||(mover.uuid&&hiddenMoverUuids.has(mover.uuid))))continue;
    moverOrder.set(mover.uuid,mover);
    visibleMovers.push(mover);
  }

  const textMentionsHidden=value=>{
    const text=String(value??"");
    if(!text)return false;
    for(const uuid of hiddenMoverUuids)if(uuid&&text.includes(uuid))return true;
    for(const tokenUuid of hiddenTokenUuids)if(tokenUuid&&text.includes(tokenUuid))return true;
    for(const name of hiddenExclusiveNames)if(name&&text.includes(name))return true;
    return false;
  };
  const blockerReferencesHidden=entry=>{
    if(!entry)return false;
    if(entry.hidden)return true;
    for(const ref of [entry.targetUuid,entry.participantUuid,entry.actorUuid,entry.uuid]) {
      if(ref&&hiddenMoverUuids.has(String(ref)))return true;
    }
    if(entry.tokenUuid&&hiddenTokenUuids.has(String(entry.tokenUuid)))return true;
    return textMentionsHidden(entry.summary)
      ||textMentionsHidden(entry.reason)
      ||textMentionsHidden(entry.actionLabel)
      ||textMentionsHidden(entry.id);
  };

  let hiddenBlocking=active&&!gm&&Boolean(
    projected?.hiddenBlocking
    ||rawMovers.some(m=>(Boolean(m.hidden)||(m.uuid&&hiddenMoverUuids.has(m.uuid)))&&Number(m.remaining??0)>EPS)
    ||list.some(actor=>(Boolean(actor?.hidden)||(actor?.uuid&&hiddenMoverUuids.has(actor.uuid)))&&!actor?.system?.destroyed&&projectParticipantMovement(actor,state).remaining>EPS)
    ||(Array.isArray(blockers)&&blockers.some(entry=>blockerReferencesHidden(entry)))
  );
  const hiddenNotice=hiddenBlocking?HIDDEN_MOVER_NOTICE:"";
  const redactNames=names=>Array.isArray(names)
    ?(gm?[...names]:names.filter(name=>!hiddenMoverNames.has(name)||visibleNames.has(name)))
    :[];
  const hiddenActiveMovers=rawMovers.filter(m=>(Boolean(m.hidden)||hiddenMoverUuids.has(m.uuid))&&Number(m.remaining??0)>EPS);
  const moverWaitsForHidden=mover=>{
    if(gm||!mover)return false;
    if(mover.waitsForHidden)return true;
    if(hiddenActiveMovers.some(other=>other.uuid!==mover.uuid&&movesBefore(other,mover)))return true;
    return Array.isArray(mover.waitsFor)&&mover.waitsFor.some(name=>hiddenMoverNames.has(name)&&!visibleNames.has(name));
  };

  const visibleEntries=[];
  const seenUuids=new Set();
  for(let index=0;index<list.length;index++) {
    const actor=list[index];
    const rowHidden=Boolean(actor.hidden)||Boolean(actor.uuid&&hiddenMoverUuids.has(actor.uuid));
    if(!gm&&rowHidden)continue;
    if(actor.uuid&&seenUuids.has(actor.uuid))continue;
    if(actor.uuid)seenUuids.add(actor.uuid);
    const mover=moverOrder.get(actor.uuid)??null;
    const movement=active?projectParticipantMovement(actor,state):{speed:Math.abs(Number(actor.system?.speed??0)),allowance:0,spent:0,remaining:0};
    const onFoot=actor.type==="driver";
    const destroyed=Boolean(actor.system?.destroyed);
    const remaining=mover?mover.remaining:movement.remaining;
    const allowance=mover?mover.allowance:movement.allowance;
    const spent=mover?mover.spent:movement.spent;
    const speed=mover?mover.speed:movement.speed;
    const owesMovement=active&&!destroyed&&remaining>EPS;
    const tokenUuid=String(actor.tokenUuid??actor.token?.uuid??"");
    const isActive=matchesSelection({tokenUuid,actorUuid:actor.uuid,selectedTokenUuid:activeTokenUuid,selectedActorUuid:activeActorUuid});
    const isTargeted=matchesSelection({tokenUuid,actorUuid:actor.uuid,selectedTokenUuid:targetedTokenUuid,selectedActorUuid:targetedActorUuid});
    const waitsFor=redactNames(mover?.waitsFor);
    const waitsForHidden=moverWaitsForHidden(mover);
    let statusLabel="No movement";
    if(destroyed)statusLabel="Destroyed";
    else if(owesMovement)statusLabel=`Owed ${formatInches(remaining)}`;
    else if(active&&allowance>EPS&&spent>EPS)statusLabel="Done";
    else if(!active)statusLabel="Inactive";
    if(gm&&rowHidden)statusLabel=`Hidden · ${statusLabel}`;

    visibleEntries.push({
      uuid:String(actor.uuid??""),
      tokenUuid,
      focusKey:`row:${actor.uuid??index}`,
      name:String(actor.name??""),
      type:actor.type==="driver"?"driver":"vehicle",
      onFoot,
      hidden:gm?rowHidden:false,
      destroyed,
      speed,
      allowance,
      spent,
      remaining,
      owesMovement,
      isActive,
      isTargeted,
      waitsFor,
      waitsForHidden,
      metaLabel:formatSpeed(speed,onFoot),
      gunLabel:actor.publicGunReady==null?"":actor.publicGunReady?"Gun ready":"Fired",
      statusLabel,
      _moverRank:mover?visibleMovers.indexOf(mover):Number.MAX_SAFE_INTEGER,
      _index:index
    });
  }

  // Fallback when callers pass only projected obligations without participant records.
  if(!list.length&&visibleMovers.length) {
    for(let index=0;index<visibleMovers.length;index++) {
      const mover=visibleMovers[index];
      const tokenUuid=String(mover.tokenUuid??"");
      visibleEntries.push({
        uuid:String(mover.uuid??""),
        tokenUuid,
        focusKey:`row:${mover.uuid??index}`,
        name:String(mover.name??""),
        type:mover.onFoot?"driver":"vehicle",
        onFoot:Boolean(mover.onFoot),
        hidden:gm?Boolean(mover.hidden):false,
        destroyed:false,
        speed:Number(mover.speed??0),
        allowance:Number(mover.allowance??0),
        spent:Number(mover.spent??0),
        remaining:Number(mover.remaining??0),
        owesMovement:Number(mover.remaining??0)>EPS,
        isActive:matchesSelection({tokenUuid,actorUuid:mover.uuid,selectedTokenUuid:activeTokenUuid,selectedActorUuid:activeActorUuid}),
        isTargeted:matchesSelection({tokenUuid,actorUuid:mover.uuid,selectedTokenUuid:targetedTokenUuid,selectedActorUuid:targetedActorUuid}),
        waitsFor:redactNames(mover.waitsFor),
        waitsForHidden:moverWaitsForHidden(mover),
        metaLabel:formatSpeed(mover.speed,mover.onFoot),
        statusLabel:gm&&mover.hidden?`Hidden · Owed ${formatInches(mover.remaining)}`:`Owed ${formatInches(mover.remaining)}`,
        _moverRank:index,
        _index:index
      });
    }
  }

  visibleEntries.sort((a,b)=>
    a._moverRank-b._moverRank
    ||Number(a.destroyed)-Number(b.destroyed)
    ||b.speed-a.speed
    ||Number(b.onFoot)-Number(a.onFoot)
    ||a.name.localeCompare(b.name)
    ||a._index-b._index
  );

  // Assign contiguous 1-based positions strictly over visible rows so hidden participants leave zero gaps.
  const effectiveRuleset=state?.rules?.ruleset??CLASSIC_RULESET;
  const chart=active
    ?buildPhaseChart({state,participants:projectParticipants(),obligations:projected,viewerIsGM:gm,viewerActorUuids:activeActorUuid?new Set([activeActorUuid]):new Set(),ruleset:effectiveRuleset})
    :null;
  const chartRowByUuid=new Map((chart?.rows??[]).map(entry=>[entry.uuid,entry]));
  const rows=visibleEntries.map(({_moverRank,_index,...entry},idx)=>{
    const chartRow=chartRowByUuid.get(entry.uuid)??null;
    const waitsForText=entry.waitsFor.length?`After ${entry.waitsFor.join(", ")}`:"";
    const choosesOverText=chartRow?.choosesOver?.length?`Chooses before ${chartRow.choosesOver.join(", ")}`:"";
    return {
      ...entry,
      position:idx+1,
      reflexLabel:chartRow?.reflex?.label??"",
      reflexSummary:chartRow?.reflex?.summary??"",
      gunLabel:entry.gunLabel||chartRow?.gun?.label||"",
      accLabel:chartRow?.acc?.label??"",
      currentState:chartRow?.currentState??(entry.owesMovement?"active":"idle"),
      currentStateLabel:chartRow?.currentStateLabel??entry.statusLabel,
      held:Boolean(chartRow?.held),
      canHold:Boolean(chartRow?.canHold),
      canJumpIn:Boolean(chartRow?.canJumpIn),
      waitsForText,
      choosesOverText,
      cells:chartRow?.cells??[]
    };
  });
  const owedCount=rows.filter(row=>row.owesMovement).length;
  const nextOwedMover=rows.find(row=>row.owesMovement&&(gm||!row.waitsForHidden))??null;

  // Build persistent actionable blocker summary bar (strictly redacted for non-GM viewers).
  // When showHiddenNotice is true, suppress duplicate HIDDEN_MOVER_NOTICE text from the blocker bar
  // so the fixed notice outside the list renders the exact sentence once.
  const normalizedBlockers=[];
  for(const entry of Array.isArray(blockers)?blockers:[]) {
    if(!entry)continue;
    if(!gm&&blockerReferencesHidden(entry))continue;
    const summary=String(entry.summary??entry.reason??"").trim();
    if(!summary)continue;
    if(!gm&&hiddenBlocking&&summary===HIDDEN_MOVER_NOTICE)continue;
    normalizedBlockers.push({
      id:String(entry.id??`blocker-${normalizedBlockers.length+1}`),
      summary,
      actionable:Boolean(entry.actionable&&entry.action&&entry.actionLabel),
      action:String(entry.action??""),
      actionLabel:String(entry.actionLabel??"")
    });
  }
  if(phaseEndWaiting&&!normalizedBlockers.some(item=>item.id==="phase-end-waiting")) {
    normalizedBlockers.unshift({
      id:"phase-end-waiting",
      summary:gm?"Phase end paused — GM recovery required.":"Waiting for GM to finish phase-end recovery.",
      actionable:gm,
      action:gm?"openPhaseRecovery":"",
      actionLabel:gm?"Open recovery":""
    });
  }
  if(projected?.nextPhaseBlocker?.reason) {
    const rawReason=String(projected.nextPhaseBlocker.reason);
    const mentionsHidden=!gm&&(firstHiddenMoverIndex===0||textMentionsHidden(rawReason));
    const reason=mentionsHidden?HIDDEN_MOVER_NOTICE:rawReason;
    if(!(hiddenBlocking&&reason===HIDDEN_MOVER_NOTICE)&&!normalizedBlockers.some(item=>item.summary===reason)) {
      normalizedBlockers.push({
        id:"next-phase-blocker",
        summary:reason,
        actionable:false,
        action:"",
        actionLabel:""
      });
    }
  }

  const primaryBlocker=normalizedBlockers[0]??{
    id:hiddenBlocking?"hidden-action-pending":"clear",
    summary:hiddenBlocking
      ?"Turn order paused while an action resolves."
      :(active?"All movement resolved for this phase.":"No active encounter."),
    actionable:false,
    action:"",
    actionLabel:""
  };
  const blocker={
    ...primaryBlocker,
    items:normalizedBlockers,
    hasDetails:normalizedBlockers.length>1,
    expanded:Boolean(blockerExpanded&&normalizedBlockers.length>1)
  };

  const deluxe=isDeluxeRuleset(effectiveRuleset);
  const perTurn=phasesPerTurn(effectiveRuleset);
  const canNextPhase=Boolean(gm&&canAdvance&&!phaseEndWaiting&&!projected?.nextPhaseBlocker);
  const phaseChart=chart?{
    visible:chart.rows.length>0,
    isDeluxe:chart.isDeluxe,
    accBeatOpen:chart.accBeatOpen,
    accSummary:chart.accBeatOpen?`ACC ${chart.accLockedCount}/${chart.accTotalVehicles} locked`:"",
    canRevealSpeeds:Boolean(gm&&chart.accBeatOpen&&chart.accLockedCount>0),
    canNextPhase,
    canSkipEmpty:Boolean(canNextPhase&&chart.nextActive?.canSkip),
    skipLabel:chart.nextActive?.label||"Skip empty",
    priorityPause:chart.priorityPause,
    beats:chart.beats,
    rows:chart.rows
  }:{visible:false,isDeluxe:deluxe,accBeatOpen:false,accSummary:"",canRevealSpeeds:false,canNextPhase:false,canSkipEmpty:false,skipLabel:"",priorityPause:false,beats:[],rows:[]};

  return {
    sheetId,
    heading:resolvedHeading,
    regionLabel:resolvedRegionLabel,
    active,
    phaseLabel:active?`Turn ${state.turn} · Phase ${state.phase}${deluxe?` / ${perTurn}`:""}`:"",
    viewerIsGM:gm,
    rows,
    phaseChart,
    visibleCount:rows.length,
    owedCount,
    nextOwedMover:nextOwedMover?{uuid:nextOwedMover.uuid,tokenUuid:nextOwedMover.tokenUuid,name:nextOwedMover.name}:null,
    showHiddenNotice:hiddenBlocking,
    hiddenNotice,
    blocker,
    emptyMessage:active?(hiddenBlocking?"No visible participants in turn order.":"No participants in turn order."):"No active encounter."
  };
}

function resolveCanvasToken({uuid,tokenUuid}) {
  const tokens=globalThis.canvas?.tokens?.placeables??[];
  if(tokenUuid)return tokens.find(entry=>entry?.document?.uuid===tokenUuid)??null;
  if(uuid)return tokens.find(entry=>entry?.actor?.uuid===uuid)??null;
  return null;
}

function defaultFocusParticipant({uuid,tokenUuid}) {
  const token=resolveCanvasToken({uuid,tokenUuid});
  if(!token)return false;
  if(token.isOwner&&typeof token.control==="function")token.control({releaseOthers:true});
  if(token.center&&typeof globalThis.canvas?.animatePan==="function")globalThis.canvas.animatePan({x:token.center.x,y:token.center.y});
  return true;
}

function defaultTargetParticipant({uuid,tokenUuid}) {
  const token=resolveCanvasToken({uuid,tokenUuid});
  const id=token?.document?.id??token?.id??"";
  if(!id||typeof globalThis.canvas?.tokens?.setTargets!=="function")return false;
  globalThis.canvas.tokens.setTargets([id],{mode:"replace"});
  return true;
}

function createEl(doc,tag,{className,text,attrs}={}) {
  const el=doc.createElement(tag);
  if(className)for(const cls of className.split(/\s+/).filter(Boolean))el.classList?.add?.(cls);
  if(attrs)for(const [k,v] of Object.entries(attrs))if(v!==undefined&&v!==null&&v!==false)el.setAttribute(k,v===true?"":String(v));
  if(text!==undefined&&text!==null)el.textContent=String(text);
  return el;
}

function renderHeadlessDrawerContent(doc,context) {
  const frag=createEl(doc,"div",{className:"ba-drawer-part",attrs:{"data-application-part":"drawerContent"}});

  const header=createEl(doc,"div",{className:"ba-drawer-header"});
  const titleGroup=createEl(doc,"div",{className:"ba-drawer-title-group"});
  titleGroup.appendChild(createEl(doc,"h2",{className:"ba-drawer-heading",text:context.heading,attrs:{id:`${context.sheetId}-heading`}}));
  if(context.phaseLabel)titleGroup.appendChild(createEl(doc,"span",{className:"ba-drawer-phase",text:context.phaseLabel}));
  header.appendChild(titleGroup);

  const headerActions=createEl(doc,"div",{className:"ba-drawer-header-actions"});
  const nextBtn=createEl(doc,"button",{
    className:"ba-drawer-next",
    text:"Next owed mover",
    attrs:{
      type:"button",
      "data-action":"drawerNextMover",
      "data-drawer-focus-key":"drawerNextMover",
      "data-keyboard-focus":"true",
      ...(context.nextOwedMover?{"data-participant-uuid":context.nextOwedMover.uuid,"data-token-uuid":context.nextOwedMover.tokenUuid}:{disabled:true})
    }
  });
  if(!context.nextOwedMover)nextBtn.disabled=true;
  const closeBtn=createEl(doc,"button",{
    className:"ba-drawer-close",
    text:"Close",
    attrs:{
      type:"button",
      "data-action":"drawerClose",
      "data-drawer-focus-key":"drawerClose",
      "data-keyboard-focus":"true",
      "aria-label":"Close turn order"
    }
  });
  headerActions.appendChild(nextBtn);
  headerActions.appendChild(closeBtn);
  header.appendChild(headerActions);
  frag.appendChild(header);

  const blockerEl=createEl(doc,"div",{className:"ba-drawer-blocker",attrs:{"data-drawer-blocker":""}});
  blockerEl.appendChild(createEl(doc,"p",{className:"ba-drawer-blocker-summary",text:context.blocker.summary}));
  if(context.blocker.actionable) {
    blockerEl.appendChild(createEl(doc,"button",{
      className:"ba-drawer-blocker-action",
      text:context.blocker.actionLabel,
      attrs:{
        type:"button",
        "data-action":"drawerResolveBlocker",
        "data-blocker-id":context.blocker.id,
        "data-blocker-action":context.blocker.action,
        "data-drawer-focus-key":"drawerResolveBlocker",
        "data-keyboard-focus":"true"
      }
    }));
  }
  if(context.blocker.hasDetails) {
    const details=createEl(doc,"details",{className:"ba-drawer-blocker-details",attrs:{"data-drawer-blocker-details":"",...(context.blocker.expanded?{open:true}:{})}});
    details.open=Boolean(context.blocker.expanded);
    const summary=createEl(doc,"summary",{text:"Blocker details",attrs:{"data-drawer-focus-key":"drawerToggleBlocker","data-keyboard-focus":"true"}});
    const blist=createEl(doc,"ul",{className:"ba-drawer-blocker-list"});
    for(const item of context.blocker.items)blist.appendChild(createEl(doc,"li",{text:item.summary}));
    details.appendChild(summary);
    details.appendChild(blist);
    blockerEl.appendChild(details);
  }
  frag.appendChild(blockerEl);

  if(context.showHiddenNotice) {
    frag.appendChild(createEl(doc,"p",{className:"ba-drawer-hidden-notice",text:context.hiddenNotice,attrs:{"data-drawer-hidden-notice":""}}));
  }

  if(context.rows.length) {
    const ul=createEl(doc,"ul",{className:"ba-drawer-list",attrs:{"aria-labelledby":`${context.sheetId}-heading`}});
    for(const row of context.rows) {
      const classes=["ba-drawer-row",row.isActive?"is-active":"",row.isTargeted?"is-targeted":"",row.owesMovement?"is-owed":""].filter(Boolean).join(" ");
      const li=createEl(doc,"li",{className:classes,attrs:{"data-drawer-row":"","data-participant-uuid":row.uuid,"data-token-uuid":row.tokenUuid}});
      li.appendChild(createEl(doc,"span",{className:"ba-drawer-pos",text:`${row.position}.`}));
      li.appendChild(createEl(doc,"span",{className:"ba-drawer-name",text:row.name}));
      li.appendChild(createEl(doc,"span",{className:"ba-drawer-meta",text:row.metaLabel}));
      li.appendChild(createEl(doc,"span",{className:"ba-drawer-status",text:row.statusLabel}));
      const actions=createEl(doc,"div",{className:"ba-drawer-row-actions"});
      actions.appendChild(createEl(doc,"button",{
        className:"ba-drawer-action-focus",
        text:"Focus/Control",
        attrs:{
          type:"button",
          "data-action":"drawerFocus",
          "data-participant-uuid":row.uuid,
          "data-token-uuid":row.tokenUuid,
          "data-drawer-focus-key":`row:${row.uuid}:drawerFocus`,
          "data-keyboard-focus":"true",
          "aria-label":`Focus/Control ${row.name}`
        }
      }));
      actions.appendChild(createEl(doc,"button",{
        className:"ba-drawer-action-target",
        text:"Target",
        attrs:{
          type:"button",
          "data-action":"drawerTarget",
          "data-participant-uuid":row.uuid,
          "data-token-uuid":row.tokenUuid,
          "data-drawer-focus-key":`row:${row.uuid}:drawerTarget`,
          "data-keyboard-focus":"true",
          "aria-label":`Target ${row.name}`
        }
      }));
      li.appendChild(actions);
      ul.appendChild(li);
    }
    frag.appendChild(ul);
  } else {
    frag.appendChild(createEl(doc,"p",{className:"ba-drawer-empty",text:context.emptyMessage,attrs:{"data-drawer-empty":""}}));
  }

  frag.appendChild(createEl(doc,"p",{
    className:"ba-sr-only",
    attrs:{"data-sheet-announcer":"",role:"status","aria-live":"polite","aria-atomic":"true"}
  }));
  return frag;
}

class HeadlessApplicationBase {
  static DEFAULT_OPTIONS={};
  static PARTS={};
  constructor(options={}) {
    const defaults=this.constructor.DEFAULT_OPTIONS??{};
    this.options={
      ...defaults,
      ...options,
      classes:[...(defaults.classes??[]),...(options.classes??[])],
      window:{...(defaults.window??{}),...(options.window??{})},
      actions:{...(defaults.actions??{}),...(options.actions??{})}
    };
    this.id=this.options.id??DRAWER_APP_ID;
    this.rendered=false;
    this.element=null;
    this.parts={};
    this._document=options.document??globalThis.document??null;
  }
  async _prepareContext(){return {};}
  async _preRender(){}
  async _renderFrame() {
    const doc=this._document??globalThis.document;
    const tag=this.options.tag||"div";
    const frame=doc.createElement(tag);
    frame.id=this.id;
    for(const cls of new Set(this.options.classes??[]))frame.classList?.add?.(cls);
    return frame;
  }
  async _renderHTML(context) {
    const doc=this.element?.ownerDocument??this._document??globalThis.document;
    return {drawerContent:renderHeadlessDrawerContent(doc,context)};
  }
  _replaceHTML(result,content) {
    if(!content||!result)return;
    const part=result.drawerContent;
    if(typeof content.replaceChildren==="function")content.replaceChildren(part);
    else {
      while(content.firstChild)content.removeChild(content.firstChild);
      if(part)content.appendChild(part);
    }
    this.parts={drawerContent:part};
  }
  _insertElement(element) {
    const doc=element?.ownerDocument??this._document??globalThis.document;
    doc?.body?.appendChild?.(element);
    return element;
  }
  async _onRender(){}
  _onClose(){}
  async render(options={}) {
    const context=await this._prepareContext(options);
    await this._preRender(context,options);
    if(!this.element) {
      this.element=await this._renderFrame(options);
      this._insertElement(this.element);
    }
    const result=await this._renderHTML(context,options);
    this._replaceHTML(result,this.element,options);
    this.rendered=true;
    await this._onRender(context,options);
    return this;
  }
  async close(options={}) {
    const el=this.element;
    this.rendered=false;
    el?.remove?.();
    this._onClose(options);
    this.element=null;
    this.parts={};
    return this;
  }
}

function resolveApplicationBase() {
  const api=globalThis.foundry?.applications?.api;
  if(api?.ApplicationV2&&api?.HandlebarsApplicationMixin)return api.HandlebarsApplicationMixin(api.ApplicationV2);
  return HeadlessApplicationBase;
}

export function createParticipantDrawerClass(Base=HeadlessApplicationBase) {
  return class ParticipantDrawer extends SheetLifecycleMixin(Base) {
    static DEFAULT_OPTIONS={
      id:DRAWER_APP_ID,
      tag:"div",
      classes:["ballistic-asphalt","ba-participant-drawer"],
      window:{frame:false,positioned:false},
      actions:{
        drawerFocus:{handler:ParticipantDrawer.#onDrawerFocus,buttons:[0,1,2]},
        drawerTarget:{handler:ParticipantDrawer.#onDrawerTarget,buttons:[0,1,2]},
        drawerNextMover:{handler:ParticipantDrawer.#onDrawerNextMover,buttons:[0]},
        drawerHoldMovement:{handler:ParticipantDrawer.#onDrawerHoldMovement,buttons:[0]},
        drawerJumpIn:{handler:ParticipantDrawer.#onDrawerJumpIn,buttons:[0]},
        drawerToggleStop:{handler:ParticipantDrawer.#onDrawerToggleStop,buttons:[0]},
        drawerNextPhase:{handler:ParticipantDrawer.#onDrawerNextPhase,buttons:[0]},
        drawerSkipEmpty:{handler:ParticipantDrawer.#onDrawerSkipEmpty,buttons:[0]},
        drawerRevealSpeeds:{handler:ParticipantDrawer.#onDrawerRevealSpeeds,buttons:[0]},
        drawerClose:{handler:ParticipantDrawer.#onDrawerClose,buttons:[0]},
        drawerToggleBlocker:{handler:ParticipantDrawer.#onDrawerToggleBlocker,buttons:[0]},
        drawerResolveBlocker:{handler:ParticipantDrawer.#onDrawerResolveBlocker,buttons:[0]}
      }
    };

    static PARTS={
      drawerContent:{template:"systems/ballistic-asphalt/templates/participant-drawer.hbs"}
    };

    constructor(options={}) {
      super(options);
      this.openerButton=options.openerButton??null;
      this.layoutMode=options.layoutMode==="narrow"?"narrow":"desktop";
      this._contextProvider=typeof options.getData==="function"?options.getData:(typeof options.contextProvider==="function"?options.contextProvider:null);
      this._dataSnapshot=options.data??null;
      this._regionLabelOverride=options.regionLabel??null;
      this._onFocusParticipant=typeof options.onFocusParticipant==="function"?options.onFocusParticipant:null;
      this._onTargetParticipant=typeof options.onTargetParticipant==="function"?options.onTargetParticipant:null;
      this._onResolveBlocker=typeof options.onResolveBlocker==="function"?options.onResolveBlocker:null;
      this._onToggleBlocker=typeof options.onToggleBlocker==="function"?options.onToggleBlocker:null;
      this._onHoldMovement=typeof options.onHoldMovement==="function"?options.onHoldMovement:null;
      this._onJumpIn=typeof options.onJumpIn==="function"?options.onJumpIn:null;
      this._onToggleStop=typeof options.onToggleStop==="function"?options.onToggleStop:null;
      this._onNextPhase=typeof options.onNextPhase==="function"?options.onNextPhase:null;
      this._onSkipEmpty=typeof options.onSkipEmpty==="function"?options.onSkipEmpty:null;
      this._onRevealSpeeds=typeof options.onRevealSpeeds==="function"?options.onRevealSpeeds:null;
      this._onDrawerClosed=typeof options.onClose==="function"?options.onClose:null;
      this._blockerExpanded=Boolean(options.blockerExpanded);
      this._lastFocusKey=null;
      this._lastFocusParticipantUuid="";
      this._pendingFocusRestore=false;
      this._lastContext=null;
      this._handledEvents=new WeakSet();
      this._closePromise=null;
      this._document=options.document??this._document??null;
    }

    _resolveDocument() {
      return this.element?.ownerDocument??this._document??this.openerButton?.ownerDocument??globalThis.document??null;
    }

    _regionLabel() {
      return this._regionLabelOverride||this._lastContext?.regionLabel||localize("BA.Drawer.RegionLabel",DRAWER_DEFAULT_REGION_LABEL);
    }

    setOpener(openerButton) {
      const next=openerButton??null;
      if(this.openerButton&&this.openerButton!==next)syncDrawerOpener(this.openerButton,null);
      this.openerButton=next;
      syncDrawerOpener(this.openerButton,this);
    }

    setData(data) {
      this._dataSnapshot=data??null;
    }

    announce(text) {
      return announceLiveText(this.element,text);
    }

    _hasFocus() {
      const doc=this._resolveDocument();
      const active=doc?.activeElement;
      if(!active||!this.element)return false;
      if(active===this.element)return true;
      return Boolean(this.element.contains?.(active)||active.closest?.(`[${DRAWER_APP_ROOT_ATTR}]`)===this.element);
    }

    _captureFocusIdentity() {
      const doc=this._resolveDocument();
      const active=doc?.activeElement;
      if(!active||!this.element)return null;
      if(active!==this.element&&!this.element.contains?.(active)&&active.closest?.(`[${DRAWER_APP_ROOT_ATTR}]`)!==this.element)return null;
      const key=active.dataset?.drawerFocusKey??active.getAttribute?.("data-drawer-focus-key")??null;
      const participantUuid=active.dataset?.participantUuid??active.getAttribute?.("data-participant-uuid")??"";
      if(key) {
        this._lastFocusKey=key;
        this._lastFocusParticipantUuid=participantUuid;
      } else if(participantUuid) {
        this._lastFocusParticipantUuid=participantUuid;
      }
      return {key:this._lastFocusKey,participantUuid:this._lastFocusParticipantUuid};
    }

    _resolveFocusTarget() {
      if(!this.element)return null;
      const findEnabled=selector=>{
        const candidate=this.element.querySelector?.(selector)??null;
        return candidate&&!isDisabledControl(candidate)?candidate:null;
      };
      if(this._lastFocusKey) {
        const exact=findEnabled(`[data-drawer-focus-key="${escapeSelectorValue(this._lastFocusKey)}"]`);
        if(exact)return exact;
      }
      if(this._lastFocusParticipantUuid) {
        const escaped=escapeSelectorValue(this._lastFocusParticipantUuid);
        const sibling=findEnabled(`[data-drawer-focus-key="row:${escaped}:drawerFocus"]`)
          ??findEnabled(`[data-drawer-focus-key="row:${escaped}:drawerTarget"]`);
        if(sibling)return sibling;
      }
      const fallbackSelectors=[
        '[data-action="drawerNextMover"]',
        '[data-drawer-row] [data-action="drawerFocus"]',
        '[data-drawer-row] [data-action="drawerTarget"]',
        '[data-action="drawerResolveBlocker"]',
        '[data-drawer-focus-key="drawerToggleBlocker"]',
        '[data-action="drawerClose"]'
      ];
      for(const selector of fallbackSelectors) {
        const candidate=findEnabled(selector);
        if(candidate)return candidate;
      }
      return this.element;
    }

    _restoreFocusIdentity({force=false}={}) {
      if(!this.element)return null;
      const doc=this._resolveDocument();
      const active=doc?.activeElement;
      if(!force&&active&&active!==doc?.body&&!this._hasFocus()&&active.isConnected!==false)return null;
      const target=this._resolveFocusTarget();
      if(!target||typeof target.focus!=="function")return null;
      target.focus({preventScroll:true});
      const key=target.dataset?.drawerFocusKey??target.getAttribute?.("data-drawer-focus-key")??null;
      const uuid=target.dataset?.participantUuid??target.getAttribute?.("data-participant-uuid")??"";
      if(key)this._lastFocusKey=key;
      this._lastFocusParticipantUuid=uuid;
      return target;
    }

    _restoreOpenerFocus() {
      const opener=this.openerButton;
      if(!opener||isDisabledControl(opener)||opener.isConnected===false)return false;
      if(typeof opener.focus==="function") {
        opener.focus({preventScroll:true});
        return true;
      }
      return false;
    }

    async _prepareContext(options={}) {
      const base=await super._prepareContext?.(options);
      const raw=this._contextProvider?await this._contextProvider(options):(this._dataSnapshot??{});
      const context=buildParticipantDrawerContext({
        ...raw,
        sheetId:raw?.sheetId??this.id??DRAWER_APP_ID,
        regionLabel:this._regionLabelOverride??raw?.regionLabel,
        blockerExpanded:raw?.blockerExpanded??this._blockerExpanded
      });
      this._lastContext=context;
      return {...(base??{}),...context};
    }

    async _preRender(context,options={}) {
      await super._preRender?.(context,options);
      if(this._hasFocus()) {
        this._captureFocusIdentity();
        this._pendingFocusRestore=true;
      } else if(options?.focusOnOpen) {
        this._pendingFocusRestore=true;
      }
    }

    async _renderFrame(options={}) {
      const frame=await super._renderFrame(options);
      frame.classList?.remove?.("application");
      frame.setAttribute?.(DRAWER_APP_ROOT_ATTR,"");
      frame.setAttribute?.("role","region");
      frame.setAttribute?.("aria-label",this._regionLabel());
      frame.setAttribute?.("data-keyboard-focus","true");
      frame.tabIndex=-1;
      return frame;
    }

    _insertElement(element) {
      placeDrawerElement(element,{mode:this.layoutMode,doc:this._resolveDocument()});
      return element;
    }

    reparent(mode,targets={}) {
      const hadFocus=this._hasFocus();
      if(hadFocus)this._captureFocusIdentity();
      this.layoutMode=mode==="narrow"?"narrow":"desktop";
      const result=this.element
        ?placeDrawerElement(this.element,{mode:this.layoutMode,doc:this._resolveDocument(),...targets})
        :{mode:this.layoutMode,container:null};
      syncDrawerOpener(this.openerButton,this);
      if(hadFocus)this._restoreFocusIdentity({force:true});
      return result;
    }

    _dispatchActionFromEvent(event) {
      if(event?.target?.closest?.("[data-ba-app-root]")!==this.element)return false;
      if(this._handledEvents.has(event))return false;
      const actionEl=event.target?.closest?.("[data-action]")??null;
      if(!actionEl||actionEl.closest?.("[data-ba-app-root]")!==this.element)return false;
      if(isDisabledControl(actionEl))return false;
      const actionName=actionEl.dataset?.action??actionEl.getAttribute?.("data-action")??"";
      if(!actionName||!actionName.startsWith("drawer")||DRAWER_RESERVED_ACTIONS.includes(actionName))return false;
      const actions=this.options?.actions??this.constructor.DEFAULT_OPTIONS?.actions??{};
      const entry=Object.hasOwn(actions,actionName)?actions[actionName]:null;
      const handler=typeof entry==="function"?entry:entry?.handler;
      const buttons=Array.isArray(entry?.buttons)?entry.buttons:[0];
      if(typeof handler!=="function"||!isPermittedMouseButton(event,buttons))return false;
      handler.call(this,event,actionEl);
      return true;
    }

    _onDrawerKeydown(event) {
      if(event?.target?.closest?.("[data-ba-app-root]")!==this.element)return;
      const key=event.key;
      const isSpace=key===" "||event.code==="Space"||event.keyCode===32||event.windowsVirtualKeyCode===32;
      if(key==="Escape") {
        event.preventDefault?.();
        event.stopPropagation?.();
        void closeDrawerSafely(this,{restoreOpenerFocus:true,reason:"escape"});
        return;
      }
      if(key==="Enter"||isSpace||key==="Tab") {
        // Isolate keydown bubbling from ancestor frameless apps without blocking native activation or Tab movement.
        event.stopPropagation?.();
      }
    }

    async _onRender(context,options={}) {
      await super._onRender(context,options);
      if(!this.element)return;
      this.element.classList?.remove?.("application");
      this.element.setAttribute?.(DRAWER_APP_ROOT_ATTR,"");
      this.element.setAttribute?.("role","region");
      this.element.setAttribute?.("aria-label",this._regionLabel());
      this.element.setAttribute?.("data-keyboard-focus","true");

      const handlePointer=event=>{
        if(event?.target?.closest?.("[data-ba-app-root]")!==this.element)return;
        event.stopPropagation?.();
        if(this._handledEvents.has(event))return;
        this._dispatchActionFromEvent(event);
      };
      this.domScope.on(this.element,"click",handlePointer);
      this.domScope.on(this.element,"auxclick",handlePointer);
      this.domScope.on(this.element,"contextmenu",event=>{
        if(event?.target?.closest?.("[data-ba-app-root]")!==this.element)return;
        event.stopPropagation?.();
        const actionEl=event.target?.closest?.("[data-action]")??null;
        if(!actionEl||actionEl.closest?.("[data-ba-app-root]")!==this.element||isDisabledControl(actionEl))return;
        const actionName=actionEl.dataset?.action??actionEl.getAttribute?.("data-action")??"";
        const actions=this.options?.actions??this.constructor.DEFAULT_OPTIONS?.actions??{};
        const entry=Object.hasOwn(actions,actionName)?actions[actionName]:null;
        const buttons=Array.isArray(entry?.buttons)?entry.buttons:[0];
        if(buttons.includes(2))event.preventDefault?.();
      });
      this.domScope.on(this.element,"keydown",event=>this._onDrawerKeydown(event));
      this.domScope.on(this.element,"focusin",event=>{
        if(event?.target?.closest?.("[data-ba-app-root]")!==this.element)return;
        this._captureFocusIdentity();
      });

      const details=this.element.querySelector?.("[data-drawer-blocker-details]");
      if(details) {
        this.domScope.on(details,"toggle",event=>{
          const expanded=Boolean(details.open);
          if(expanded===this._blockerExpanded)return;
          this._blockerExpanded=expanded;
          this._onToggleBlocker?.({expanded,event,target:details});
        });
      }

      syncDrawerOpener(this.openerButton,this);

      if(this._pendingFocusRestore||options?.focusOnOpen) {
        this._pendingFocusRestore=false;
        this._restoreFocusIdentity({force:Boolean(options?.focusOnOpen)});
      }
    }

    async close(options={}) {
      if(this._closePromise)return this._closePromise;
      const shouldRestoreFocus=Boolean(options?.restoreOpenerFocus||this._hasFocus());
      if(!this.rendered&&!this.element) {
        syncDrawerOpener(this.openerButton,this);
        this._disposeLifecycle();
        if(shouldRestoreFocus)this._restoreOpenerFocus();
        return this;
      }
      const closeOptions={...options,animate:false};
      const run=(async()=>{
        try {
          return await super.close(closeOptions);
        } finally {
          this._closePromise=null;
          if(!this.rendered) {
            if(this.element?.isConnected)this.element.remove?.();
            syncDrawerOpener(this.openerButton,this);
            if(shouldRestoreFocus)this._restoreOpenerFocus();
            this._onDrawerClosed?.({drawer:this,reason:options?.reason??"close"});
          }
        }
      })();
      this._closePromise=run;
      return run;
    }

    _onClose(options={}) {
      syncDrawerOpener(this.openerButton,this);
      return super._onClose?.(options);
    }

    static #onDrawerFocus(event,target) {
      if(event?.target?.closest?.("[data-ba-app-root]")!==this.element)return;
      if(this._handledEvents.has(event)||event?.type==="contextmenu")return;
      const actionEl=target??event.target?.closest?.("[data-action]")??null;
      if(isDisabledControl(actionEl)||!isPermittedMouseButton(event,[0,1,2]))return;
      this._handledEvents.add(event);
      const uuid=actionEl?.dataset?.participantUuid??actionEl?.getAttribute?.("data-participant-uuid")??"";
      const tokenUuid=actionEl?.dataset?.tokenUuid??actionEl?.getAttribute?.("data-token-uuid")??"";
      this._lastFocusKey=actionEl?.dataset?.drawerFocusKey??(uuid?`row:${uuid}:drawerFocus`:this._lastFocusKey);
      this._lastFocusParticipantUuid=uuid;
      const detail={uuid,tokenUuid,event,target:actionEl,button:Number.isInteger(event.button)?event.button:0};
      if(this._onFocusParticipant)this._onFocusParticipant(detail);
      else defaultFocusParticipant(detail);
    }

    static #onDrawerTarget(event,target) {
      if(event?.target?.closest?.("[data-ba-app-root]")!==this.element)return;
      if(this._handledEvents.has(event)||event?.type==="contextmenu")return;
      const actionEl=target??event.target?.closest?.("[data-action]")??null;
      if(isDisabledControl(actionEl)||!isPermittedMouseButton(event,[0,1,2]))return;
      this._handledEvents.add(event);
      const uuid=actionEl?.dataset?.participantUuid??actionEl?.getAttribute?.("data-participant-uuid")??"";
      const tokenUuid=actionEl?.dataset?.tokenUuid??actionEl?.getAttribute?.("data-token-uuid")??"";
      this._lastFocusKey=actionEl?.dataset?.drawerFocusKey??(uuid?`row:${uuid}:drawerTarget`:this._lastFocusKey);
      this._lastFocusParticipantUuid=uuid;
      const detail={uuid,tokenUuid,event,target:actionEl,button:Number.isInteger(event.button)?event.button:0};
      if(this._onTargetParticipant)this._onTargetParticipant(detail);
      else defaultTargetParticipant(detail);
    }

    static #onDrawerNextMover(event,target) {
      if(event?.target?.closest?.("[data-ba-app-root]")!==this.element)return;
      if(this._handledEvents.has(event))return;
      const actionEl=target??event.target?.closest?.("[data-action]")??null;
      if(isDisabledControl(actionEl)||!isPermittedMouseButton(event,[0]))return;
      this._handledEvents.add(event);
      const uuid=actionEl?.dataset?.participantUuid||actionEl?.getAttribute?.("data-participant-uuid")||this._lastContext?.nextOwedMover?.uuid||"";
      const tokenUuid=actionEl?.dataset?.tokenUuid||actionEl?.getAttribute?.("data-token-uuid")||this._lastContext?.nextOwedMover?.tokenUuid||"";
      if(!uuid)return;
      this._lastFocusKey="drawerNextMover";
      this._lastFocusParticipantUuid=uuid;
      const detail={uuid,tokenUuid,event,target:actionEl,source:"drawerNextMover",button:Number.isInteger(event.button)?event.button:0};
      if(this._onFocusParticipant)this._onFocusParticipant(detail);
      else defaultFocusParticipant(detail);
    }

    static #onDrawerClose(event,target) {
      if(event?.target?.closest?.("[data-ba-app-root]")!==this.element)return;
      if(this._handledEvents.has(event))return;
      const actionEl=target??event.target?.closest?.("[data-action]")??null;
      if(isDisabledControl(actionEl)||!isPermittedMouseButton(event,[0]))return;
      this._handledEvents.add(event);
      void closeDrawerSafely(this,{restoreOpenerFocus:true,reason:"drawerClose"});
    }

    static #onDrawerToggleBlocker(event,target) {
      if(event?.target?.closest?.("[data-ba-app-root]")!==this.element)return;
      if(this._handledEvents.has(event))return;
      const actionEl=target??event.target?.closest?.("[data-action]")??null;
      if(isDisabledControl(actionEl)||!isPermittedMouseButton(event,[0]))return;
      this._handledEvents.add(event);
      const details=this.element?.querySelector?.("[data-drawer-blocker-details]");
      this._lastFocusKey="drawerToggleBlocker";
      this._lastFocusParticipantUuid="";
      if(actionEl?.tagName==="SUMMARY"&&details) {
        this._blockerExpanded=!details.open;
      } else {
        this._blockerExpanded=!this._blockerExpanded;
        if(details)details.open=this._blockerExpanded;
      }
      this._onToggleBlocker?.({expanded:this._blockerExpanded,event,target:actionEl});
    }

    static #onDrawerResolveBlocker(event,target) {
      if(event?.target?.closest?.("[data-ba-app-root]")!==this.element)return;
      if(this._handledEvents.has(event))return;
      const actionEl=target??event.target?.closest?.("[data-action]")??null;
      if(isDisabledControl(actionEl)||!isPermittedMouseButton(event,[0]))return;
      this._handledEvents.add(event);
      this._lastFocusKey="drawerResolveBlocker";
      this._lastFocusParticipantUuid="";
      const blockerId=actionEl?.dataset?.blockerId??actionEl?.getAttribute?.("data-blocker-id")??"";
      const action=actionEl?.dataset?.blockerAction??actionEl?.getAttribute?.("data-blocker-action")??"";
      this._onResolveBlocker?.({blockerId,action,event,target:actionEl});
    }

    static #onDrawerHoldMovement(event,target) {
      if(event?.target?.closest?.("[data-ba-app-root]")!==this.element)return;
      if(this._handledEvents.has(event))return;
      const actionEl=target??event.target?.closest?.("[data-action]")??null;
      if(isDisabledControl(actionEl)||!isPermittedMouseButton(event,[0]))return;
      this._handledEvents.add(event);
      const uuid=actionEl?.dataset?.participantUuid??actionEl?.getAttribute?.("data-participant-uuid")??"";
      this._onHoldMovement?.({uuid,event,target:actionEl});
    }

    static #onDrawerJumpIn(event,target) {
      if(event?.target?.closest?.("[data-ba-app-root]")!==this.element)return;
      if(this._handledEvents.has(event))return;
      const actionEl=target??event.target?.closest?.("[data-action]")??null;
      if(isDisabledControl(actionEl)||!isPermittedMouseButton(event,[0]))return;
      this._handledEvents.add(event);
      const uuid=actionEl?.dataset?.participantUuid??actionEl?.getAttribute?.("data-participant-uuid")??"";
      this._onJumpIn?.({uuid,event,target:actionEl});
    }

    static #onDrawerToggleStop(event,target) {
      if(event?.target?.closest?.("[data-ba-app-root]")!==this.element)return;
      if(this._handledEvents.has(event))return;
      const actionEl=target??event.target?.closest?.("[data-action]")??null;
      if(isDisabledControl(actionEl)||!isPermittedMouseButton(event,[0]))return;
      this._handledEvents.add(event);
      const uuid=actionEl?.dataset?.participantUuid??actionEl?.getAttribute?.("data-participant-uuid")??"";
      const phase=Number(actionEl?.dataset?.phase??actionEl?.getAttribute?.("data-phase")??0);
      if(!uuid||!Number.isInteger(phase)||phase<1)return;
      this._onToggleStop?.({uuid,phase,event,target:actionEl});
    }

    static #onDrawerNextPhase(event,target) {
      if(event?.target?.closest?.("[data-ba-app-root]")!==this.element)return;
      if(this._handledEvents.has(event))return;
      const actionEl=target??event.target?.closest?.("[data-action]")??null;
      if(isDisabledControl(actionEl)||!isPermittedMouseButton(event,[0]))return;
      this._handledEvents.add(event);
      this._onNextPhase?.({event,target:actionEl});
    }

    static #onDrawerSkipEmpty(event,target) {
      if(event?.target?.closest?.("[data-ba-app-root]")!==this.element)return;
      if(this._handledEvents.has(event))return;
      const actionEl=target??event.target?.closest?.("[data-action]")??null;
      if(isDisabledControl(actionEl)||!isPermittedMouseButton(event,[0]))return;
      this._handledEvents.add(event);
      this._onSkipEmpty?.({event,target:actionEl});
    }

    static #onDrawerRevealSpeeds(event,target) {
      if(event?.target?.closest?.("[data-ba-app-root]")!==this.element)return;
      if(this._handledEvents.has(event))return;
      const actionEl=target??event.target?.closest?.("[data-action]")??null;
      if(isDisabledControl(actionEl)||!isPermittedMouseButton(event,[0]))return;
      this._handledEvents.add(event);
      this._onRevealSpeeds?.({event,target:actionEl});
    }
  };
}

export class ParticipantDrawerApp extends createParticipantDrawerClass(resolveApplicationBase()) {}
