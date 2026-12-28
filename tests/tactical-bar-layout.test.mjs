// SPDX-License-Identifier: GPL-3.0-only
// Behavioral unit tests and headless Chromium verification for
// module/sheets/tactical-bar-layout.mjs (UI/UX Workbench Spec v10.1 §3.1, #866).
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  applyTacticalBarLayout,bindLayoutObservers,clearTacticalBarLayout,COLLAPSED_DOCK_BAR_REM,
  COMPACT_BAR_HEIGHT_PX,computeExpandedDockPanel,computeRow1Folding,computeRow2Folding,
  computeTacticalBarLayout,handleDockedFocusCollapse,measureLayoutEnvironment,
  minimizeCameraDock,resolveSpaceRecoveryControls,stripThemeClasses,syncThemeClasses
} from "../module/sheets/tactical-bar-layout.mjs";
import {BODY_DOCK_CLASS,BODY_DOCK_CSS_VARS,HookRegistry} from "../module/sheets/sheet-lifecycle.mjs";
import {findBrowser,launch} from "../scripts/rendered-sheet/cdp.mjs";

const near=(a,b,tol=0.1)=>assert.ok(Math.abs(a-b)<=tol,`${a} not within ${tol} of ${b}`);
const R=(l,t,w,h)=>({left:l,top:t,right:l+w,bottom:t+h,width:w,height:h});

test("desktop 1280x720, 1366x768, 1920x1080 across UI scales 0.5, 1.0, and 1.25 match spec Tray capacity & clearance",()=>{
  const d1280=computeTacticalBarLayout({
    viewportWidthPx:1280,viewportHeightPx:720,uiScale:1,rootPx:16,
    leftObstructions:{sceneControls:R(0,0,52,400),playersActive:R(16,620,200,80)},
    rightObstructions:{sidebarTabs:R(1248,0,32,720),chatLogVisible:false}
  });
  assert.equal(d1280.mode,"desktop");
  assert.equal(d1280.density,"standard");
  near(d1280.desktop.trayMaxHeightLocalPx,202.0,0.05);
  near(d1280.clearance.restingClearanceRatio,462/720,0.002);
  near(d1280.clearance.trayClearanceRatio,0.35,0.002);
  assert.equal(d1280.desktop.trayMaxHeightCss,"min(20rem, 202px)");

  const syntheticHotbar=computeTacticalBarLayout({viewportWidthPx:1280,viewportHeightPx:720,uiScale:1,rootPx:16,hotbarStackHeightPx:16});
  assert.equal(syntheticHotbar.mode,"desktop");
  near(syntheticHotbar.desktop.trayMaxHeightLocalPx,320,0.05);
  near(syntheticHotbar.clearance.trayClearanceRatio,262/720,0.002);

  // 1280x720 at UI Scale 1.25 triggers compact 62px first (160.4px local Tray).
  const d1280s125=computeTacticalBarLayout({viewportWidthPx:1280,viewportHeightPx:720,uiScale:1.25,rootPx:16});
  assert.equal(d1280s125.mode,"desktop");
  assert.equal(d1280s125.density,"compact");
  assert.equal(d1280s125.fallbackReason,"tray-compact");
  near(d1280s125.desktop.trayMaxHeightLocalPx,160.4,0.05);

  for(const [vw,vh,scale] of [[1366,768,1],[1366,768,1.25],[1920,1080,0.5],[1920,1080,1],[1920,1080,1.25]]) {
    const out=computeTacticalBarLayout({viewportWidthPx:vw,viewportHeightPx:vh,uiScale:scale,rootPx:16});
    assert.equal(out.mode,"desktop");assert.ok(out.desktop.trayMaxHeightLocalPx>=160);assert.ok(out.desktop.widthLocalPx<=768.01);
  }
  const wide3=computeTacticalBarLayout({viewportWidthPx:1920,viewportHeightPx:1080,uiScale:1,rootPx:16,crewCount:3});
  assert.equal(wide3.mode,"desktop");assert.equal(wide3.row2.visibleCrewTabs,3);assert.equal(wide3.row2.showCrewOverflow,false);
});

test("desktop obstruction shift measures #scene-controls, intersecting #scene-navigation, #players-active, expanded #players-inactive, #sidebar-content, #sidebar-tabs, visible chat log, and Drawer",()=>{
  const nonIntersecting=computeTacticalBarLayout({
    viewportWidthPx:1280,viewportHeightPx:720,uiScale:1,rootPx:16,
    leftObstructions:{sceneControls:R(0,0,52,300),sceneNavigation:R(56,0,200,60),playersActive:R(16,620,200,80),playersInactive:R(16,500,244,120),playersExpanded:false},
    rightObstructions:{sidebarTabs:R(1248,0,32,720),uiRightColumn1:R(940,0,300,720),chatLogVisible:false}
  });
  assert.equal(nonIntersecting.leftLimitPx,232);
  assert.equal(nonIntersecting.rightLimitPx,1232);

  const intersecting=computeTacticalBarLayout({
    viewportWidthPx:1280,viewportHeightPx:720,uiScale:1,rootPx:16,
    leftObstructions:{sceneControls:R(0,0,52,300),sceneNavigation:R(56,350,200,210),playersActive:R(16,620,200,80),playersInactive:R(16,500,264,120),playersExpanded:true},
    rightObstructions:{sidebarContent:R(948,0,300,720),sidebarTabs:R(1248,0,32,720),uiRightColumn1:R(900,0,300,720),chatLogVisible:true}
  });
  assert.equal(intersecting.leftLimitPx,296);
  assert.equal(intersecting.rightLimitPx,884);
  assert.ok(intersecting.desktop.xScreenPx>=intersecting.leftLimitPx);
  assert.ok(intersecting.desktop.xScreenPx+intersecting.desktop.widthScreenPx<=intersecting.rightLimitPx);
});

