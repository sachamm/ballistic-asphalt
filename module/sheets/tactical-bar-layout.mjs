// SPDX-License-Identifier: GPL-3.0-only
// Tactical Bar layout geometry, Row 1/Row 2 folding, camera-aware Tray capacity,
// docked expanded-panel insets, recovery controls, and DOM observers (Spec v10.1 §§3.1, 7.4–7.5, #866).
import {BODY_DOCK_CLASS,BODY_DOCK_CSS_VARS} from "./sheet-lifecycle.mjs";

export const DESKTOP_MIN_WIDTH_REM=48;
export const DESKTOP_MIN_HEIGHT_REM=44;
export const STANDARD_BAR_HEIGHT_PX=114;
export const COMPACT_BAR_HEIGHT_PX=62;
export const COLLAPSED_DOCK_BAR_REM=2.75;
export const TRAY_MAX_HEIGHT_REM=20;
export const TRAY_FALLBACK_THRESHOLD_REM=10;
export const TRAY_HYSTERESIS_REM=1;
export const TRAY_GAP_REM=0.5;
export const EXPANDED_PANEL_MIN_FREE_REM=5.5;
export const VERTICAL_DOCK_MIN_VIEWPORT_REM=28;
export const VERTICAL_DOCK_MIN_REMAINING_REM=18;
export const ROW1_MORE_BUTTON_REM=4.75;
export const HORIZONTAL_CLEARANCE_PX=16;

export const DOCK_FOCUS_COLLAPSE_SELECTORS=Object.freeze([
  "#chat-message","#hotbar","#players-active","#players-inactive","#players",
  "#scene-controls","#scene-navigation","#camera-views .user-controls"
]);

const ROW1_FOLDABLES=Object.freeze([
  // For the five pips of a Classic turn; the ten of a Deluxe turn take 1.25 rem more for each.
  Object.freeze({id:"phasePips",rem:5}),
  Object.freeze({id:"wireframe",rem:5.5}),
  Object.freeze({id:"statusChip",rem:7.375})
]);

const DESKTOP_BAR_STYLE_PROPS=Object.freeze(["width","margin-left","margin-right","align-self","max-width","--ba-tray-max-height"]);
const roundPx=v=>Math.round(Number(v)*1000)/1000;
const clamp=(min,v,max)=>Math.min(max,Math.max(min,v));
const finiteOr=(v,fb)=>Number.isFinite(Number(v))?Number(v):fb;

function normalizeRect(rect) {
  if(!rect||typeof rect!=="object")return null;
  const left=finiteOr(rect.left,0),top=finiteOr(rect.top,0);
  const width=Number.isFinite(rect.width)?Math.max(0,rect.width):Math.max(0,finiteOr(rect.right,left)-left);
  const height=Number.isFinite(rect.height)?Math.max(0,rect.height):Math.max(0,finiteOr(rect.bottom,top)-top);
  const right=Number.isFinite(rect.right)?rect.right:left+width;
  const bottom=Number.isFinite(rect.bottom)?rect.bottom:top+height;
  return {left,top,right,bottom,width,height};
}

function cameraDockMetrics(cameraDock,vh) {
  const visible=Boolean(cameraDock?.visible);
  const orientation=visible?(cameraDock.orientation??null):null;
  const rect=visible?normalizeRect(cameraDock.rect):null;
  const minimized=Boolean(cameraDock?.minimized);
  let bottomCameraHeight=0,topInset=0,horizontalSide=null;
  if(visible&&orientation==="horizontal"&&rect) {
    horizontalSide=cameraDock.side??(((rect.top+rect.bottom)/2)<vh/2?"top":"bottom");
    if(horizontalSide==="top")topInset=Math.max(0,rect.bottom);
    else bottomCameraHeight=Math.max(0,rect.height);
  }
  const key=visible&&rect
    ?`${orientation}:${horizontalSide??""}:${minimized?1:0}:${Math.round(rect.left)},${Math.round(rect.top)},${Math.round(rect.width)},${Math.round(rect.height)}`
    :"none";
  return {visible,orientation,rect,minimized,bottomCameraHeight,topInset,key};
}

/** Progressive Row 1 folding: phasePips (5rem) -> wireframe -> statusChip, reserving More (4.75rem). */
export function computeRow1Folding({
  availableWidthPx=768,rootPx=16,isGM=false,phases=5,mandatoryWidthPx,foldableWidths={},moreButtonRem=ROW1_MORE_BUTTON_REM
}={}) {
  const root=Math.max(1,finiteOr(rootPx,16)),budget=Math.max(0,finiteOr(availableWidthPx,0));
  const mandatory=Number.isFinite(mandatoryWidthPx)?Math.max(0,mandatoryWidthPx):(8.5+6.5+5+(isGM?4:0))*root;
  const morePx=Math.max(0,finiteOr(moreButtonRem,ROW1_MORE_BUTTON_REM))*root;
  const baseVisible=["name","gateBadge","order",...(isGM?["gm"]:[])];
  const foldables=ROW1_FOLDABLES.map(item=>({
    id:item.id,
    widthPx:Number.isFinite(foldableWidths[item.id])?Math.max(0,foldableWidths[item.id]):(item.rem+(item.id==="phasePips"?Math.max(0,phases-5)*1.25:0))*root
  }));
  const full=mandatory+foldables.reduce((s,i)=>s+i.widthPx,0);
  if(full<=budget) {
    return {
      visible:[...baseVisible,...foldables.map(i=>i.id)],folded:[],showMore:false,
      mandatoryWidthPx:roundPx(mandatory),usedWidthPx:roundPx(full),remainingWidthPx:roundPx(budget-full),
      fitsMandatory:true,needsCompact:false
    };
  }
  const folded=[],kept=[...foldables];
  let used=full;
  while(kept.length) {
    folded.push(kept.shift().id);
    used=mandatory+morePx+kept.reduce((s,i)=>s+i.widthPx,0);
    if(used<=budget)break;
  }
  const fitsMandatory=used<=budget;
  return {
    visible:[...baseVisible,...kept.map(i=>i.id),"more"],folded,showMore:folded.length>0,
    mandatoryWidthPx:roundPx(mandatory),usedWidthPx:roundPx(used),remainingWidthPx:roundPx(budget-used),
    fitsMandatory,needsCompact:!fitsMandatory
  };
}

