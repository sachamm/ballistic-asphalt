// SPDX-License-Identifier: GPL-3.0-only
// Puts the Tactical Bar into the running system (#950): one bar with live context and the real dispatcher, opened by
// itself, from the Scene Controls, from the settings menu and from the keyboard, and the guard on dragged counters.
import {encounter} from "../services/gameplay.mjs";
import {showCanvasGizmo} from "./canvas-gizmo.mjs";
import {showCollisionOverlay} from "./collision-overlay.mjs";
import {TacticalBarApp} from "./tactical-bar-app.mjs";
import {TACTICAL_BAR_APP_ID} from "./tactical-bar-vm.mjs";
import {createTacticalBarDispatch} from "./tactical-bar-actions.mjs";
import {createTacticalBarInput} from "./tactical-bar-context.mjs";
import {followActingCounter} from "./tactical-bar-counter.mjs";
import {
  createPreMoveTokenGuard, createTacticalBarAutoOpen, createTacticalBarMenuClass, registerTacticalBarKeybindings,
  registerTacticalBarSceneControl, syncTacticalBarSceneControl, TACTICAL_BAR_SYSTEM_ID
} from "./tactical-bar-runtime.mjs";
import {
  chooseAutopilot, chooseSweep, clearTacticalPreview, confirmAction, focusSender, openConflictDiagnostic,
  openLegacyReconciliation, openPaidArmor, openRepairRoster, openReport, openVehicleRecord, previewTacticalMove, returnToVehicle, showPoint, viewScene
} from "./tactical-bar-services.mjs";

const failed=error=>{
  console.error("ballistic-asphalt | Tactical Bar",error);
  globalThis.ui?.notifications?.error?.(error?.message||"The Tactical Bar could not complete that action.");
};
// A dialog's own refusal (another GM is in charge, a record changed) is shown as it is written.
const shown=open=>async args=>{try{await open(args);}catch(error){failed(error);}};

/** The bar's class with its live inputs. Built once, when the first bar opens. */
export function createTacticalBar({App=TacticalBarApp,getInput=createTacticalBarInput(),dispatch,state=encounter}={}) {
  dispatch??=createTacticalBarDispatch({
    confirm:confirmAction,openReport,chooseAutopilot,chooseSweep,runViewerSafePreview:previewTacticalMove,previewPoint:showPoint,
    openConflictDiagnostic:shown(openConflictDiagnostic),openRepairRoster:shown(openRepairRoster),
    openLegacyReconciliation:shown(openLegacyReconciliation),openWireframe:shown(openVehicleRecord),
    openPaidArmor:shown(openPaidArmor),viewScene:shown(viewScene),focusSender,returnToVehicle
  });
  const live=async ({ui,app})=>{
    followActingCounter(ui,{state:state(),canvas:globalThis.canvas,user:globalThis.game?.user});
    return getInput({ui,app});
  };
  return App.getInstance({getInput:live,dispatch,clearPreview:clearTacticalPreview,showGizmo:showCanvasGizmo,
    showCollision:overlay=>showCollisionOverlay(overlay,{origin:TACTICAL_BAR_APP_ID})});
}

/** Call from `init`. Returns the bar's controls, for the public API and tests. */
export function registerTacticalBar({hooks=globalThis.Hooks,App=TacticalBarApp,create=createTacticalBar,state=encounter,gameRef=globalThis.game}={}) {
  const current=()=>App.instance??null;
  // Between encounters a player's bar stays rendered but hidden, which is not open to them.
  const isOpen=()=>Boolean(current()?.rendered&&!current().element?.hidden);
  const sync=()=>syncTacticalBarSceneControl({isOpen});
  // A GM who closes the launcher is not shown it again until the page reloads or they open the bar.
  let dismissed=false;
  const openBar=async (options={})=>{
    dismissed=false;
    const bar=create({App});
    await bar.render({...options,force:true});
    sync();
    return bar;
  };
  const closeBar=async ()=>{
    if(!state()?.active)dismissed=true;
    await current()?.close();
    sync();
  };
  // Only the GM has anything to do in the bar before an encounter starts.
  const tooEarly=()=>{
    if(state()?.active||gameRef.user?.isGM)return false;
    globalThis.ui?.notifications?.info?.("The Tactical Bar opens by itself when the GM starts an encounter.");
    sync();
    return true;
  };
  // Opens the bar from a menu or a sheet's button, or says why there is none yet.
  const showBar=async options=>tooEarly()?null:openBar(options);
  const toggleBar=()=>tooEarly()?Promise.resolve():(isOpen()?closeBar():openBar()).catch(failed);
  // Keyboard commands other than the toggle act on an open bar and leave the key to others without one, or while it is hidden.
  const withBar=run=>()=>{
    const bar=current();
    if(!isOpen())return false;
    Promise.resolve(run(bar)).catch(failed);
    return true;
  };

  gameRef.settings.registerMenu(TACTICAL_BAR_SYSTEM_ID,"tacticalBar",{
    name:"Tactical Bar",label:"Open the Tactical Bar",icon:"fa-solid fa-car-side",restricted:false,
    hint:"Play an encounter from one bar: speed, movement, firing, collisions and turn order. It opens by itself when an encounter starts.",
    type:createTacticalBarMenuClass({openBar:showBar})
  });
  registerTacticalBarKeybindings({gameRef,toggleBar:()=>{toggleBar();},
    toggleDrawer:withBar(bar=>bar.toggleDrawer()),focusNextMover:withBar(bar=>bar.focusNextMover()),focusBar:withBar(bar=>bar.focusBar())});

  hooks.on("getSceneControlButtons",controls=>{registerTacticalBarSceneControl(controls,{toggleBar,isOpen});});
  const guard=createPreMoveTokenGuard({getEncounter:state});
  hooks.on("preMoveToken",guard.preMoveToken);
  hooks.on("preUpdateToken",guard.preUpdateToken);
  hooks.on("renderTacticalBar",sync);
  // A saved change makes a drawn preview out of date; the bar's own refresh follows from its hooks.
  hooks.on("ballisticAsphaltEncounterChanged",()=>{const bar=current();if(bar)bar.ui.preview=null;});
  createTacticalBarAutoOpen({hooksRef:hooks,getEncounter:state,openBar,getBar:current,isLauncherDismissed:()=>dismissed,
    hasBuiltSceneTokens:canvas=>Boolean(canvas?.scene?.tokens?.some?.(token=>token.actor?.type==="vehicle"&&token.actor.system.initialized))});
  return {openBar,showBar,closeBar,toggleBar,isOpen,current};
}