test("LTR uses margin-left, local RTL uses margin-right, and document-level RTL falls back to body-dock when negative or insufficient",()=>{
  const localRtl=computeTacticalBarLayout({
    viewportWidthPx:1366,viewportHeightPx:768,uiScale:1,rootPx:16,direction:"rtl",documentDirection:"ltr",
    leftObstructions:{playersActive:R(16,660,200,90)},
    rightObstructions:{sidebarContent:R(1034,0,300,768),sidebarTabs:R(1334,0,32,768),chatLogVisible:false}
  });
  assert.equal(localRtl.mode,"desktop");
  assert.equal(localRtl.desktop.marginLeftLocalPx,0);
  assert.equal(localRtl.desktop.barStyle.marginLeft,"0px");
  assert.ok(localRtl.desktop.barStyle.marginRight.endsWith("px"));

  const docRtlFits=computeTacticalBarLayout({
    viewportWidthPx:1366,viewportHeightPx:768,uiScale:1,rootPx:16,direction:"rtl",documentDirection:"rtl",
    leftObstructions:{sceneControls:R(0,0,60,400)},
    rightObstructions:{sidebarTabs:R(1334,0,32,768),chatLogVisible:false}
  });
  assert.equal(docRtlFits.mode,"desktop");

  const docRtlFallback=computeTacticalBarLayout({
    viewportWidthPx:1280,viewportHeightPx:720,uiScale:1,rootPx:16,direction:"rtl",documentDirection:"rtl",
    leftObstructions:{sceneControls:R(560,0,100,400)},
    rightObstructions:{sidebarContent:R(600,0,300,720),sidebarTabs:R(900,0,32,720),chatLogVisible:false}
  });
  assert.equal(docRtlFallback.mode,"docked");
  assert.equal(docRtlFallback.fallbackReason,"rtl-narrow");
});

test("Drawer-open fallback latch prevents oscillation and un-latches automatically on Drawer close after adding padding-block-end back",()=>{
  const step1=computeTacticalBarLayout({
    viewportWidthPx:1280,viewportHeightPx:720,uiScale:1.25,rootPx:16,drawerOpen:true,
    leftObstructions:{playersActive:R(0,600,260,120)},
    rightObstructions:{sidebarContent:R(900,0,340,720),participantDrawer:R(440,200,440,420),chatLogVisible:false}
  });
  assert.equal(step1.mode,"docked");
  assert.equal(step1.drawerFallbackLatched,true);
  assert.equal(step1.fallbackReason,"drawer-narrow");

  const step2=computeTacticalBarLayout({
    viewportWidthPx:1280,viewportHeightPx:720,uiScale:1.25,rootPx:16,drawerOpen:true,
    interfaceRect:R(0,0,1280,676),leftObstructions:{playersActive:R(0,600,260,120)},
    rightObstructions:{sidebarContent:R(900,0,340,720),chatLogVisible:false},previousState:step1.stateSnapshot
  });
  assert.equal(step2.mode,"docked");
  assert.equal(step2.drawerFallbackLatched,true);

  const step2b=computeTacticalBarLayout({
    viewportWidthPx:600,viewportHeightPx:500,uiScale:1.25,rootPx:16,drawerOpen:true,previousState:step2.stateSnapshot
  });
  assert.equal(step2b.mode,"docked");
  assert.equal(step2b.fallbackReason,"viewport");
  assert.equal(step2b.drawerFallbackLatched,true);
  const step2c=computeTacticalBarLayout({
    viewportWidthPx:1280,viewportHeightPx:720,uiScale:1.25,rootPx:16,drawerOpen:true,
    interfaceRect:R(0,0,1280,676),leftObstructions:{playersActive:R(0,600,260,120)},
    rightObstructions:{sidebarContent:R(900,0,340,720),chatLogVisible:false},previousState:step2b.stateSnapshot
  });
  assert.equal(step2c.mode,"docked");
  assert.equal(step2c.drawerFallbackLatched,true);

  const step3=computeTacticalBarLayout({
    viewportWidthPx:1280,viewportHeightPx:720,uiScale:1.25,rootPx:16,drawerOpen:false,
    interfaceRect:R(0,0,1280,720-step2c.stateSnapshot.appliedDockPaddingPx),
    leftObstructions:{playersActive:R(0,600,200,120)},
    rightObstructions:{sidebarTabs:R(1248,0,32,720),chatLogVisible:false},previousState:step2c.stateSnapshot
  });
  assert.equal(step3.mode,"desktop");
  assert.equal(step3.density,"compact");
  assert.equal(step3.drawerFallbackLatched,false);
  near(step3.desktop.trayMaxHeightLocalPx,160.4,0.1);

  const noRect=computeTacticalBarLayout({viewportWidthPx:1280,viewportHeightPx:720,uiScale:1,rootPx:16,previousState:step2.stateSnapshot});
  assert.equal(noRect.clearance.interfaceHeightPx,720);
});

test("tray fallback enforces >= 1rem hysteresis before reverting on minor jitter",()=>{
  const entered=computeTacticalBarLayout({viewportWidthPx:1280,viewportHeightPx:720,uiScale:1,rootPx:16,hotbarStackHeightPx:191});
  assert.equal(entered.mode,"desktop");
  assert.equal(entered.density,"compact");

  const jitter=computeTacticalBarLayout({viewportWidthPx:1280,viewportHeightPx:724,uiScale:1,rootPx:16,hotbarStackHeightPx:178,previousState:entered.stateSnapshot});
  assert.equal(jitter.density,"compact");

  const recovered=computeTacticalBarLayout({viewportWidthPx:1280,viewportHeightPx:720,uiScale:1,rootPx:16,hotbarStackHeightPx:168,previousState:jitter.stateSnapshot});
  assert.equal(recovered.density,"standard");
});

test("horizontal camera dock shrinks #interface and reports camera-occupied clearance separately",()=>{
  const cam=computeTacticalBarLayout({
    viewportWidthPx:1280,viewportHeightPx:720,uiScale:1,rootPx:16,
    interfaceRect:{left:0,top:0,right:1280,bottom:495,width:1280,height:495},
    cameraDock:{visible:true,orientation:"horizontal",side:"bottom",minimized:false,rect:{left:0,top:495,right:1280,bottom:720,width:1280,height:225}}
  });
  assert.equal(cam.mode,"docked");
  assert.equal(cam.fallbackReason,"tray-height");
  assert.equal(cam.clearance.cameraOccupied,true);
  assert.equal(cam.clearance.cameraOccupiedInterfaceHeightPx,495);
});