/** Responsive Row 2 folding: solo/pedestrian 1 tab + 4-5 verbs; multi-crew 2 tabs <= 48rem, 3 tabs >= 56rem. */
export function computeRow2Folding({
  availableWidthPx=768,rootPx=16,crewCount=1,isPedestrian=false,verbCount,
  crewTabRem=5.5,overflowRem=2.75,verbRem=5,allActionsRem=6.25
}={}) {
  const root=Math.max(1,finiteOr(rootPx,16)),budget=Math.max(0,finiteOr(availableWidthPx,0));
  const totalCrew=isPedestrian?1:Math.max(1,Math.floor(finiteOr(crewCount,1)));
  const multiCrew=!isPedestrian&&totalCrew>1;
  const maxVerbs=Number.isFinite(verbCount)?Math.max(1,Math.floor(verbCount)):(multiCrew?3:4);
  const crewTabPx=Math.max(1,finiteOr(crewTabRem,5.5))*root;
  const overflowPx=Math.max(1,finiteOr(overflowRem,2.75))*root;
  const verbPx=Math.max(1,finiteOr(verbRem,5))*root;
  const allActionsPx=Math.max(1,finiteOr(allActionsRem,6.25))*root;

  let visibleCrewTabs=multiCrew?(budget>=56*root?Math.min(totalCrew,3):Math.min(totalCrew,2)):1;
  let visibleVerbs=maxVerbs,showAllActions=multiCrew;
  const calc=(t,v,all)=>t*crewTabPx+(totalCrew>t?overflowPx:0)+v*verbPx+(all?allActionsPx:0);
  let used=calc(visibleCrewTabs,visibleVerbs,showAllActions);
  while(used>budget&&(visibleVerbs>1||visibleCrewTabs>1)) {
    if(visibleVerbs>1){visibleVerbs--;showAllActions=true;}else visibleCrewTabs--;
    used=calc(visibleCrewTabs,visibleVerbs,showAllActions);
  }
  const fitsMandatory=used<=budget,overflowCrewCount=Math.max(0,totalCrew-visibleCrewTabs);
  return {
    visibleCrewTabs,overflowCrewCount,showCrewOverflow:overflowCrewCount>0,
    visibleVerbs,foldedVerbs:Math.max(0,maxVerbs-visibleVerbs),showAllActions,
    usedWidthPx:roundPx(used),remainingWidthPx:roundPx(budget-used),
    fitsMandatory,needsCompact:!fitsMandatory,wrap:!fitsMandatory
  };
}

/** Exceptional insufficient-space recovery controls for docked expanded panel (Spec §3.1, Watchpoints 2, 4, 5). */
export function resolveSpaceRecoveryControls({
  docked=true,panelOpen=true,viewportWidthPx=320,viewportHeightPx=256,rootPx=16,restingBarHeightPx,cameraDock=null
}={}) {
  const root=Math.max(1,finiteOr(rootPx,16)),vw=Math.max(0,finiteOr(viewportWidthPx,0)),vh=Math.max(0,finiteOr(viewportHeightPx,0));
  const resting=Math.max(0,Number.isFinite(restingBarHeightPx)?restingBarHeightPx:COLLAPSED_DOCK_BAR_REM*root);
  const minFreePx=EXPANDED_PANEL_MIN_FREE_REM*root;
  const cam=cameraDockMetrics(cameraDock,vh);
  const freePx=vh-(resting+cam.bottomCameraHeight)-cam.topInset;
  const remainingWidthPx=vw-(cam.visible&&cam.orientation==="vertical"&&cam.rect?cam.rect.width:0);
  const make=(insufficientSpace,reason,canMinimize,canCollapse,reqFocus)=>({
    insufficientSpace,reason,freePx:roundPx(freePx),minFreePx:roundPx(minFreePx),remainingWidthPx:roundPx(remainingWidthPx),
    canMinimizeCameraDock:canMinimize,canCollapsePanel:canCollapse,
    controls:[
      ...(canMinimize?[{id:"minimizeCameraDock",action:"minimizeCameraDock",label:"Minimize camera dock"}]:[]),
      ...(canCollapse?[{id:"collapsePanel",action:"collapsePanel",label:"Collapse panel"}]:[])
    ],
    requiresFocusCollapseForCamera:reqFocus
  });
  if(!docked||!panelOpen)return make(false,null,false,false,false);
  if(cam.visible&&cam.orientation==="horizontal"&&freePx<minFreePx) {
    return make(true,cam.minimized?"horizontal-camera-dock-minimized":"horizontal-camera-dock",!cam.minimized,true,true);
  }
  if(cam.visible&&cam.orientation==="vertical"&&(vw<VERTICAL_DOCK_MIN_VIEWPORT_REM*root||remainingWidthPx<VERTICAL_DOCK_MIN_REMAINING_REM*root)) {
    return make(true,vw<VERTICAL_DOCK_MIN_VIEWPORT_REM*root?"vertical-camera-dock-narrow-viewport":"vertical-camera-dock-narrow-remaining",false,true,true);
  }
  if(freePx<minFreePx)return make(true,"viewport-height",false,true,false);
  return make(false,null,false,false,false);
}

