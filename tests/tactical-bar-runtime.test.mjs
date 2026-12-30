// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_TACTICAL_BAR_KEYBINDINGS,
  FORBIDDEN_KEYBINDING_KEYS,
  TACTICAL_BAR_DRAG_GUARD_MESSAGE,
  TACTICAL_BAR_SYSTEM_ID,
  TACTICAL_BAR_TOOL_ICON,
  TACTICAL_BAR_TOOL_NAME,
  TACTICAL_BAR_TOOL_TITLE,
  assertSafeKeybindings,
  createPreMoveTokenGuard,
  createTacticalBarAutoOpen,
  createTacticalBarMenuClass,
  isForbiddenKeybindingKey,
  registerTacticalBarKeybindings,
  registerTacticalBarSceneControl,
  syncTacticalBarSceneControl
} from "../module/sheets/tactical-bar-runtime.mjs";

const GM={id:"gm-1",isGM:true,role:4};
const PLAYER={id:"player-1",isGM:false,role:1};

test("createTacticalBarMenuClass delegates directly to singleton openBar Promise before super.render and works when canvas.ready is false",async()=>{
  const previousCanvas=globalThis.canvas;
  const previousFoundry=globalThis.foundry;
  const instances=new Map();
  let superRenderCalls=0;

  class SpyApplicationV2 {
    constructor(options={}) {
      this.id=`throwaway-${instances.size+1}`;
      this.options=options;
      this.rendered=false;
    }
    async render() {
      superRenderCalls++;
      instances.set(this.id,this);
      this.rendered=true;
      throw new Error("super.render() must never be called by Settings-menu shim");
    }
  }

  globalThis.canvas={ready:false};
  globalThis.foundry={applications:{instances,api:{ApplicationV2:SpyApplicationV2}}};

  try {
    const singleton={id:"ba-tactical-bar",rendered:true};
    const singletonPromise=Promise.resolve(singleton);
    const openCalls=[];
    const openBar=options=>{
      openCalls.push(options);
      return singletonPromise;
    };

    // Uses globalThis.foundry.applications.api.ApplicationV2 by default when Base is omitted.
    const MenuClass=createTacticalBarMenuClass({openBar});
    const firstShim=new MenuClass();
    const returnedPromise=firstShim.render({tab:"gm"});

    assert.equal(returnedPromise,singletonPromise,"returns exact singleton Promise without wrapping");
    assert.equal(await returnedPromise,singleton);
    assert.equal(superRenderCalls,0,"never invokes super.render()");
    assert.equal(instances.size,0,"never registers a throwaway instance in foundry.applications.instances");
    assert.equal(firstShim.rendered,false,"never mounts a throwaway frame");
    assert.deepEqual(openCalls,[{force:true,source:"settings-menu",tab:"gm"}]);

    // Foundry instantiates a fresh menu class on every Settings click and may pass boolean force.
    const secondShim=new MenuClass();
    const boolPromise=secondShim.render(true,{reason:"menu-click"});
    assert.equal(boolPromise,singletonPromise);
    assert.equal(superRenderCalls,0);
    assert.equal(instances.size,0);
    assert.deepEqual(openCalls[1],{force:true,source:"settings-menu",reason:"menu-click"});

    // Explicit Base option and headless fallback when foundry is absent.
    delete globalThis.foundry;
    const HeadlessMenu=createTacticalBarMenuClass({openBar:opts=>({opened:true,opts})});
    const headlessResult=await new HeadlessMenu().render();
    assert.deepEqual(headlessResult,{opened:true,opts:{force:true,source:"settings-menu"}});

    // Synchronous throw in openBar becomes a rejected Promise without calling super.render().
    const ThrowingMenu=createTacticalBarMenuClass({
      Base:SpyApplicationV2,
      openBar(){throw new Error("boom");}
    });
    await assert.rejects(()=>new ThrowingMenu().render(),/boom/);
    assert.equal(superRenderCalls,0);

    // Missing openBar resolves cleanly to null.
    const NoopMenu=createTacticalBarMenuClass({Base:SpyApplicationV2});
    assert.equal(await new NoopMenu().render(),null);
    assert.equal(superRenderCalls,0);
  } finally {
    globalThis.canvas=previousCanvas;
    globalThis.foundry=previousFoundry;
  }
});