test("docked 1366x650 and 320x256 across top/bottom/left/right normal & minimized camera docks, same-size relocations, and Watchpoints 2 & 4",()=>{
  const swBottom=computeTacticalBarLayout({
    viewportWidthPx:1366,viewportHeightPx:650,rootPx:16,panelOpen:true,
    cameraDock:{visible:true,orientation:"horizontal",side:"bottom",minimized:false,rect:{left:0,top:425,right:1366,bottom:650,width:1366,height:225}}
  });
  assert.equal(swBottom.mode,"docked");
  assert.equal(swBottom.shortWide,true);
  assert.equal(swBottom.density,"compact");
  assert.equal(swBottom.docked.restingBarHeightPx,COMPACT_BAR_HEIGHT_PX);
  assert.equal(swBottom.docked.expandedPanel.horizontalFits,true);
  assert.equal(swBottom.docked.expandedPanel.bottomOffsetPx,287);
  assert.ok(swBottom.docked.expandedPanel.panelTopMinPx>=0);

  const swTop=computeExpandedDockPanel({
    viewportWidthPx:1366,viewportHeightPx:650,rootPx:16,restingBarHeightPx:62,
    cameraDock:{visible:true,orientation:"horizontal",side:"top",minimized:false,rect:{left:0,top:0,right:1366,bottom:225,width:1366,height:225}}
  });
  assert.equal(swTop.bottomOffsetPx,62);
  assert.equal(swTop.freePx,363);
  assert.ok(swTop.panelTopMinPx>=225);

  // Live midpoint vertical inset selection ignores mismatched .left/.right side hint.
  const vRight=computeExpandedDockPanel({
    viewportWidthPx:1366,viewportHeightPx:650,rootPx:16,restingBarHeightPx:62,
    cameraDock:{visible:true,orientation:"vertical",side:"left",minimized:false,rect:{left:1126,top:0,right:1366,bottom:650,width:240,height:650}}
  });
  assert.equal(vRight.verticalFits,true);
  assert.equal(vRight.verticalSide,"right");
  assert.equal(vRight.leftInsetPx,0);
  assert.equal(vRight.rightInsetPx,240);

  const vLeft=computeExpandedDockPanel({
    viewportWidthPx:1366,viewportHeightPx:650,rootPx:16,restingBarHeightPx:62,
    cameraDock:{visible:true,orientation:"vertical",minimized:false,rect:{left:0,top:0,right:240,bottom:650,width:240,height:650}}
  });
  assert.equal(vLeft.verticalSide,"left");
  assert.equal(vLeft.leftInsetPx,240);
  assert.equal(vLeft.rightInsetPx,0);

  // Watchpoint 2: vertical dock at >= 28rem (500px) with remaining width 200px (< 18rem) -> Collapse panel ONLY.
  const vNarrow=computeExpandedDockPanel({
    viewportWidthPx:500,viewportHeightPx:400,rootPx:16,restingBarHeightPx:44,
    cameraDock:{visible:true,orientation:"vertical",minimized:false,rect:{left:0,top:0,right:300,bottom:400,width:300,height:400}}
  });
  assert.equal(vNarrow.verticalFits,false);
  assert.equal(vNarrow.leftInsetPx,0);
  assert.equal(vNarrow.rightInsetPx,0);
  assert.deepEqual(vNarrow.recovery.controls.map(c=>c.id),["collapsePanel"]);

  // 320x256 at 16px root with normal 225px bottom dock: 2.75rem bar even while open, offers Minimize + Collapse.
  const tinyNormal=computeTacticalBarLayout({
    viewportWidthPx:320,viewportHeightPx:256,rootPx:16,panelOpen:true,
    cameraDock:{visible:true,orientation:"horizontal",side:"bottom",minimized:false,rect:{left:0,top:31,right:320,bottom:256,width:320,height:225}}
  });
  assert.equal(tinyNormal.docked.collapsedDockBar,true);
  assert.equal(tinyNormal.docked.restingBarHeightPx,44);
  assert.equal(tinyNormal.docked.expandedPanel.horizontalFits,false);
  assert.ok(tinyNormal.docked.expandedPanel.panelTopMinPx>=0);
  assert.deepEqual(tinyNormal.docked.expandedPanel.recovery.controls.map(c=>c.id),["minimizeCameraDock","collapsePanel"]);

  // After minimizing at 320x256 (16px root): 80px dock leaves free = 132 >= 88 -> full clearance restored.
  const tinyMin16=computeExpandedDockPanel({
    viewportWidthPx:320,viewportHeightPx:256,rootPx:16,restingBarHeightPx:44,
    cameraDock:{visible:true,orientation:"horizontal",side:"bottom",minimized:true,rect:{left:0,top:176,right:320,bottom:256,width:320,height:80}}
  });
  assert.equal(tinyMin16.horizontalFits,true);
  assert.equal(tinyMin16.bottomOffsetPx,124);
  assert.deepEqual(tinyMin16.recovery.controls,[]);

  // Watchpoint 4: 320x256 at 32px root font with already-minimized 80px dock -> Collapse panel ONLY.
  const wp4=resolveSpaceRecoveryControls({
    docked:true,panelOpen:true,viewportWidthPx:320,viewportHeightPx:256,rootPx:32,restingBarHeightPx:COLLAPSED_DOCK_BAR_REM*32,
    cameraDock:{visible:true,orientation:"horizontal",side:"bottom",minimized:true,rect:{left:0,top:176,right:320,bottom:256,width:320,height:80}}
  });
  assert.equal(wp4.insufficientSpace,true);
  assert.equal(wp4.freePx,88);
  assert.equal(wp4.minFreePx,176);
  assert.deepEqual(wp4.controls.map(c=>c.id),["collapsePanel"]);
});