/** Computes `[data-ba-dock-panel]` dynamic `--ba-expanded-max-height`, bottom offset, and live-midpoint vertical insets. */
export function computeExpandedDockPanel({
  viewportWidthPx=320,viewportHeightPx=256,rootPx=16,restingBarHeightPx,cameraDock=null,panelOpen=true
}={}) {
  const root=Math.max(1,finiteOr(rootPx,16)),vw=Math.max(0,finiteOr(viewportWidthPx,0)),vh=Math.max(0,finiteOr(viewportHeightPx,0));
  const restingHeight=Math.max(0,Number.isFinite(restingBarHeightPx)?restingBarHeightPx:COLLAPSED_DOCK_BAR_REM*root);
  const cam=cameraDockMetrics(cameraDock,vh);
  const candidateBottom=restingHeight+cam.bottomCameraHeight;
  const freePx=vh-candidateBottom-cam.topInset,minFreePx=EXPANDED_PANEL_MIN_FREE_REM*root;
  const horizontalFits=freePx>=minFreePx;

  let leftInsetPx=0,rightInsetPx=0,verticalFits=false,verticalSide=null;
  if(cam.visible&&cam.orientation==="vertical"&&cam.rect) {
    const remainingWidth=vw-cam.rect.width;
    if(vw>=VERTICAL_DOCK_MIN_VIEWPORT_REM*root&&remainingWidth>=VERTICAL_DOCK_MIN_REMAINING_REM*root) {
      verticalFits=true;
      if((cam.rect.left+cam.rect.right)/2<vw/2){verticalSide="left";leftInsetPx=Math.max(0,cam.rect.right);}
      else {verticalSide="right";rightInsetPx=Math.max(0,vw-cam.rect.left);}
    }
  }

  const cap85=Math.max(0,0.85*vh-restingHeight);
  const bottomOffsetPx=horizontalFits?candidateBottom:restingHeight;
  const maxHeightPx=Math.max(0,Math.min(cap85,horizontalFits?freePx:vh-restingHeight));
  const recovery=resolveSpaceRecoveryControls({
    docked:true,panelOpen,viewportWidthPx:vw,viewportHeightPx:vh,rootPx:root,restingBarHeightPx:restingHeight,cameraDock
  });
  const cssVars={
    "--ba-expanded-bottom-offset":`${roundPx(bottomOffsetPx)}px`,
    "--ba-expanded-left-inset":`${roundPx(leftInsetPx)}px`,
    "--ba-expanded-right-inset":`${roundPx(rightInsetPx)}px`,
    "--ba-expanded-max-height":`${roundPx(maxHeightPx)}px`
  };
  return {
    panelOpen:Boolean(panelOpen),restingHeightPx:roundPx(restingHeight),bottomOffsetPx:roundPx(bottomOffsetPx),
    leftInsetPx:roundPx(leftInsetPx),rightInsetPx:roundPx(rightInsetPx),maxHeightPx:roundPx(maxHeightPx),
    freePx:roundPx(freePx),minFreePx:roundPx(minFreePx),horizontalFits,verticalFits,verticalSide,
    panelTopMinPx:roundPx(Math.max(0,vh-bottomOffsetPx-maxHeightPx)),recovery,cssVars
  };
}