test("registerTacticalBarSceneControl registers idempotent toggle tool in Foundry v14 object-map and legacy array forms and ignores missing controls",async()=>{
  // Missing or malformed controls are ignored cleanly.
  assert.equal(registerTacticalBarSceneControl(null,{toggleBar:()=>{}}),null);
  assert.equal(registerTacticalBarSceneControl(undefined,{toggleBar:()=>{}}),null);
  assert.equal(registerTacticalBarSceneControl({},{toggleBar:()=>{}}),null);
  assert.equal(registerTacticalBarSceneControl([{name:"lighting",tools:[]}]),null);
  assert.equal(registerTacticalBarSceneControl({tokens:{name:"tokens",tools:42}}),null);

  // 1. Foundry v14 object-map controls.tokens.tools
  let open=false;
  const toggleCalls=[];
  const controlsMap={
    tokens:{
      name:"tokens",
      tools:{
        select:{name:"select",order:0},
        target:{name:"target",order:1}
      }
    }
  };
  const tool=registerTacticalBarSceneControl(controlsMap,{
    toggleBar(active,ctx){
      toggleCalls.push({active,source:ctx.source,event:ctx.event});
      open=active;
    },
    isOpen:()=>open
  });

  assert.equal(controlsMap.tokens.tools[TACTICAL_BAR_TOOL_NAME],tool);
  assert.equal(tool.name,TACTICAL_BAR_TOOL_NAME);
  assert.equal(tool.title,TACTICAL_BAR_TOOL_TITLE);
  assert.equal(tool.icon,TACTICAL_BAR_TOOL_ICON);
  assert.equal(tool.order,2);
  assert.equal(tool.visible,true);
  assert.equal(tool.toggle,true);
  assert.equal(tool.button,false,"never sets both toggle and button true simultaneously");
  assert.equal(tool.active,false);
  assert.equal("onClick" in tool,false,"uses v14 onChange without deprecated onClick");

  const fakeEvent={type:"click"};
  tool.onChange(fakeEvent,true);
  assert.equal(open,true);
  assert.equal(tool.active,true);
  assert.deepEqual(toggleCalls,[{active:true,source:"scene-controls",event:fakeEvent}]);

  // Re-registering updates in place without duplicating keys or shifting order.
  const updated=registerTacticalBarSceneControl(controlsMap,{
    toggleBar(active){open=active;},
    isOpen:()=>open
  });
  assert.equal(updated,tool);
  assert.equal(Object.keys(controlsMap.tokens.tools).length,3);
  assert.equal(updated.order,2);
  assert.equal(updated.active,true);

  // Button-mode compatibility sets button:true, toggle:false and toggles via isOpen().
  const buttonControls={tokens:{name:"tokens",tools:{}}};
  const btnTool=registerTacticalBarSceneControl(buttonControls,{
    button:true,
    toggleBar:async active=>{await Promise.resolve();open=active;},
    isOpen:()=>open
  });
  assert.equal(btnTool.button,true);
  assert.equal(btnTool.toggle,false);
  assert.equal(btnTool.active,true);
  await btnTool.onChange(fakeEvent,true);
  await Promise.resolve();
  assert.equal(open,false,"button mode inverts isOpen() even though Foundry passes active=true");
  assert.equal(btnTool.active,false);

  // 2. Legacy array controls + array tools (both "tokens" and legacy "token" names).
  const legacyControls=[
    {name:"lighting",tools:[]},
    {name:"token",tools:[{name:"select",order:0}]}
  ];
  const legacyTool=registerTacticalBarSceneControl(legacyControls,{
    toggleBar(active){open=active;},
    isOpen:()=>open
  });
  assert.equal(legacyControls[1].tools.length,2);
  assert.equal(legacyControls[1].tools[1],legacyTool);
  assert.equal(legacyTool.order,1);

  // Idempotent re-registration in array form does not duplicate entry.
  open=true;
  const legacyAgain=registerTacticalBarSceneControl(legacyControls,{
    toggleBar(active){open=active;},
    isOpen:()=>open
  });
  assert.equal(legacyControls[1].tools.length,2);
  assert.equal(legacyAgain,legacyTool);
  assert.equal(legacyAgain.active,true);

  // External open/close regression (pre-review P2): clicking scene control after external state change
  // inverts live isOpen() instead of repeating the stale Foundry active flag, and sync helper updates DOM.
  let externalOpen=false;
  const externalToggleCalls=[];
  const attrs=new Map();
  const mockButton={setAttribute:(name,value)=>attrs.set(name,value)};
  const syncControls={tokens:{name:"tokens",tools:{}}};
  const syncTool=registerTacticalBarSceneControl(syncControls,{
    toggleBar(active){externalToggleCalls.push(active);externalOpen=active;},
    isOpen:()=>externalOpen
  });
  assert.equal(syncTool.active,false);
  // Opened externally (e.g., Settings menu, keybinding, or auto-open) while tool.active remained false.
  externalOpen=true;
  syncTool.onChange(fakeEvent,true);
  assert.equal(externalOpen,false,"clicking scene control closes bar even when Foundry passed stale active=true");
  assert.equal(syncTool.active,false);
  assert.deepEqual(externalToggleCalls,[false]);
  // Closed externally after tool.active was true.
  syncTool.active=true;
  externalOpen=false;
  syncTool.onChange(fakeEvent,false);
  assert.equal(externalOpen,true,"clicking scene control opens bar even when Foundry passed stale active=false");
  assert.equal(syncTool.active,true);
  assert.deepEqual(externalToggleCalls,[false,true]);
  // Explicit syncTacticalBarSceneControl keeps tool.active and aria-pressed aligned.
  const synced=syncTacticalBarSceneControl({
    uiRef:{controls:{controls:syncControls,element:{querySelector:selector=>selector===`button.tool[data-tool="${TACTICAL_BAR_TOOL_NAME}"]`?mockButton:null}}},
    active:false
  });
  assert.equal(synced.updated,true);
  assert.equal(syncTool.active,false);
  assert.equal(attrs.get("aria-pressed"),"false");
});