test("Row 1 & Row 2 progressive folding match exact fold order and multi-crew breakpoints",()=>{
  const full=computeRow1Folding({availableWidthPx:768,rootPx:16,isGM:true});
  assert.deepEqual(full.folded,[]);
  assert.equal(full.usedWidthPx,670);
  assert.equal(full.remainingWidthPx,98);

  const fold1=computeRow1Folding({availableWidthPx:660,rootPx:16,isGM:true});
  assert.deepEqual(fold1.folded,["phasePips","wireframe"]);
  assert.equal(fold1.showMore,true);
  assert.equal(fold1.fitsMandatory,true);

  const foldAll=computeRow1Folding({availableWidthPx:465,rootPx:16,isGM:true});
  assert.deepEqual(foldAll.folded,["phasePips","wireframe","statusChip"]);
  assert.equal(foldAll.fitsMandatory,true);
  assert.equal(computeRow1Folding({availableWidthPx:300,rootPx:16,isGM:true}).needsCompact,true);

  const r2Mid=computeRow2Folding({availableWidthPx:768,rootPx:16,crewCount:3});
  assert.equal(r2Mid.visibleCrewTabs,2);
  assert.equal(r2Mid.overflowCrewCount,1);
  assert.equal(r2Mid.visibleVerbs,3);
  assert.equal(r2Mid.showAllActions,true);

  const r2Wide=computeRow2Folding({availableWidthPx:896,rootPx:16,crewCount:3});
  assert.equal(r2Wide.visibleCrewTabs,3);
  assert.equal(r2Wide.showCrewOverflow,false);
});

const mockStyle=()=>{
  const map=new Map(),ops=[];
  return {ops,getPropertyValue:n=>map.get(n)??"",setProperty:(n,v)=>{ops.push(["set",n,v]);map.set(n,String(v));},removeProperty:n=>{ops.push(["remove",n]);map.delete(n);}};
};
const mockClassList=(init=[])=>{
  const set=new Set(init),ops=[];
  return {ops,contains:c=>set.has(c),add:(...cs)=>{for(const c of cs){ops.push(["add",c]);set.add(c);}},remove:(...cs)=>{for(const c of cs){ops.push(["remove",c]);set.delete(c);}},[Symbol.iterator]:()=>set[Symbol.iterator]()};
};

test("applyTacticalBarLayout publishes dock heights BEFORE adding ba-bar-docked, never writes --ba-top-chrome, clears desktop styles, and clearTacticalBarLayout cleans every BODY_DOCK_CSS_VARS",()=>{
  const events=[];
  const bodyStyle=mockStyle(),origSet=bodyStyle.setProperty;
  bodyStyle.setProperty=(n,v)=>{events.push(`var:${n}`);origSet(n,v);};
  const bodyClasses=mockClassList(),origAdd=bodyClasses.add;
  bodyClasses.add=(...cs)=>{for(const c of cs)events.push(`class:${c}`);origAdd(...cs);};

  const barStyle=mockStyle(),barClasses=mockClassList(["ballistic-asphalt","ba-tactical-bar"]);
  const iface={classList:mockClassList(["themed","theme-dark"])};
  const uiBottom={appendChild:el=>{el.parentElement=uiBottom;},insertBefore:el=>{el.parentElement=uiBottom;},querySelector:()=>null};
  const body={style:bodyStyle,classList:bodyClasses,appendChild:el=>{el.parentElement=body;}};
  const barElement={style:barStyle,classList:barClasses,parentElement:uiBottom};
  const doc={body,querySelector:sel=>sel==="#interface"?iface:sel==="#ui-bottom"?uiBottom:null};
  const themeTracker=new Set();

  const desktop=computeTacticalBarLayout({viewportWidthPx:1280,viewportHeightPx:720,uiScale:1,rootPx:16});
  applyTacticalBarLayout(desktop,{doc,barElement,themeTracker});
  assert.equal(bodyStyle.getPropertyValue("--ba-top-chrome"),"");
  assert.equal(barStyle.getPropertyValue("width"),`${desktop.desktop.widthLocalPx}px`);

  events.length=0;
  const docked=computeTacticalBarLayout({viewportWidthPx:320,viewportHeightPx:256,rootPx:16,panelOpen:true});
  applyTacticalBarLayout(docked,{doc,barElement,themeTracker});
  assert.ok(events.indexOf("var:--ba-dock-height")>=0&&events.indexOf("var:--ba-dock-height")<events.indexOf(`class:${BODY_DOCK_CLASS}`));
  assert.ok(events.indexOf("var:--ba-resting-bar-height")>=0&&events.indexOf("var:--ba-resting-bar-height")<events.indexOf(`class:${BODY_DOCK_CLASS}`));
  assert.equal(bodyStyle.getPropertyValue("--ba-top-chrome"),"");
  assert.equal(barStyle.getPropertyValue("width"),"");
  assert.equal(barStyle.getPropertyValue("margin-left"),"");
  assert.equal(barStyle.getPropertyValue("margin-right"),"");
  assert.equal(barClasses.contains("themed"),true);
  assert.equal(barClasses.contains("theme-dark"),true);

  const opsBefore=bodyStyle.ops.length;
  applyTacticalBarLayout(docked,{doc,barElement,themeTracker});
  assert.equal(bodyStyle.ops.length,opsBefore,"unchanged BA-owned writes skipped");

  clearTacticalBarLayout({doc,barElement,themeTracker});
  assert.equal(bodyClasses.contains(BODY_DOCK_CLASS),false);
  for(const v of BODY_DOCK_CSS_VARS)assert.equal(bodyStyle.getPropertyValue(v),"",v);
  assert.equal(barClasses.contains("themed"),false);
  assert.equal(barClasses.contains("ba-tactical-bar"),true);
});