/** Pure Tactical Bar layout engine: obstruction-aware LTR/RTL desktop placement, camera-aware Tray capacity, hysteresis, latch/un-latch, and docked metrics. */
export function computeTacticalBarLayout({
  viewportWidthPx=1280,viewportHeightPx=720,rootPx=16,uiScale=1,direction="ltr",documentDirection,
  interfaceRect=null,uiBottomRect=null,barRect=null,hotbarStackHeightPx,occupiedTopBottomPx=0,
  leftObstructions={},rightObstructions={},cameraDock=null,drawerOpen=false,panelOpen=false,
  preferredDensity="standard",isGM=false,phases=5,crewCount=1,isPedestrian=false,
  measuredRestingBarHeightPx=null,measuredDockHeightPx=null,previousState=null,
  reEvaluateUnlatch=false,forceCollapsedDockBar=false
}={}) {
  const root=Math.max(1,finiteOr(rootPx,16)),scale=Math.max(0.1,finiteOr(uiScale,1));
  const vw=Math.max(0,finiteOr(viewportWidthPx,0)),vh=Math.max(0,finiteOr(viewportHeightPx,0));
  const dir=direction==="rtl"?"rtl":"ltr",docDir=(documentDirection??dir)==="rtl"?"rtl":"ltr";
  const cam=cameraDockMetrics(cameraDock,vh);

  const providedInterface=normalizeRect(interfaceRect);
  const rawInterface=providedInterface??{left:0,top:0,right:vw,bottom:vh,width:vw,height:vh};
  const wasDocked=previousState?.mode==="docked";
  const restorePaddingPx=wasDocked&&providedInterface?Math.max(0,finiteOr(previousState?.appliedDockPaddingPx,0)):0;
  const effBottom=restorePaddingPx>0?Math.min(vh,rawInterface.bottom+restorePaddingPx):rawInterface.bottom;
  const effInterface={
    left:rawInterface.left,top:rawInterface.top,right:rawInterface.right,bottom:effBottom,
    width:rawInterface.width,height:Math.max(0,effBottom-rawInterface.top)
  };

  const defBottomW=effInterface.width*0.6*scale,defBottomL=effInterface.left+(effInterface.width-defBottomW)/2;
  const bottomRect=normalizeRect(uiBottomRect)??{
    left:defBottomL,top:effInterface.top+effInterface.height*0.5,right:defBottomL+defBottomW,
    bottom:effInterface.bottom,width:defBottomW,height:effInterface.height*0.5
  };

  const hotbarPx=Number.isFinite(hotbarStackHeightPx)?Math.max(0,hotbarStackHeightPx):144*scale;
  const occupiedTop=Math.max(0,finiteOr(occupiedTopBottomPx,0));
  const gapPx=TRAY_GAP_REM*root*scale,rawBarRect=normalizeRect(barRect),liveBarRect=rawBarRect&&rawBarRect.width>0&&rawBarRect.height>0?rawBarRect:null;
  const viewportDocked=vw<DESKTOP_MIN_WIDTH_REM*root||vh<DESKTOP_MIN_HEIGHT_REM*root;
  const shortWide=vw>=DESKTOP_MIN_WIDTH_REM*root&&vh<DESKTOP_MIN_HEIGHT_REM*root;
  const tinyViewport=(vw<=20*root&&vh<=16*root)||vh<20*root;

  const estBarTop=liveBarRect&&!wasDocked?(liveBarRect.bottom-STANDARD_BAR_HEIGHT_PX*scale):(effInterface.bottom-hotbarPx-STANDARD_BAR_HEIGHT_PX*scale);
  const estTrayTop=Math.max(effInterface.top,estBarTop-gapPx-TRAY_MAX_HEIGHT_REM*root*scale);
  const bandBottom=effInterface.bottom-hotbarPx;

  const collectRects=(lists,requireVert=false)=>{
    const out=[];
    for(const item of lists) {
      for(const raw of Array.isArray(item)?item:item?[item]:[]) {
        const r=normalizeRect(raw);
        if(!r||r.width<=0||r.height<=0)continue;
        if(requireVert&&!(r.bottom>estTrayTop&&r.top<bandBottom))continue;
        out.push(r);
      }
    }
    return out;
  };
  const leftRects=[
    ...collectRects([leftObstructions.sceneControls,leftObstructions.playersActive,leftObstructions.playersExpanded!==false?leftObstructions.playersInactive:null]),
    ...collectRects([leftObstructions.sceneNavigation],true)
  ];
  const leftLimitPx=(leftRects.length?Math.max(...leftRects.map(r=>r.right)):effInterface.left)+HORIZONTAL_CLEARANCE_PX*scale;

  const rightRects=collectRects([
    rightObstructions.sidebarContent,rightObstructions.sidebarTabs,
    rightObstructions.chatLogVisible!==false?rightObstructions.uiRightColumn1:null,
    drawerOpen?rightObstructions.participantDrawer:null
  ]);
  const rightLimitPx=(rightRects.length?Math.min(...rightRects.map(r=>r.left)):effInterface.right)-HORIZONTAL_CLEARANCE_PX*scale;

  const availableHorizontalScreenPx=rightLimitPx-leftLimitPx;
  const localAvailableWidthPx=Math.max(0,availableHorizontalScreenPx/scale);
  const maxBarRem=!isPedestrian&&crewCount>1?56:DESKTOP_MIN_WIDTH_REM;
  const desktopBarScreenWidth=Math.min(maxBarRem*root*scale,Math.max(0,availableHorizontalScreenPx));
  const localBarWidthPx=desktopBarScreenWidth/scale;

  const row1=computeRow1Folding({availableWidthPx:localBarWidthPx,rootPx:root,isGM,phases});
  const row2=computeRow2Folding({availableWidthPx:localBarWidthPx,rootPx:root,crewCount,isPedestrian});
  const horizontalInsufficient=availableHorizontalScreenPx<=0||!row1.fitsMandatory||!row2.fitsMandatory;

  const topBound=Math.max(effInterface.top+0.35*effInterface.height,occupiedTop+2*root*scale);
  const trayForBar=targetLocalH=>{
    const targetTop=liveBarRect&&!wasDocked
      ?liveBarRect.top+((liveBarRect.height/scale)-targetLocalH)*scale
      :effInterface.bottom-hotbarPx-targetLocalH*scale;
    const avail=targetTop-gapPx-topBound;
    return {
      localUnclampedPx:Math.max(0,avail/scale),
      localClampedPx:Math.min(TRAY_MAX_HEIGHT_REM*root,Math.max(0,avail/scale))
    };
  };
  const standardTray=trayForBar(STANDARD_BAR_HEIGHT_PX),compactTray=trayForBar(COMPACT_BAR_HEIGHT_PX);
  const entryPx=TRAY_FALLBACK_THRESHOLD_REM*root,exitPx=(TRAY_FALLBACK_THRESHOLD_REM+TRAY_HYSTERESIS_REM)*root;

  const wasDrawerLatched=Boolean(previousState?.drawerFallbackLatched);
  const wasCompact=previousState?.density==="compact"&&preferredDensity!=="compact";
  const wasTrayDocked=wasDocked&&previousState?.fallbackReason==="tray-height";
  const shouldUnlatch=Boolean(reEvaluateUnlatch||(wasDrawerLatched&&!drawerOpen));

  let mode="desktop",density=preferredDensity==="compact"?"compact":"standard",fallbackReason=null,drawerFallbackLatched=false;
  if(viewportDocked) {
    mode="docked";fallbackReason="viewport";if(shortWide)density="compact";
    drawerFallbackLatched=Boolean(wasDrawerLatched&&drawerOpen);
  } else if(wasDrawerLatched&&drawerOpen) {
    mode="docked";fallbackReason="drawer-narrow";drawerFallbackLatched=true;
  } else if(horizontalInsufficient) {
    mode="docked";fallbackReason=drawerOpen?"drawer-narrow":(docDir==="rtl"?"rtl-narrow":"horizontal-narrow");drawerFallbackLatched=Boolean(drawerOpen);
  } else {
    const standardNeed=(wasCompact||wasTrayDocked)&&!shouldUnlatch?exitPx:entryPx;
    const compactNeed=wasTrayDocked&&!shouldUnlatch?exitPx:entryPx;
    if(preferredDensity!=="compact"&&standardTray.localUnclampedPx>=standardNeed){mode="desktop";density="standard";}
    else if(compactTray.localUnclampedPx>=compactNeed){mode="desktop";density="compact";fallbackReason=preferredDensity==="compact"?null:"tray-compact";}
    else {mode="docked";density="compact";fallbackReason="tray-height";}
  }

  const activeTray=density==="compact"?compactTray:standardTray;
  const activeBarLocalH=density==="compact"?COMPACT_BAR_HEIGHT_PX:STANDARD_BAR_HEIGHT_PX;

  let desktop=null;
  if(mode==="desktop") {
    const x=clamp(leftLimitPx,(bottomRect.left+bottomRect.right)/2-desktopBarScreenWidth/2,rightLimitPx-desktopBarScreenWidth);
    const marginLeftLocalPx=dir==="ltr"?(x-bottomRect.left)/scale:0;
    const marginRightLocalPx=dir==="rtl"?(bottomRect.right-x-desktopBarScreenWidth)/scale:0;
    const trayMaxHeightCss=`min(${TRAY_MAX_HEIGHT_REM}rem, ${roundPx(activeTray.localUnclampedPx)}px)`;
    desktop={
      direction:dir,widthScreenPx:roundPx(desktopBarScreenWidth),widthLocalPx:roundPx(localBarWidthPx),
      xScreenPx:roundPx(x),leftLimitPx:roundPx(leftLimitPx),rightLimitPx:roundPx(rightLimitPx),
      marginLeftLocalPx:roundPx(marginLeftLocalPx),marginRightLocalPx:roundPx(marginRightLocalPx),
      trayMaxHeightLocalPx:roundPx(activeTray.localClampedPx),trayUnclampedLocalPx:roundPx(activeTray.localUnclampedPx),
      trayMaxHeightCss,
      barStyle:{alignSelf:"flex-start",maxWidth:"none",width:`${roundPx(localBarWidthPx)}px`,marginLeft:`${roundPx(marginLeftLocalPx)}px`,marginRight:`${roundPx(marginRightLocalPx)}px`}
    };
  }

  let docked=null;
  if(mode==="docked") {
    const collapsedDockBar=Boolean(forceCollapsedDockBar||tinyViewport);
    const defaultResting=collapsedDockBar?COLLAPSED_DOCK_BAR_REM*root:(shortWide?COMPACT_BAR_HEIGHT_PX:COLLAPSED_DOCK_BAR_REM*root);
    const restingBarHeightPx=collapsedDockBar?COLLAPSED_DOCK_BAR_REM*root:Math.max(0,Number.isFinite(measuredRestingBarHeightPx)?measuredRestingBarHeightPx:defaultResting);
    const dockHeightPx=collapsedDockBar?restingBarHeightPx:Math.max(0,Number.isFinite(measuredDockHeightPx)?measuredDockHeightPx:restingBarHeightPx);
    const appliedDockPaddingPx=Math.min(dockHeightPx,restingBarHeightPx);
    const expandedPanel=computeExpandedDockPanel({viewportWidthPx:vw,viewportHeightPx:vh,rootPx:root,restingBarHeightPx,cameraDock,panelOpen});
    docked={
      collapsedDockBar,restingBarHeightPx:roundPx(restingBarHeightPx),dockHeightPx:roundPx(dockHeightPx),
      appliedDockPaddingPx:roundPx(appliedDockPaddingPx),expandedPanel,
      bodyCssVars:{"--ba-dock-height":`${roundPx(dockHeightPx)}px`,"--ba-resting-bar-height":`${roundPx(restingBarHeightPx)}px`,...expandedPanel.cssVars}
    };
  }

  const restingClearancePx=Math.max(0,effInterface.height-hotbarPx-activeBarLocalH*scale);
  const trayClearancePx=Math.max(0,effInterface.height-hotbarPx-activeBarLocalH*scale-gapPx-activeTray.localClampedPx*scale);
  return {
    mode,density,direction:dir,documentDirection:docDir,fallbackReason,drawerFallbackLatched,shortWide,tinyViewport,
    leftLimitPx:roundPx(leftLimitPx),rightLimitPx:roundPx(rightLimitPx),
    availableHorizontalScreenPx:roundPx(availableHorizontalScreenPx),localAvailableWidthPx:roundPx(localAvailableWidthPx),
    row1,row2,desktop,docked,
    stateSnapshot:{
      mode,density,drawerFallbackLatched,fallbackReason,
      appliedDockPaddingPx:docked?docked.appliedDockPaddingPx:0,
      viewportWidthPx:vw,viewportHeightPx:vh,uiScale:scale,cameraKey:cam.key
    },
    clearance:{
      interfaceHeightPx:roundPx(effInterface.height),cameraOccupied:cam.visible,
      cameraOccupiedInterfaceHeightPx:cam.visible?roundPx(rawInterface.height):null,
      restingClearancePx:roundPx(restingClearancePx),
      restingClearanceRatio:effInterface.height>0?roundPx(restingClearancePx/effInterface.height):0,
      trayClearancePx:roundPx(trayClearancePx),
      trayClearanceRatio:effInterface.height>0?roundPx(trayClearancePx/effInterface.height):0
    }
  };
}