test("createPreMoveTokenGuard blocks non-GM participant movement/position/rotation with throttled notify and allows GM, noHook, inactive, bystanders, non-spatial updates, and isAllowedMove",()=>{
  let state={active:true,scene:"scene-1",participants:["Actor.car-1","Actor.driver-1"]};
  let clock=10_000;
  let allowedByCallback=false;
  const notices=[];
  const allowedCalls=[];

  const users=new Map([[GM.id,GM],[PLAYER.id,PLAYER]]);
  const guard=createPreMoveTokenGuard({
    getEncounter:()=>state,
    getUser:userId=>users.get(userId)??PLAYER,
    isAllowedMove:ctx=>{
      allowedCalls.push(ctx);
      return allowedByCallback;
    },
    notify:(message,meta)=>notices.push({message,meta}),
    notifyCooldownMs:1000,
    now:()=>clock
  });

  const participantToken={id:"tok-1",uuid:"Scene.scene-1.Token.tok-1",x:100,y:200,rotation:0,parent:{id:"scene-1"},actor:{uuid:"Actor.car-1"}};
  const bystanderToken={id:"tok-2",uuid:"Scene.scene-1.Token.tok-2",x:300,y:200,rotation:0,parent:{id:"scene-1"},actor:{uuid:"Actor.bystander"}};
  const otherSceneToken={id:"tok-3",uuid:"Scene.scene-2.Token.tok-3",x:100,y:200,rotation:0,parent:{id:"scene-2"},actor:{uuid:"Actor.car-1"}};

  // Non-GM participant preMoveToken blocked + notified.
  assert.equal(guard.preMoveToken(participantToken,{passed:{waypoints:[]}},{},PLAYER),false);
  assert.equal(notices.length,1);
  assert.equal(notices[0].message,TACTICAL_BAR_DRAG_GUARD_MESSAGE);
  assert.equal(notices[0].meta.hook,"preMoveToken");

  // Throttling suppresses duplicate preMoveToken notices within cooldown, then notifies after cooldown.
  clock+=250;
  assert.equal(guard.preMoveToken(participantToken,{},{},PLAYER),false);
  assert.equal(notices.length,1,"throttled within notifyCooldownMs");
  clock+=1000;
  assert.equal(guard.preMoveToken(participantToken,{},{},PLAYER),false);
  assert.equal(notices.length,2,"notifies again after cooldown expires");

  // Non-GM participant preUpdateToken blocked for x, y, and rotation changes.
  assert.equal(guard.preUpdateToken(participantToken,{x:150},{},PLAYER.id),false);
  assert.equal(notices.length,3);
  assert.equal(notices[2].meta.hook,"preUpdateToken");
  clock+=1200;
  assert.equal(guard.preUpdateToken(participantToken,{y:250},{},PLAYER.id),false);
  assert.equal(notices.length,4);
  clock+=1200;
  assert.equal(guard.preUpdateToken(participantToken,{rotation:45},{},PLAYER.id),false);
  assert.equal(notices.length,5);

  // Non-spatial updates and unchanged spatial values are allowed without notification.
  assert.equal(guard.preUpdateToken(participantToken,{name:"Red Sedan",hidden:true,light:{dim:20}},{},PLAYER.id),true);
  assert.equal(guard.preUpdateToken(participantToken,{x:100,y:200,rotation:0,name:"SamePose"},{},PLAYER.id),true);
  assert.equal(notices.length,5);

  // GM users allowed for both preMoveToken and preUpdateToken.
  assert.equal(guard.preMoveToken(participantToken,{},{},GM),true);
  assert.equal(guard.preUpdateToken(participantToken,{x:500,y:500,rotation:180},{},GM.id),true);
  assert.equal(notices.length,5);

  // noHook: true bypasses the client-side accident guard.
  assert.equal(guard.preMoveToken(participantToken,{},{noHook:true},PLAYER),true);
  assert.equal(guard.preUpdateToken(participantToken,{x:150,rotation:90},{noHook:true},PLAYER.id),true);
  assert.equal(notices.length,5);

  // Non-participant token and token on another scene are allowed.
  assert.equal(guard.preMoveToken(bystanderToken,{},{},PLAYER),true);
  assert.equal(guard.preUpdateToken(bystanderToken,{x:400,rotation:90},{},PLAYER.id),true);
  assert.equal(guard.preMoveToken(otherSceneToken,{},{},PLAYER),true);
  assert.equal(guard.preUpdateToken(otherSceneToken,{rotation:90},{},PLAYER.id),true);

  // isAllowedMove callback approval allows otherwise blocked move/update (strict synchronous true only).
  allowedByCallback=true;
  assert.equal(guard.preMoveToken(participantToken,{},{custom:"service"},PLAYER),true);
  assert.equal(guard.preUpdateToken(participantToken,{rotation:90},{custom:"service"},PLAYER.id),true);
  assert.equal(allowedCalls.at(-1).hook,"preUpdateToken");
  assert.equal(allowedCalls.at(-1).token,participantToken);
  allowedByCallback=false;

  // An async isAllowedMove returning Promise.resolve(false) must NOT pass as truthy (pre-review P3).
  const asyncGuard=createPreMoveTokenGuard({
    getEncounter:()=>state,
    getUser:()=>PLAYER,
    isAllowedMove:async()=>false,
    notify:()=>{}
  });
  assert.equal(asyncGuard.preMoveToken(participantToken,{},{},PLAYER),false);
  assert.equal(asyncGuard.preUpdateToken(participantToken,{rotation:45},{},PLAYER.id),false);

  // Inactive encounter allows movement and rotation.
  state={active:false,scene:"scene-1",participants:["Actor.car-1"]};
  assert.equal(guard.preMoveToken(participantToken,{},{},PLAYER),true);
  assert.equal(guard.preUpdateToken(participantToken,{x:150,y:250,rotation:90},{},PLAYER.id),true);
  assert.equal(notices.length,5);
});