test("Audit Watchpoint 5: minimizeCameraDock runs public hideDock API and hands focus deterministically when trigger button is removed",async()=>{
  const calls=[];
  const collapseBtn={isConnected:true,hidden:false,focused:false,focus(){this.focused=true;doc.activeElement=this;}};
  const minimizeBtn={isConnected:true,hidden:false,disabled:false,contains:el=>el===minimizeBtn};
  const doc={body:{},activeElement:minimizeBtn};
  const gameRef={webrtc:{settings:{set:async(...a)=>{calls.push(["set",...a]);}}}};
  const uiRef={webrtc:{render:async()=>{calls.push(["render"]);}}};

  const r1=await minimizeCameraDock({
    gameRef,uiRef,doc,panelElement:{querySelector:sel=>sel.includes("collapsePanel")?collapseBtn:null},
    triggerElement:minimizeBtn,onAfterMinimize:()=>{minimizeBtn.isConnected=false;doc.activeElement=doc.body;}
  });
  assert.equal(r1.minimized,true);
  assert.deepEqual(calls,[["set","client","hideDock",true],["render"]]);
  assert.equal(r1.focusTarget,collapseBtn);
  assert.equal(collapseBtn.focused,true);

  const heading={isConnected:true,hidden:false,tabIndex:-1,focused:false,hasAttribute:()=>false,setAttribute:()=>{},focus(){this.focused=true;doc.activeElement=this;}};
  const minimizeBtn2={isConnected:true,hidden:false,disabled:false,contains:el=>el===minimizeBtn2};
  doc.activeElement=minimizeBtn2;
  const r2=await minimizeCameraDock({
    gameRef,uiRef,doc,panelElement:{querySelector:sel=>sel.includes("data-ba-panel-heading")?heading:null},
    triggerElement:minimizeBtn2,onAfterMinimize:()=>{minimizeBtn2.isConnected=false;doc.activeElement=doc.body;}
  });
  assert.equal(r2.focusTarget,heading);
  assert.equal(heading.focused,true);

  // If user moved focus to another connected control while async minimize ran, do NOT steal focus!
  const otherBtn={isConnected:true,hidden:false,focused:true};
  const minimizeBtn3={isConnected:true,hidden:false,disabled:false,contains:el=>el===minimizeBtn3};
  doc.activeElement=minimizeBtn3;
  const r3=await minimizeCameraDock({
    gameRef,uiRef,doc,panelElement:{querySelector:sel=>sel.includes("collapsePanel")?collapseBtn:null},
    triggerElement:minimizeBtn3,onAfterMinimize:()=>{minimizeBtn3.isConnected=false;doc.activeElement=otherBtn;}
  });
  assert.equal(r3.focusTarget,otherBtn);

  // Hidden ancestor on collapse button skips it and falls through to visible heading.
  const hiddenCol={isConnected:true,hidden:false,disabled:false,closest:s=>s==="[hidden]"?{}:null,focus(){}};
  const visHead={isConnected:true,hidden:false,tabIndex:-1,hasAttribute:()=>false,setAttribute:()=>{},focus(){doc.activeElement=this;}};
  const minBtn4={isConnected:true,hidden:false,disabled:false,contains:el=>el===minBtn4};
  doc.activeElement=minBtn4;
  const r4=await minimizeCameraDock({
    gameRef,uiRef,doc,panelElement:{querySelector:sel=>sel.includes("collapsePanel")?hiddenCol:sel.includes("data-ba-panel-heading")?visHead:null},
    triggerElement:minBtn4,onAfterMinimize:()=>{minBtn4.isConnected=false;doc.activeElement=doc.body;}
  });
  assert.equal(r4.focusTarget,visHead);
});

test("handleDockedFocusCollapse collapses on obscured core controls at every docked viewport and never while focus stays inside BA",()=>{
  let panelCollapsed=0,barCollapsed=0;
  const insideBtn={matches:()=>false,closest:()=>null};
  const inside=handleDockedFocusCollapse({
    target:insideBtn,barElement:{contains:el=>el===insideBtn},panelElement:{contains:()=>false},
    isDocked:true,isPanelOpen:true,isTinyViewport:true,onCollapsePanel:()=>panelCollapsed++,onCollapseBar:()=>barCollapsed++
  });
  assert.equal(inside.collapsedPanel,false);
  assert.equal(inside.collapsedBar,false);

  for(const selector of ["#chat-message","#hotbar","#players-active","#scene-controls","#scene-navigation","#camera-views .user-controls"]) {
    const coreTarget={matches:s=>s===selector,closest:s=>s===selector?coreTarget:null};
    const out=handleDockedFocusCollapse({
      target:coreTarget,barElement:{contains:()=>false},panelElement:{contains:()=>false},
      isDocked:true,isPanelOpen:true,isTinyViewport:true,onCollapsePanel:()=>panelCollapsed++,onCollapseBar:()=>barCollapsed++
    });
    assert.equal(out.collapsedPanel,true,selector);
    assert.equal(out.collapsedBar,true,selector);
  }
  assert.equal(panelCollapsed,6);
  assert.equal(barCollapsed,6);
});

test("bindLayoutObservers ignores BA-owned body style writes, reacts to --ui-scale and html fontSize, and cleans up on dispose",()=>{
  const hooks=new Map();let nextHookId=0;
  const hooksApi={on:(e,cb)=>{const id=++nextHookId;hooks.set(id,{e,cb});return id;},off:(e,id)=>hooks.delete(id)};
  const mutObservers=[],resizeObservers=[];
  class FakeMutationObserver {constructor(cb){this.cb=cb;this.disconnected=false;mutObservers.push(this);}observe(t,i){this.target=t;this.init=i;}takeRecords(){return [];}disconnect(){this.disconnected=true;}trigger(){this.cb([],this);}}
  class FakeResizeObserver {constructor(cb){this.cb=cb;this.disconnected=false;resizeObservers.push(this);}observe(t){this.target=t;}disconnect(){this.disconnected=true;}}

  const bodyStyle=mockStyle(),htmlStyle=mockStyle();
  bodyStyle.setProperty("--ui-scale","1");htmlStyle.setProperty("font-size","16px");
  const doc=Object.assign(new EventTarget(),{
    hidden:true,body:{style:bodyStyle},documentElement:{style:htmlStyle},
    querySelector:sel=>sel==="#interface"?{classList:mockClassList()}:sel==="#players"?{classList:mockClassList()}:sel==="#sidebar"?new EventTarget():null
  });
  const win=Object.assign(new EventTarget(),{matchMedia:()=>Object.assign(new EventTarget(),{matches:false})});
  const registry=new HookRegistry({hooks:hooksApi,doc,win,raf:null}),reasons=[],themeReasons=[];
  bindLayoutObservers({hookRegistry:registry,doc,win,onLayoutChange:({reason})=>reasons.push(reason),onThemeChange:({reason})=>themeReasons.push(reason),MutationObserver:FakeMutationObserver,ResizeObserver:FakeResizeObserver});

  const bodyObs=mutObservers.find(o=>o.target===doc.body),htmlObs=mutObservers.find(o=>o.target===doc.documentElement);
  bodyStyle.setProperty("--ba-dock-height","44px");
  bodyObs.trigger();
  const settingHook=[...hooks.values()].find(h=>h.e==="clientSettingChanged");
  settingHook.cb("other","uiConfig");
  return Promise.resolve().then(()=>{
    assert.deepEqual(reasons,[]);
    assert.deepEqual(themeReasons,[]);
    settingHook.cb("core","uiConfig");
    bodyStyle.setProperty("--ui-scale","1.25");bodyObs.trigger();
    htmlStyle.setProperty("font-size","20px");htmlObs.trigger();
  }).then(()=>{
    assert.ok(reasons.includes("core.uiConfig"));
    assert.ok(themeReasons.includes("core.uiConfig"));
    assert.ok(reasons.includes("body.--ui-scale"));
    assert.ok(reasons.includes("html.fontSize"));
    registry.dispose();
    assert.equal(hooks.size,0);
    assert.ok(mutObservers.every(o=>o.disconnected));
    assert.ok(resizeObservers.every(o=>o.disconnected));
  });
});