export function setStylePropertyIfChanged(style,name,value) {
  if(!style?.setProperty)return false;
  const next=String(value??"").trim();
  if(String(style.getPropertyValue?.(name)??"").trim()===next)return false;
  style.setProperty(name,next);
  return true;
}

export function removeStylePropertyIfPresent(style,name) {
  if(!style?.removeProperty||!(style.getPropertyValue?.(name)??""))return false;
  style.removeProperty(name);
  return true;
}

export function syncThemeClasses(source,target,tracked=new Set()) {
  if(!target?.classList)return tracked;
  const desired=new Set([...(source?.classList??[])].filter(cls=>cls==="themed"||cls.startsWith("theme-")));
  for(const cls of [...tracked])if(!desired.has(cls)){target.classList.remove(cls);tracked.delete(cls);}
  for(const cls of desired)if(!target.classList.contains?.(cls)){target.classList.add(cls);tracked.add(cls);}
  return tracked;
}

export function stripThemeClasses(target,tracked) {
  if(!target?.classList||!tracked?.size)return;
  for(const cls of tracked)target.classList.remove(cls);
  tracked.clear();
}

function isElementVisible(el,win) {
  if(!el||el.hidden===true)return false;
  const style=win?.getComputedStyle?.(el);
  if(style&&(style.display==="none"||style.visibility==="hidden"||Number(style.opacity)===0))return false;
  const rect=el.getBoundingClientRect?.();
  return Boolean(rect&&rect.width>0&&rect.height>0);
}