test("registerTacticalBarKeybindings registers safe non-conflicting Foundry v14 keybindings idempotently and rejects Space, Tab, and Escape",()=>{
  // Safe no-op when gameRef or keybindings are unavailable or already initialized post-init.
  assert.deepEqual(registerTacticalBarKeybindings({gameRef:null}),{registered:[],skipped:true});
  assert.deepEqual(registerTacticalBarKeybindings({gameRef:{}}),{registered:[],skipped:true});
  assert.deepEqual(registerTacticalBarKeybindings({gameRef:{keybindings:{register(){},bindings:new Map()}}}),{registered:[],skipped:true});

  const actions=new Map();
  const registeredCalls=[];
  const gameRef={
    keybindings:{
      actions,
      register(namespace,action,config) {
        registeredCalls.push({namespace,action,config});
        actions.set(`${namespace}.${action}`,config);
      }
    }
  };

  const events=[];
  const first=registerTacticalBarKeybindings({
    gameRef,
    toggleBar:ctx=>{events.push(["toggleBar",ctx]);return true;},
    toggleDrawer:ctx=>{events.push(["toggleDrawer",ctx]);return true;},
    focusNextMover:ctx=>{events.push(["focusNextMover",ctx]);return true;},
    focusBar:ctx=>{events.push(["focusBar",ctx]);return false;}
  });

  assert.equal(first.skipped,false);
  assert.equal(first.registered.length,4);
  assert.equal(registeredCalls.length,4);

  // Verify zero Space, Tab, or Escape bindings in defaults and every registered action.
  for(const [action,entries] of Object.entries(DEFAULT_TACTICAL_BAR_KEYBINDINGS)) {
    for(const binding of entries) {
      assert.equal(isForbiddenKeybindingKey(binding.key),false,`default ${action} must not bind ${binding.key}`);
      assert.equal(FORBIDDEN_KEYBINDING_KEYS.includes(binding.key),false);
    }
  }
  for(const call of registeredCalls) {
    assert.equal(call.namespace,TACTICAL_BAR_SYSTEM_ID);
    assert.equal(call.config.repeat,false);
    assert.equal(call.config.restricted,false);
    assert.equal(call.config.precedence,1);
    for(const binding of call.config.editable) {
      assert.equal(isForbiddenKeybindingKey(binding.key),false);
    }
  }

  // Invoke registered onDown handlers and verify return semantics.
  assert.equal(actions.get(`${TACTICAL_BAR_SYSTEM_ID}.toggleTacticalBar`).onDown({key:"KeyT"}),true);
  assert.equal(actions.get(`${TACTICAL_BAR_SYSTEM_ID}.toggleParticipantDrawer`).onDown({key:"KeyO"}),true);
  assert.equal(actions.get(`${TACTICAL_BAR_SYSTEM_ID}.focusNextMover`).onDown({key:"KeyN"}),true);
  assert.equal(actions.get(`${TACTICAL_BAR_SYSTEM_ID}.focusTacticalBar`).onDown({key:"KeyB"}),false);
  assert.deepEqual(events.map(([name])=>name),["toggleBar","toggleDrawer","focusNextMover","focusBar"]);

  // Idempotent on second call (including on mocks without .actions).
  const second=registerTacticalBarKeybindings({gameRef});
  assert.deepEqual(second,{registered:[],skipped:false});
  assert.equal(registeredCalls.length,4);

  let mockCalls=0;
  const minimalGameRef={keybindings:{register(){mockCalls++;}}};
  registerTacticalBarKeybindings({gameRef:minimalGameRef});
  registerTacticalBarKeybindings({gameRef:minimalGameRef});
  assert.equal(mockCalls,4,"idempotent even when mock keybindings omits .actions");

  // Explicitly rejects Space, " ", Tab, and Escape before registering anything.
  for(const forbidden of ["Space","space"," ","Tab","tab","Escape","ESCAPE"]) {
    assert.equal(isForbiddenKeybindingKey(forbidden),true);
    assert.throws(()=>assertSafeKeybindings([{key:forbidden,modifiers:["Alt"]}],"test"),/forbidden key/i);
    let partialCount=0;
    assert.throws(()=>registerTacticalBarKeybindings({
      gameRef:{keybindings:{register(){partialCount++;}}},
      bindings:{toggleBar:undefined,toggleTacticalBar:[{key:forbidden,modifiers:["Alt"]}]}
    }),/forbidden key/i);
    assert.equal(partialCount,0,"rejects forbidden key before any partial registration");
  }
});