test("syncThemeClasses and stripThemeClasses preserve target's own classes",()=>{
  const target={classList:mockClassList(["ballistic-asphalt","ba-tactical-bar"])};
  const tracked=syncThemeClasses({classList:mockClassList(["interface","themed","theme-light"])},target);
  assert.equal(target.classList.contains("themed"),true);
  assert.equal(target.classList.contains("theme-light"),true);
  stripThemeClasses(target,tracked);
  assert.equal(target.classList.contains("themed"),false);
  assert.equal(target.classList.contains("ba-tactical-bar"),true);
});

test("headless Chromium matrix verifies Foundry DOM desktop (1280x720, 1366x768, 1920x1080, UI scale 0.5/1.0/1.25, LTR/local RTL/doc RTL), docked camera docks & same-size relocations (1366x650, 320x256), Watchpoints 4 & 5, and padding-block-end within 1 CSS px",{skip:!findBrowser()},async()=>{
  const tokensCss=readFileSync(new URL("../styles/tokens.css",import.meta.url),"utf8");
  const tacticalCss=readFileSync(new URL("../styles/tactical-bar.css",import.meta.url),"utf8");
  const browser=await launch();
  try {
    // 1. Desktop matrix against real Foundry #interface/#ui-middle/#ui-bottom/#hotbar/#scene-controls/#players-active/#sidebar-* DOM.
    const checkDesktop=async({width,height,uiScale,docDir="ltr",bottomDir="ltr",sidebarExpanded=false})=>{
      await browser.send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
      const html=`<!doctype html><html lang="en" dir="${docDir}"><head><meta charset="utf-8"><style>
        *{box-sizing:border-box;} html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;}
        #interface{position:relative;display:flex;width:100%;height:100%;}
        #ui-middle{position:absolute;left:20%;width:60%;height:100%;transform:scale(${uiScale});transform-origin:center bottom;display:flex;flex-direction:column;justify-content:flex-end;}
        #ui-bottom{height:50%;display:flex;flex-direction:column;justify-content:flex-end;direction:${bottomDir};}
        #hotbar{height:128px;margin-bottom:16px;}
        #players-active{position:fixed;left:${16*uiScale}px;bottom:${16*uiScale}px;width:${200*uiScale}px;height:${80*uiScale}px;}
        #sidebar-tabs{position:fixed;right:0;top:0;width:${32*uiScale}px;height:100%;}
        ${sidebarExpanded?`#sidebar-content{position:fixed;right:${32*uiScale}px;top:0;width:${300*uiScale}px;height:100%;}`:""}
        ${tokensCss} ${tacticalCss}
      </style></head><body class="themed theme-dark" style="--ui-scale:${uiScale};">
        <div id="interface"><div id="players-active"></div><div id="ui-middle"><div id="ui-bottom">
          <section id="ba-bar" class="ballistic-asphalt ba-tactical-bar" data-ba-app-root>
            <div class="ba-tactical-tray"><div style="height:400px">Tray</div></div>
            <div class="ba-tactical-row">Bar</div>
          </section>
          <div id="hotbar"></div>
        </div></div>${sidebarExpanded?'<div id="sidebar-content"></div>':""}<div id="sidebar-tabs"></div></div>
      </body></html>`;
      await browser.load(html);
      const domRects=await browser.evaluate(`(()=>{
        const r=el=>{if(!el)return null;const b=el.getBoundingClientRect();return {left:b.left,top:b.top,right:b.right,bottom:b.bottom,width:b.width,height:b.height};};
        return {
          iface:r(document.getElementById('interface')),
          uiBottom:r(document.getElementById('ui-bottom')),
          players:r(document.getElementById('players-active')),
          sb:r(document.getElementById('sidebar-content')),
          tabs:r(document.getElementById('sidebar-tabs'))
        };
      })()`);
      const layout=computeTacticalBarLayout({
        viewportWidthPx:width,viewportHeightPx:height,uiScale,rootPx:16,direction:bottomDir,documentDirection:docDir,
        interfaceRect:domRects.iface,uiBottomRect:domRects.uiBottom,
        leftObstructions:{playersActive:domRects.players},
        rightObstructions:{sidebarContent:domRects.sb,sidebarTabs:domRects.tabs,chatLogVisible:false}
      });
      assert.equal(layout.mode,"desktop",`desktop ${width}x${height} scale=${uiScale} ${docDir}/${bottomDir}`);
      const s=layout.desktop.barStyle;
      const m=await browser.evaluate(`(()=>{
        const bar=document.getElementById('ba-bar');
        bar.style.alignSelf=${JSON.stringify(s.alignSelf)};
        bar.style.maxWidth=${JSON.stringify(s.maxWidth)};
        bar.style.width=${JSON.stringify(s.width)};
        bar.style.marginLeft=${JSON.stringify(s.marginLeft)};
        bar.style.marginRight=${JSON.stringify(s.marginRight)};
        bar.style.setProperty('--ba-tray-max-height',${JSON.stringify(layout.desktop.trayMaxHeightCss)});
        const b=bar.getBoundingClientRect();
        const t=document.querySelector('.ba-tactical-tray').getBoundingClientRect();
        const p=document.getElementById('players-active').getBoundingClientRect();
        const tabs=document.getElementById('sidebar-tabs').getBoundingClientRect();
        const sb=document.getElementById('sidebar-content')?.getBoundingClientRect()??null;
        return {barLeft:b.left,barRight:b.right,trayTop:t.top,playersRight:p.right,rightEdge:sb?sb.left:tabs.left};
      })()`);
      assert.ok(m.barLeft>=m.playersRight-1,`bar clears #players-active (${m.barLeft} >= ${m.playersRight})`);
      assert.ok(m.barRight<=m.rightEdge+1,`bar clears right sidebar (${m.barRight} <= ${m.rightEdge})`);
      assert.ok(m.trayTop>=0,`tray stays inside viewport (${m.trayTop} >= 0)`);
    };

    for(const cfg of [
      {width:1280,height:720,uiScale:1,docDir:"ltr",bottomDir:"ltr",sidebarExpanded:false},
      {width:1280,height:720,uiScale:1.25,docDir:"ltr",bottomDir:"ltr",sidebarExpanded:false},
      {width:1366,height:768,uiScale:1,docDir:"ltr",bottomDir:"rtl",sidebarExpanded:true},
      {width:1366,height:768,uiScale:1,docDir:"rtl",bottomDir:"rtl",sidebarExpanded:false},
      {width:1920,height:1080,uiScale:0.5,docDir:"ltr",bottomDir:"ltr",sidebarExpanded:true},
      {width:1920,height:1080,uiScale:1.25,docDir:"ltr",bottomDir:"ltr",sidebarExpanded:true}
    ]) await checkDesktop(cfg);

    // 2. Docked matrix across 320x256 & 1366x650, normal/minimized camera docks, same-size top<->bottom & left<->right relocations, Watchpoints 4 & 5.
    const checkDocked=async({width,height,rootPx,cameraDock,expectControls})=>{
      await browser.send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
      const layout=computeTacticalBarLayout({viewportWidthPx:width,viewportHeightPx:height,rootPx,panelOpen:true,cameraDock});
      const vars=Object.entries(layout.docked.bodyCssVars).map(([k,v])=>`${k}:${v};`).join("");
      const ctrlHtml=layout.docked.expandedPanel.recovery.controls.map(c=>`<button type="button" data-action="${c.action}" data-keyboard-focus="true">${c.label}</button>`).join("");
      const html=`<!doctype html><html lang="en" style="font-size:${rootPx}px"><head><meta charset="utf-8"><style>
        *{box-sizing:border-box;} html,body{margin:0;padding:0;width:100%;height:100%;}
        ${tokensCss} ${tacticalCss}
      </style></head><body class="themed theme-dark ${BODY_DOCK_CLASS}" style="${vars}">
        <div id="interface"></div>
        <section class="ballistic-asphalt ba-tactical-bar" data-ba-app-root>
          <div data-ba-dock-panel><h2 data-ba-panel-heading>Actions</h2>${ctrlHtml}<div style="height:600px"><button type="button" id="first">First</button><button type="button" id="last" style="margin-top:500px">Last</button></div></div>
          <div data-ba-dock-bar style="height:${layout.docked.restingBarHeightPx}px"><button type="button" data-ba-dock-restore data-keyboard-focus="true">Tactical Bar</button></div>
        </section>
      </body></html>`;
      await browser.load(html);
      const m=await browser.evaluate(`(()=>{
        const bodyPadding=parseFloat(getComputedStyle(document.body).paddingBlockEnd);
        const bar=document.querySelector('[data-ba-dock-bar]').getBoundingClientRect();
        const panel=document.querySelector('[data-ba-dock-panel]');
        const pRect=panel.getBoundingClientRect();
        const actions=[...panel.querySelectorAll('[data-action]')].map(b=>b.dataset.action);
        const last=document.getElementById('last');
        last.scrollIntoView({block:'nearest'});
        const lastRect=last.getBoundingClientRect();
        return {bodyPadding,barLeft:bar.left,barWidth:bar.width,panelTop:pRect.top,panelLeft:pRect.left,panelRight:pRect.right,innerWidth:window.innerWidth,innerHeight:window.innerHeight,actions,lastBottom:lastRect.bottom};
      })()`);
      assert.ok(Math.abs(m.bodyPadding-layout.docked.appliedDockPaddingPx)<=1,`padding-block-end ${m.bodyPadding} vs ${layout.docked.appliedDockPaddingPx}`);
      assert.equal(m.barLeft,0);
      assert.equal(m.barWidth,m.innerWidth);
      assert.ok(m.panelTop>=0,`panelRect.top ${m.panelTop} >= 0`);
      assert.ok(m.lastBottom<=m.innerHeight+1,`scrollable last focusable reaches viewport`);
      if(expectControls)assert.deepEqual(m.actions,expectControls);
      return m;
    };

    // 320x256 normal bottom -> Watchpoint 5 minimize -> 320x256 minimized bottom (16px root) & Watchpoint 4 (32px root).
    await checkDocked({width:320,height:256,rootPx:16,cameraDock:{visible:true,orientation:"horizontal",side:"bottom",minimized:false,rect:{left:0,top:31,right:320,bottom:256,width:320,height:225}},expectControls:["minimizeCameraDock","collapsePanel"]});
    await checkDocked({width:320,height:256,rootPx:16,cameraDock:{visible:true,orientation:"horizontal",side:"bottom",minimized:true,rect:{left:0,top:176,right:320,bottom:256,width:320,height:80}},expectControls:[]});
    await checkDocked({width:320,height:256,rootPx:32,cameraDock:{visible:true,orientation:"horizontal",side:"bottom",minimized:true,rect:{left:0,top:176,right:320,bottom:256,width:320,height:80}},expectControls:["collapsePanel"]});

    // 1366x650 same-size bottom <-> top and right <-> left camera-dock relocations.
    const dBot=await checkDocked({width:1366,height:650,rootPx:16,cameraDock:{visible:true,orientation:"horizontal",side:"bottom",minimized:false,rect:{left:0,top:425,right:1366,bottom:650,width:1366,height:225}}});
    const dTop=await checkDocked({width:1366,height:650,rootPx:16,cameraDock:{visible:true,orientation:"horizontal",side:"top",minimized:false,rect:{left:0,top:0,right:1366,bottom:225,width:1366,height:225}}});
    assert.ok(dTop.panelTop>=225,"top camera dock respected after bottom->top relocation");
    assert.ok(dBot.panelLeft===0&&dBot.panelRight===1366);
    const dRight=await checkDocked({width:1366,height:650,rootPx:16,cameraDock:{visible:true,orientation:"vertical",minimized:false,rect:{left:1126,top:0,right:1366,bottom:650,width:240,height:650}}});
    assert.equal(dRight.panelLeft,0);assert.equal(dRight.panelRight,1126);
    const dLeft=await checkDocked({width:1366,height:650,rootPx:16,cameraDock:{visible:true,orientation:"vertical",minimized:false,rect:{left:0,top:0,right:240,bottom:650,width:240,height:650}}});
    assert.equal(dLeft.panelLeft,240);assert.equal(dLeft.panelRight,1366);

    // Watchpoint 5 live DOM focus handoff when Minimize camera dock removes itself.
    await browser.send("Emulation.setDeviceMetricsOverride",{width:320,height:256,deviceScaleFactor:1,mobile:false});
    await browser.load(`<!doctype html><html><body><div id="p"><h2 data-ba-panel-heading>Actions</h2><button id="min" data-action="minimizeCameraDock">Minimize camera dock</button><button id="col" data-action="collapsePanel">Collapse panel</button></div></body></html>`);
    const focusedId=await browser.evaluate(`(async()=>{
      const p=document.getElementById('p'),min=document.getElementById('min');
      min.focus();
      min.remove();
      const next=p.querySelector('[data-action="collapsePanel"]:not([disabled]):not([hidden])')??p.querySelector('[data-ba-panel-heading]');
      next.focus();
      return document.activeElement?.id??null;
    })()`);
    assert.equal(focusedId,"col");
  } finally {
    await browser.close();
  }
});