/** Measures live Foundry v14 DOM geometry for computeTacticalBarLayout. */
export function measureLayoutEnvironment({
  doc=globalThis.document,win=globalThis.window,barElement=null,dockBarElement=null,
  drawerElement=null,drawerOpen=false,cameraMinimizedOverride=null
}={}) {
  const vw=finiteOr(win?.innerWidth,1280),vh=finiteOr(win?.innerHeight,720);
  const rootStyle=doc?.documentElement?win?.getComputedStyle?.(doc.documentElement):null;
  const rootPx=Math.max(1,parseFloat(rootStyle?.fontSize)||16);
  const bodyStyle=doc?.body?win?.getComputedStyle?.(doc.body):null;
  const scaleRaw=doc?.body?.style?.getPropertyValue?.("--ui-scale")||bodyStyle?.getPropertyValue?.("--ui-scale")||"1";
  const uiScale=Math.max(0.1,parseFloat(scaleRaw)||1);

  const q=sel=>doc?.querySelector?.(sel)??null;
  const iface=q("#interface"),uiBottom=q("#ui-bottom"),uiTop=q("#ui-top"),hotbar=q("#hotbar");
  const direction=uiBottom&&win?.getComputedStyle?.(uiBottom)?.direction==="rtl"?"rtl":"ltr";
  const documentDirection=(rootStyle?.direction??doc?.documentElement?.dir)==="rtl"?"rtl":"ltr";
  const visibleRect=el=>el&&isElementVisible(el,win)?normalizeRect(el.getBoundingClientRect()):null;

  let hotbarStackHeightPx=0;
  if(hotbar&&isElementVisible(hotbar,win)) {
    const marginBottom=parseFloat(win?.getComputedStyle?.(hotbar)?.marginBottom)||0;
    hotbarStackHeightPx=hotbar.getBoundingClientRect().height+marginBottom*uiScale;
  }
  let occupiedTopBottomPx=0;
  for(const child of uiTop?.children??[]) {
    if(isElementVisible(child,win))occupiedTopBottomPx=Math.max(occupiedTopBottomPx,child.getBoundingClientRect().bottom);
  }

  const sceneControlsEl=q("#scene-controls"),sceneNavEl=q("#scene-navigation"),playersEl=q("#players");
  const playersExpanded=Boolean(playersEl?.classList?.contains?.("expanded"));
  const sceneControlRects=[];
  if(sceneControlsEl&&isElementVisible(sceneControlsEl,win)) {
    sceneControlRects.push(normalizeRect(sceneControlsEl.getBoundingClientRect()));
    for(const menu of sceneControlsEl.querySelectorAll?.("menu, ol, .control-tools, .scene-control-tools")??[]) {
      if(isElementVisible(menu,win))sceneControlRects.push(normalizeRect(menu.getBoundingClientRect()));
    }
  }
  const sceneNavRects=[];
  if(sceneNavEl&&isElementVisible(sceneNavEl,win)) {
    const items=[...(sceneNavEl.querySelectorAll?.("button, a, menu, ol, li, [role='button'], [tabindex]")??[])].filter(el=>isElementVisible(el,win));
    for(const el of items.length?items:[sceneNavEl])sceneNavRects.push(normalizeRect(el.getBoundingClientRect()));
  }

  const chatLogEl=q("#chat-notifications .chat-log");
  const chatLogVisible=Boolean(chatLogEl&&!chatLogEl.hidden&&isElementVisible(chatLogEl,win));
  const cameraEl=q("#camera-views");
  let cameraDock=null;
  if(cameraEl&&isElementVisible(cameraEl,win)) {
    const cRect=normalizeRect(cameraEl.getBoundingClientRect()),cl=cameraEl.classList;
    const orientation=cl?.contains?.("vertical")||cl?.contains?.("left")||cl?.contains?.("right")?"vertical":"horizontal";
    const side=orientation==="horizontal"
      ?(cl?.contains?.("top")?"top":cl?.contains?.("bottom")?"bottom":(((cRect.top+cRect.bottom)/2)<vh/2?"top":"bottom"))
      :(((cRect.left+cRect.right)/2)<vw/2?"left":"right");
    const minimized=typeof cameraMinimizedOverride==="boolean"
      ?cameraMinimizedOverride
      :Boolean(cl?.contains?.("minimized")||cameraEl.dataset?.minimized==="true"||(orientation==="horizontal"&&cRect.height<=90));
    cameraDock={visible:true,orientation,side,minimized,rect:cRect};
  }

  const measuredDockEl=dockBarElement??barElement?.querySelector?.("[data-ba-dock-bar]")??null;
  const measuredRestingBarHeightPx=measuredDockEl&&isElementVisible(measuredDockEl,win)?measuredDockEl.getBoundingClientRect().height:null;

  return {
    viewportWidthPx:vw,viewportHeightPx:vh,rootPx,uiScale,direction,documentDirection,
    interfaceRect:iface?normalizeRect(iface.getBoundingClientRect?.()):null,
    uiBottomRect:uiBottom?normalizeRect(uiBottom.getBoundingClientRect?.()):null,
    barRect:visibleRect(barElement),
    hotbarStackHeightPx,occupiedTopBottomPx,
    leftObstructions:{
      sceneControls:sceneControlRects,sceneNavigation:sceneNavRects,
      playersActive:visibleRect(q("#players-active")),
      playersInactive:playersExpanded?visibleRect(q("#players-inactive")):null,
      playersExpanded
    },
    rightObstructions:{
      sidebarContent:visibleRect(q("#sidebar-content")),sidebarTabs:visibleRect(q("#sidebar-tabs")),
      uiRightColumn1:chatLogVisible?visibleRect(q("#ui-right-column-1")):null,chatLogVisible,
      participantDrawer:drawerOpen?visibleRect(drawerElement):null
    },
    cameraDock,measuredRestingBarHeightPx
  };
}