test("createTacticalBarAutoOpen handles ready without canvas, encounter start transitions, GM canvasReady launcher, rendered deduplication, and clean dispose",async()=>{
  const previousCanvas=globalThis.canvas;
  globalThis.canvas={ready:false};

  try {
    const hooks=new Map();
    const offCalls=[];
    let nextId=1;
    const hooksRef={
      on(event,fn) {
        const id=nextId++;
        hooks.set(id,{event,fn});
        return id;
      },
      off(event,id) {
        offCalls.push({event,id});
        if(hooks.get(id)?.event===event)hooks.delete(id);
      }
    };
    const emit=(event,...args)=>{
      for(const entry of [...hooks.values()]) {
        if(entry.event===event)assert.equal(entry.fn(...args),undefined,"an answer of false would keep canvasReady from later listeners");
      }
    };

    let encounterState={active:true,id:"enc-1"};
    let currentUser=PLAYER;
    let barState={rendered:false};
    let builtTokens=false;
    let launcherDismissed=false;
    const opens=[];

    const autoOpen=createTacticalBarAutoOpen({
      hooksRef,
      getEncounter:()=>encounterState,
      getUser:()=>currentUser,
      openBar:opts=>{
        opens.push(opts);
        barState={rendered:true};
      },
      getBar:()=>barState,
      hasBuiltSceneTokens:()=>builtTokens,
      isLauncherDismissed:()=>launcherDismissed
    });

    assert.equal(hooks.size,3,"subscribes to ready, canvasReady, and ballisticAsphaltEncounterChanged");

    // 1. Active encounter on ready opens bar even when canvas.ready === false!
    emit("ready");
    assert.equal(opens.length,1);
    assert.deepEqual(opens[0],{force:true,source:"ready",reason:"encounter-active"});

    // Already-rendered bar is not re-opened unnecessarily on canvasReady or encounter updates.
    emit("canvasReady",{scene:{id:"s1"}});
    emit("ballisticAsphaltEncounterChanged",{active:true,id:"enc-1",phase:2});
    assert.equal(opens.length,1);

    // Closing the bar mid-encounter does NOT rudely pop it back open on subsequent phase updates.
    barState={rendered:false};
    emit("ballisticAsphaltEncounterChanged",{active:true,id:"enc-1",phase:3});
    assert.equal(opens.length,1);

    // 2. Encounter ends, then a new encounter starts -> auto-opens!
    encounterState={active:false,id:""};
    emit("ballisticAsphaltEncounterChanged",encounterState);
    assert.equal(opens.length,1);

    encounterState={active:true,id:"enc-2"};
    emit("ballisticAsphaltEncounterChanged",encounterState);
    assert.equal(opens.length,2);
    assert.deepEqual(opens[1],{force:true,source:"encounter-start",reason:"encounter-started"});

    // 3. Inactive encounter on canvasReady: never opens for non-GM, opens Launcher for GM when built tokens exist.
    encounterState={active:false,id:""};
    emit("ballisticAsphaltEncounterChanged",encounterState);
    barState={rendered:false};
    builtTokens=true;
    currentUser=PLAYER;
    emit("canvasReady");
    assert.equal(opens.length,2,"players do not auto-open inactive GM Launcher");

    currentUser=GM;
    builtTokens=false;
    emit("canvasReady");
    assert.equal(opens.length,2,"GM Launcher waits for built scene tokens");

    builtTokens=true;
    launcherDismissed=true;
    emit("canvasReady");
    assert.equal(opens.length,2,"respects user-dismissed inactive Launcher");

    launcherDismissed=false;
    emit("canvasReady");
    assert.equal(opens.length,3);
    assert.deepEqual(opens[2],{force:true,source:"canvasReady",reason:"gm-launcher"});

    // 4. dispose() removes all 3 hooks idempotently and disables direct handler calls.
    autoOpen.dispose();
    autoOpen.dispose();
    assert.equal(hooks.size,0);
    assert.equal(offCalls.length,3);

    barState={rendered:false};
    encounterState={active:true,id:"enc-3"};
    assert.equal(autoOpen.handleReady(),false);
    assert.equal(autoOpen.handleCanvasReady(),false);
    assert.equal(autoOpen.handleEncounterChanged({active:true,id:"enc-3"}),false);
    assert.equal(opens.length,3,"disposed controller never re-opens bar");

    // 5. Async rejection and sync throw in openBar are handled cleanly via onError (pre-review P3).
    const errors=[];
    const rejectingAutoOpen=createTacticalBarAutoOpen({
      hooksRef:null,
      getEncounter:()=>({active:true,id:"enc-reject"}),
      openBar:()=>Promise.reject(new Error("render failed")),
      getBar:()=>({rendered:false}),
      onError:(error,meta)=>errors.push({message:error.message,meta})
    });
    assert.equal(rejectingAutoOpen.handleReady(),true);
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(errors,[{message:"render failed",meta:{source:"ready",reason:"encounter-active"}}]);

    const throwingAutoOpen=createTacticalBarAutoOpen({
      hooksRef:null,
      getEncounter:()=>({active:true,id:"enc-throw"}),
      openBar(){throw new Error("sync failure");},
      getBar:()=>({rendered:false}),
      onError:(error,meta)=>errors.push({message:error.message,meta})
    });
    assert.equal(throwingAutoOpen.handleReady(),false);
    assert.equal(errors.at(-1).message,"sync failure");
  } finally {
    globalThis.canvas=previousCanvas;
  }
});