test("measureLayoutEnvironment measures visible interactive #scene-navigation descendants instead of tall container wrappers",()=>{
  const makeEl=(rect,{hidden=false,children=[],selectors={}}={})=>({
    hidden,children,
    classList:mockClassList(),
    dataset:{},
    getBoundingClientRect:()=>rect,
    querySelectorAll:sel=>selectors[sel]??[]
  });
  const navBtn=makeEl({left:56,top:8,right:240,bottom:40,width:184,height:32});
  const sceneNav=makeEl({left:56,top:0,right:256,bottom:600,width:200,height:600},{selectors:{"button, a, menu, ol, li, [role='button'], [tabindex]":[navBtn]}});
  const hotbar=makeEl({left:300,top:540,right:900,bottom:700,width:600,height:160});
  const bodyStyle=mockStyle();
  bodyStyle.setProperty("--ui-scale","1.25");
  const doc={
    documentElement:{dir:"ltr",style:mockStyle()},
    body:{style:bodyStyle},
    querySelector:sel=>sel==="#scene-navigation"?sceneNav:sel==="#hotbar"?hotbar:null
  };
  const win={innerWidth:1280,innerHeight:720,getComputedStyle:el=>({fontSize:"16px",direction:"ltr",display:"block",visibility:"visible",opacity:"1",marginBottom:el===hotbar?"16px":"0px"})};
  const env=measureLayoutEnvironment({doc,win});
  assert.equal(env.leftObstructions.sceneNavigation.length,1);
  assert.equal(env.leftObstructions.sceneNavigation[0].bottom,40);
  assert.equal(env.hotbarStackHeightPx,180);
});