/** Applies computed layout: publishes dock height vars BEFORE adding `ba-bar-docked`, never writes `--ba-top-chrome`. */
export function applyTacticalBarLayout(layout,{
  doc=globalThis.document,barElement=null,uiBottomElement=null,interfaceElement=null,hotbarElement=null,themeTracker=new Set()
}={}) {
  if(!layout||!doc?.body)return themeTracker;
  const body=doc.body,iface=interfaceElement??doc.querySelector?.("#interface")??null;
  const uiBottom=uiBottomElement??doc.querySelector?.("#ui-bottom")??null;
  const hotbar=hotbarElement??uiBottom?.querySelector?.("#hotbar")??doc.querySelector?.("#hotbar")??null;

  if(layout.mode==="docked"&&layout.docked) {
    if(barElement) {
      if(barElement.parentElement!==body)body.appendChild(barElement);
      for(const prop of DESKTOP_BAR_STYLE_PROPS)removeStylePropertyIfPresent(barElement.style,prop);
      syncThemeClasses(iface,barElement,themeTracker);
    }
    removeStylePropertyIfPresent(body.style,"--ba-tray-max-height");
    for(const [name,value] of Object.entries(layout.docked.bodyCssVars))setStylePropertyIfChanged(body.style,name,value);
    if(!body.classList.contains?.(BODY_DOCK_CLASS))body.classList.add(BODY_DOCK_CLASS);
    return themeTracker;
  }

  if(body.classList.contains?.(BODY_DOCK_CLASS))body.classList.remove(BODY_DOCK_CLASS);
  for(const v of BODY_DOCK_CSS_VARS)if(v!=="--ba-tray-max-height")removeStylePropertyIfPresent(body.style,v);
  if(barElement) {
    stripThemeClasses(barElement,themeTracker);
    if(uiBottom&&barElement.parentElement!==uiBottom) {
      if(hotbar&&hotbar.parentElement===uiBottom)uiBottom.insertBefore(barElement,hotbar);
      else uiBottom.appendChild(barElement);
    }
    if(layout.desktop) {
      const s=layout.desktop.barStyle;
      setStylePropertyIfChanged(barElement.style,"align-self",s.alignSelf);
      setStylePropertyIfChanged(barElement.style,"max-width",s.maxWidth);
      setStylePropertyIfChanged(barElement.style,"width",s.width);
      setStylePropertyIfChanged(barElement.style,"margin-left",s.marginLeft);
      setStylePropertyIfChanged(barElement.style,"margin-right",s.marginRight);
      setStylePropertyIfChanged(barElement.style,"--ba-tray-max-height",layout.desktop.trayMaxHeightCss);
    }
  }
  if(layout.desktop)setStylePropertyIfChanged(body.style,"--ba-tray-max-height",layout.desktop.trayMaxHeightCss);
  return themeTracker;
}

/** Clean teardown removing `ba-bar-docked`, every `BODY_DOCK_CSS_VARS`, desktop inline styles, and copied theme classes. */
export function clearTacticalBarLayout({doc=globalThis.document,barElement=null,themeTracker=null}={}) {
  if(doc?.body) {
    doc.body.classList?.remove?.(BODY_DOCK_CLASS);
    for(const v of BODY_DOCK_CSS_VARS)doc.body.style?.removeProperty?.(v);
  }
  if(barElement) {
    for(const prop of DESKTOP_BAR_STYLE_PROPS)barElement.style?.removeProperty?.(prop);
    if(themeTracker)stripThemeClasses(barElement,themeTracker);
  }
}

/** Focus-triggered collapse handler for EVERY docked viewport (Spec §3.1). */
export function handleDockedFocusCollapse({
  target=null,barElement=null,panelElement=null,isDocked=false,isPanelOpen=false,isTinyViewport=false,
  onCollapsePanel=null,onCollapseBar=null
}={}) {
  if(!isDocked||!target||barElement?.contains?.(target)||panelElement?.contains?.(target)) {
    return {collapsedPanel:false,collapsedBar:false,matchedSelector:null};
  }
  const matchedSelector=DOCK_FOCUS_COLLAPSE_SELECTORS.find(sel=>{
    try{return Boolean(target.matches?.(sel)||target.closest?.(sel));}catch{return false;}
  })??null;
  if(!matchedSelector)return {collapsedPanel:false,collapsedBar:false,matchedSelector:null};
  let collapsedPanel=false,collapsedBar=false;
  if(isPanelOpen){onCollapsePanel?.({target,matchedSelector});collapsedPanel=true;}
  if(isTinyViewport){onCollapseBar?.({target,matchedSelector});collapsedBar=true;}
  return {collapsedPanel,collapsedBar,matchedSelector};
}