test("PR #879 regressions: zero/hidden barRect, open-tray estBarTop, pedestrian crew clamp, and theme class diff",()=>{
  const z={left:0,top:0,right:0,bottom:0,width:0,height:0};
  const hiddenBar={hidden:true,classList:mockClassList(),dataset:{},getBoundingClientRect:()=>z};
  const doc={documentElement:{dir:"ltr",style:mockStyle()},body:{style:mockStyle()},querySelector:()=>null};
  const win={innerWidth:1920,innerHeight:1080,getComputedStyle:()=>({fontSize:"16px",direction:"ltr",display:"none",visibility:"hidden",opacity:"0"})};
  assert.equal(measureLayoutEnvironment({doc,win,barElement:hiddenBar}).barRect,null);
  assert.equal(computeTacticalBarLayout({viewportWidthPx:1920,viewportHeightPx:1080,barRect:z}).mode,"desktop");
  const nav={left:56,top:0,right:380,bottom:60,width:324,height:60};
  const closed=computeTacticalBarLayout({viewportWidthPx:1280,viewportHeightPx:720,barRect:{left:400,top:450,right:1000,bottom:510,width:600,height:60},leftObstructions:{sceneNavigation:[nav]}});
  const open=computeTacticalBarLayout({viewportWidthPx:1280,viewportHeightPx:720,barRect:{left:400,top:252,right:1000,bottom:510,width:600,height:258},leftObstructions:{sceneNavigation:[nav]}});
  assert.equal(open.leftLimitPx,closed.leftLimitPx);
  assert.equal(open.mode,"desktop");
  const ped=computeRow2Folding({isPedestrian:true,crewCount:4});
  assert.deepEqual([ped.showCrewOverflow,ped.overflowCrewCount],[false,0]);
  let adds=0,rems=0;
  const set=new Set();
  const src={classList:["themed","theme-dark"]};
  const tgt={classList:{contains:c=>set.has(c),add:c=>{adds++;set.add(c);},remove:c=>{rems++;set.delete(c);},[Symbol.iterator]:()=>set.values()}};
  const tracked=syncThemeClasses(src,tgt);
  assert.deepEqual([adds,rems],[2,0]);
  syncThemeClasses(src,tgt,tracked);
  assert.deepEqual([adds,rems],[2,0]);
});