/** Runs Foundry's public camera-dock hide API and performs deterministic focus handoff (Watchpoint 5). */
export async function minimizeCameraDock({
  gameRef=globalThis.game,uiRef=globalThis.ui,doc=globalThis.document,
  panelElement=null,barElement=null,triggerElement=null,onAfterMinimize=null
}={}) {
  if(typeof gameRef?.webrtc?.settings?.set!=="function"||typeof uiRef?.webrtc?.render!=="function") {
    return {minimized:false,reason:"webrtc-unavailable",focusTarget:null};
  }
  await gameRef.webrtc.settings.set("client","hideDock",true);
  await uiRef.webrtc.render();
  if(typeof onAfterMinimize==="function")await onAfterMinimize();

  const activeAfter=doc?.activeElement??null;
  const focusLost=!activeAfter||activeAfter===doc?.body||activeAfter.isConnected===false||activeAfter.hidden===true;
  const focusStillOnTrigger=Boolean(triggerElement&&(activeAfter===triggerElement||triggerElement.contains?.(activeAfter)));

  let focusTarget=activeAfter;
  if(focusLost||focusStillOnTrigger) {
    const win=doc?.defaultView??globalThis.window;
    const candidates=[
      panelElement?.querySelector?.('[data-action="collapsePanel"]:not([disabled]):not([hidden])'),
      panelElement?.querySelector?.('[data-ba-panel-heading]'),
      panelElement?.querySelector?.('h2, h3'),
      panelElement,
      barElement?.querySelector?.('[data-ba-dock-restore]:not([disabled]):not([hidden])'),
      barElement?.querySelector?.('[data-ba-dock-bar] button:not([disabled]):not([hidden])')
    ];
    focusTarget=null;
    for(const el of candidates) {
      if(!el||el.isConnected===false||el.hidden===true||el.disabled===true||el.closest?.("[hidden]"))continue;
      if(typeof el.getBoundingClientRect==="function"&&!isElementVisible(el,win))continue;
      if(typeof el.tabIndex==="number"&&el.tabIndex<0&&!el.hasAttribute?.("tabindex"))el.setAttribute?.("tabindex","-1");
      el.focus?.({preventScroll:false});
      if(!doc||!("activeElement" in doc)||doc.activeElement===el){focusTarget=el;break;}
    }
  }
  return {minimized:true,reason:null,focusTarget};
}

/** Wires all Spec §§3.1/7.5 layout, camera, theme, `--ui-scale`, `html.fontSize`, and docked focus observers via HookRegistry. */
export function bindLayoutObservers({
  hookRegistry,doc=globalThis.document,win=globalThis.window,barElement=null,dockBarElement=null,panelElement=null,
  onLayoutChange,onThemeChange=null,getDockFocusState=null,onCollapsePanel=null,onCollapseBar=null,
  MutationObserver:MutationObserverCtor,ResizeObserver:ResizeObserverCtor
}={}) {
  if(!hookRegistry||typeof onLayoutChange!=="function")return false;
  const trigger=reason=>onLayoutChange({reason});
  hookRegistry.onMany([
    "renderCameraViews","closeCameraViews","renderChatInput","collapseSidebar",
    "collapseSceneNavigation","renderSceneNavigation","canvasReady","canvasTearDown"
  ],()=>trigger("hook"),{coalesce:true});
  hookRegistry.on("clientSettingChanged",()=>{
    onThemeChange?.({reason:"core.uiConfig"});trigger("core.uiConfig");
  },{filter:(ns,key)=>ns==="core"&&key==="uiConfig",coalesce:true});

  hookRegistry.onWindowResize(()=>trigger("window.resize"),{win,coalesce:true});
  hookRegistry.onMediaQuery(`(min-width: ${DESKTOP_MIN_WIDTH_REM}rem)`,()=>trigger("media-width"),{win,coalesce:true});
  hookRegistry.onMediaQuery(`(min-height: ${DESKTOP_MIN_HEIGHT_REM}rem)`,()=>trigger("media-height"),{win,coalesce:true});
  hookRegistry.onMediaQuery("(prefers-color-scheme: dark)",()=>{onThemeChange?.({reason:"prefers-color-scheme"});trigger("prefers-color-scheme");},{win,coalesce:true});

  const sidebar=doc?.querySelector?.("#sidebar")??null;
  if(sidebar)hookRegistry.onDom(sidebar,"transitionend",()=>trigger("sidebar.transitionend"),{coalesce:true});
  const iface=doc?.querySelector?.("#interface")??null;
  if(iface) {
    hookRegistry.observeResize(iface,()=>trigger("interface.resize"),{ResizeObserver:ResizeObserverCtor,coalesce:true});
    hookRegistry.observeMutations(iface,{attributes:true,attributeFilter:["class"]},()=>{onThemeChange?.({reason:"interface.class"});trigger("interface.class");},{MutationObserver:MutationObserverCtor,coalesce:true});
  }
  const players=doc?.querySelector?.("#players")??null;
  if(players)hookRegistry.observeMutations(players,{attributes:true,attributeFilter:["class"]},()=>trigger("players.class"),{MutationObserver:MutationObserverCtor,coalesce:true});

  if(doc?.body) {
    const readScale=()=>doc.body.style?.getPropertyValue?.("--ui-scale")||"";
    let lastScale=readScale();
    hookRegistry.observeMutations(doc.body,{attributes:true,attributeFilter:["style"]},()=>{
      const next=readScale();if(next===lastScale)return;lastScale=next;trigger("body.--ui-scale");
    },{MutationObserver:MutationObserverCtor,coalesce:true});
  }
  if(doc?.documentElement) {
    const readFont=()=>doc.documentElement.style?.getPropertyValue?.("font-size")||doc.documentElement.style?.fontSize||"";
    let lastFont=readFont();
    hookRegistry.observeMutations(doc.documentElement,{attributes:true,attributeFilter:["style"]},()=>{
      const next=readFont();if(next===lastFont)return;lastFont=next;trigger("html.fontSize");
    },{MutationObserver:MutationObserverCtor,coalesce:true});
  }

  if(barElement)hookRegistry.observeResize(barElement,()=>trigger("bar.resize"),{ResizeObserver:ResizeObserverCtor,coalesce:true});
  if(dockBarElement&&dockBarElement!==barElement)hookRegistry.observeResize(dockBarElement,()=>trigger("dockBar.resize"),{ResizeObserver:ResizeObserverCtor,coalesce:true});
  if(doc&&typeof getDockFocusState==="function") {
    hookRegistry.onDom(doc,"focusin",event=>{
      const state=getDockFocusState();
      if(!state?.isDocked)return;
      handleDockedFocusCollapse({
        target:event?.target??null,barElement:state.barElement??barElement,panelElement:state.panelElement??panelElement,
        isDocked:Boolean(state.isDocked),isPanelOpen:Boolean(state.isPanelOpen),isTinyViewport:Boolean(state.isTinyViewport),
        onCollapsePanel,onCollapseBar
      });
    });
  }
  return true;
}
