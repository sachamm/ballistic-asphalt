// SPDX-License-Identifier: GPL-3.0-only
// Tactical Bar runtime integration helpers (UI/UX Workbench Spec v10.1 §§3.1, 3.5, 7.5; #886):
// Settings-menu ApplicationV2 shim, Scene Controls toggle registration, client-side
// preMoveToken/preUpdateToken accident guards, safe keybindings, and auto-open hooks.

export const TACTICAL_BAR_SYSTEM_ID="ballistic-asphalt";
export const TACTICAL_BAR_TOOL_NAME="tacticalBar";
export const TACTICAL_BAR_TOOL_TITLE="Tactical Bar";
export const TACTICAL_BAR_TOOL_ICON="fa-solid fa-car-side";
export const TACTICAL_BAR_DRAG_GUARD_MESSAGE="Use the Tactical Bar to move or turn counters during an active encounter.";
export const TACTICAL_BAR_DEFAULT_NOTIFY_COOLDOWN_MS=1500;
export const TACTICAL_BAR_SPATIAL_TOKEN_FIELDS=Object.freeze(["x","y","rotation"]);
export const FORBIDDEN_KEYBINDING_KEYS=Object.freeze(["Space","Tab","Escape"]);

export const DEFAULT_TACTICAL_BAR_KEYBINDINGS=Object.freeze({
  toggleTacticalBar:Object.freeze([Object.freeze({key:"KeyT",modifiers:Object.freeze(["Alt"])})]),
  toggleParticipantDrawer:Object.freeze([Object.freeze({key:"KeyO",modifiers:Object.freeze(["Alt"])})]),
  focusNextMover:Object.freeze([Object.freeze({key:"KeyN",modifiers:Object.freeze(["Alt"])})]),
  focusTacticalBar:Object.freeze([Object.freeze({key:"KeyB",modifiers:Object.freeze(["Alt"])})])
});

const FORBIDDEN_KEY_SET=new Set(["space","tab","escape"," ","\t","\u001b"]);
const REGISTERED_KEYBINDINGS=new WeakMap();

class HeadlessTacticalBarMenuBase {
  constructor(options={}) {
    this.options=options;
    this.rendered=false;
  }
  async render() {
    this.rendered=true;
    return this;
  }
  async close() {
    this.rendered=false;
    return this;
  }
}

function isGmUser(user) {
  if(!user||typeof user!=="object")return false;
  if(user.isGM===true)return true;
  const gmRole=globalThis.CONST?.USER_ROLES?.GAMEMASTER??4;
  return Number.isFinite(user.role)&&user.role>=gmRole;
}

function resolveDefaultUser(userId) {
  if(userId&&typeof userId==="string") {
    const found=globalThis.game?.users?.get?.(userId);
    if(found)return found;
  }
  return globalThis.game?.user??null;
}

function defaultNotify(message) {
  globalThis.ui?.notifications?.warn?.(message);
}

/**
 * Creates a canvas-independent Settings-menu shim ApplicationV2 subclass whose
 * render() delegates directly to the singleton openBar Promise BEFORE super.render().
 * Never mounts a throwaway frame or registers an extra foundry.applications.instances entry.
 */
export function createTacticalBarMenuClass({openBar,Base}={}) {
  const SuperClass=Base??globalThis.foundry?.applications?.api?.ApplicationV2??HeadlessTacticalBarMenuBase;
  return class TacticalBarSettingsMenu extends SuperClass {
    static DEFAULT_OPTIONS={
      id:"ballistic-asphalt-tactical-bar-menu",
      window:{frame:false,positioned:false}
    };

    render(options={},_options={}) {
      const normalized=typeof options==="boolean"
        ?{...(_options&&typeof _options==="object"?_options:{}),force:options}
        :(options&&typeof options==="object"?options:{});
      if(typeof openBar!=="function")return Promise.resolve(null);
      try {
        const result=openBar({force:true,source:"settings-menu",...normalized});
        return result&&typeof result.then==="function"?result:Promise.resolve(result);
      } catch(error) {
        return Promise.reject(error);
      }
    }
  };
}

function findTokenControlGroup(controls) {
  if(!controls||typeof controls!=="object")return null;
  if(Array.isArray(controls)) {
    return controls.find(group=>group&&(group.name==="tokens"||group.name==="token"))??null;
  }
  const direct=controls.tokens??controls.token??null;
  return direct&&typeof direct==="object"?direct:null;
}

function nextSceneControlToolOrder(tools,toolName) {
  const entries=Array.isArray(tools)
    ?tools.filter(item=>item&&item.name!==toolName)
    :Object.entries(tools).filter(([key,item])=>key!==toolName&&item?.name!==toolName).map(([,item])=>item);
  let maxOrder=-1;
  for(const item of entries) {
    if(Number.isFinite(item?.order)&&item.order>maxOrder)maxOrder=item.order;
  }
  return maxOrder>=0?maxOrder+1:entries.length;
}

/**
 * Registers or updates the persistent Tactical Bar toggle tool inside Foundry v14
 * getSceneControlButtons (supporting both v14 object-map controls.tokens.tools and
 * legacy array forms without duplicating an existing tool).
 *
 * Note: Foundry v14 SceneControls warns and clears `button` if both `toggle: true`
 * and `button: true` are set simultaneously; default mode uses `toggle: true, button: false`,
 * while `{ button: true }` sets `button: true, toggle: false` for button-mode compatibility.
 */
export function registerTacticalBarSceneControl(controls,{
  toggleBar,
  isOpen,
  toolName=TACTICAL_BAR_TOOL_NAME,
  title=TACTICAL_BAR_TOOL_TITLE,
  icon=TACTICAL_BAR_TOOL_ICON,
  visible=true,
  button=false,
  order
}={}) {
  const tokenControl=findTokenControlGroup(controls);
  if(!tokenControl)return null;
  if(tokenControl.tools===undefined)tokenControl.tools={};
  if(!tokenControl.tools||typeof tokenControl.tools!=="object")return null;

  const isButton=Boolean(button);
  const existing=Array.isArray(tokenControl.tools)
    ?tokenControl.tools.find(item=>item?.name===toolName)??null
    :tokenControl.tools[toolName]??null;
  const resolvedOrder=Number.isFinite(order)
    ?order
    :(Number.isFinite(existing?.order)?existing.order:nextSceneControlToolOrder(tokenControl.tools,toolName));

  const tool=existing??{};
  tool.name=toolName;
  tool.order=resolvedOrder;
  tool.title=title;
  tool.icon=icon;
  tool.visible=Boolean(visible);
  tool.toggle=!isButton;
  tool.button=isButton;
  tool.active=Boolean(isOpen?.());
  tool.onChange=(eventOrActive,maybeActive)=>{
    const event=typeof eventOrActive==="boolean"?null:(eventOrActive??null);
    let nextActive;
    if(typeof isOpen==="function") {
      // Derive desired state from authoritative live isOpen() so external opens/closes
      // (Settings menu, keybinding, auto-open) cannot leave Foundry's cached tool.active inverted.
      nextActive=!Boolean(isOpen());
    } else if(isButton) {
      nextActive=!tool.active;
    } else if(typeof maybeActive==="boolean") {
      nextActive=maybeActive;
    } else if(typeof eventOrActive==="boolean") {
      nextActive=eventOrActive;
    } else {
      nextActive=!tool.active;
    }
    const result=toggleBar?.(nextActive,{active:nextActive,event,source:"scene-controls",tool});
    if(result&&typeof result.then==="function") {
      tool.active=nextActive;
      if(typeof isOpen==="function") {
        Promise.resolve(result).then(()=>{tool.active=Boolean(isOpen());},()=>{tool.active=Boolean(isOpen());});
      }
    } else {
      tool.active=typeof isOpen==="function"?Boolean(isOpen()):nextActive;
    }
    return result;
  };

  if(Array.isArray(tokenControl.tools)) {
    if(!existing)tokenControl.tools.push(tool);
  } else {
    tokenControl.tools[toolName]=tool;
  }
  return tool;
}

/**
 * Synchronizes the registered Tactical Bar Scene Control tool's `active` state and
 * rendered `aria-pressed` attribute when the bar opens or closes externally.
 */
export function syncTacticalBarSceneControl({
  controls=null,
  uiRef=globalThis.ui,
  toolName=TACTICAL_BAR_TOOL_NAME,
  active,
  isOpen
}={}) {
  const nextActive=typeof active==="boolean"?active:Boolean(isOpen?.());
  const sourceControls=controls??uiRef?.controls?.controls??null;
  const tokenControl=findTokenControlGroup(sourceControls);
  let tool=null;
  if(tokenControl?.tools&&typeof tokenControl.tools==="object") {
    tool=Array.isArray(tokenControl.tools)
      ?tokenControl.tools.find(item=>item?.name===toolName)??null
      :tokenControl.tools[toolName]??null;
    if(tool)tool.active=nextActive;
  }
  const escapedToolName=String(toolName??"").replace(/\\/g,"\\\\").replace(/"/g,'\\"');
  const button=uiRef?.controls?.element?.querySelector?.(`button.tool[data-tool="${escapedToolName}"]`)??null;
  button?.setAttribute?.("aria-pressed",nextActive?"true":"false");
  return {tool,active:nextActive,updated:Boolean(tool||button)};
}

function tokenMatchesParticipant(token,participants) {
  if(!token||!Array.isArray(participants)||participants.length===0)return false;
  const actorUuid=token.actor?.uuid??token.actorUuid??"";
  if(actorUuid&&participants.includes(actorUuid))return true;
  const tokenUuid=token.uuid??"";
  if(tokenUuid&&participants.includes(tokenUuid))return true;
  if(!actorUuid) {
    const actorId=token.actorId??token.actor?.id??"";
    if(actorId&&participants.includes(`Actor.${actorId}`))return true;
  }
  return false;
}

function hasSpatialTokenChange(token,changes) {
  if(!changes||typeof changes!=="object")return false;
  for(const field of TACTICAL_BAR_SPATIAL_TOKEN_FIELDS) {
    if(!Object.hasOwn(changes,field)||changes[field]===undefined)continue;
    const current=token?.[field],next=changes[field];
    if(typeof current==="number"&&typeof next==="number"&&Number.isFinite(current)&&Number.isFinite(next)&&current===next) {
      continue;
    }
    return true;
  }
  return false;
}

/**
 * Client-side accident guard ONLY (Spec v10.1 §3.5): blocks accidental non-GM
 * manual token drags (preMoveToken -> false) and manual position/rotation updates
 * (preUpdateToken -> false) on active encounter participants.
 *
 * This guard is bypassed by `options.noHook === true` and is NOT a security boundary;
 * authoritative movement and rule validation execute inside GM-serialized services.
 * `isAllowedMove`, when provided, must be a synchronous predicate returning strict `true`
 * to allow movement (unresolved Promises are treated as not allowed).
 */
export function createPreMoveTokenGuard({
  getEncounter=()=>null,
  getUser=resolveDefaultUser,
  isAllowedMove=null,
  notify=defaultNotify,
  notifyCooldownMs=TACTICAL_BAR_DEFAULT_NOTIFY_COOLDOWN_MS,
  now=()=>Date.now()
}={}) {
  const cooldown=Math.max(0,Number.isFinite(Number(notifyCooldownMs))?Number(notifyCooldownMs):TACTICAL_BAR_DEFAULT_NOTIFY_COOLDOWN_MS);
  const lastNotifiedByHook=new Map();

  function resolveUser(userOrId) {
    if(userOrId&&typeof userOrId==="object")return userOrId;
    if(typeof userOrId==="string")return getUser?.(userOrId)??null;
    return getUser?.()??null;
  }

  function emitThrottledNotice(hook,context) {
    if(typeof notify!=="function")return;
    const timestamp=Number(now?.());
    const currentTime=Number.isFinite(timestamp)?timestamp:Date.now();
    const last=lastNotifiedByHook.get(hook);
    if(cooldown>0&&last!==undefined&&(currentTime-last)<cooldown)return;
    lastNotifiedByHook.set(hook,currentTime);
    notify(TACTICAL_BAR_DRAG_GUARD_MESSAGE,{hook,...context});
  }

  function evaluateGuard({hook,token,movement=null,changes=null,options=null,userOrId=null}) {
    if(options?.noHook===true)return true;
    const user=resolveUser(userOrId);
    if(isGmUser(user))return true;
    const state=typeof getEncounter==="function"?getEncounter():null;
    if(state?.active!==true)return true;
    const tokenSceneId=token?.parent?.id??token?.scene?.id??token?.sceneId??"";
    if(state.scene&&tokenSceneId&&tokenSceneId!==state.scene)return true;
    if(!tokenMatchesParticipant(token,state.participants))return true;
    if(typeof isAllowedMove==="function"&&isAllowedMove({hook,token,movement,changes,options,user,state})===true) {
      return true;
    }
    emitThrottledNotice(hook,{token,movement,changes,options,user,state});
    return false;
  }

  function preMoveToken(token,movement,options,userOrId) {
    return evaluateGuard({hook:"preMoveToken",token,movement,options,userOrId});
  }

  function preUpdateToken(token,changes,options,userIdOrUser) {
    if(!hasSpatialTokenChange(token,changes))return true;
    return evaluateGuard({hook:"preUpdateToken",token,changes,options,userOrId:userIdOrUser});
  }

  return {preMoveToken,preUpdateToken};
}

export function isForbiddenKeybindingKey(key) {
  if(typeof key!=="string")return false;
  return FORBIDDEN_KEY_SET.has(key.toLowerCase());
}

export function assertSafeKeybindings(entries,actionName="keybinding") {
  if(!Array.isArray(entries))return [];
  const normalized=[];
  for(const entry of entries) {
    if(!entry||typeof entry!=="object"||typeof entry.key!=="string"||!entry.key) {
      throw new Error(`Invalid keybinding entry for ${actionName}.`);
    }
    if(isForbiddenKeybindingKey(entry.key)) {
      throw new Error(`Keybinding "${actionName}" must not bind forbidden key "${entry.key}".`);
    }
    const modifiers=Array.isArray(entry.modifiers)?entry.modifiers.map(mod=>String(mod)):[];
    normalized.push({key:entry.key,modifiers});
  }
  return normalized;
}

/**
 * Registers Tactical Bar Foundry v14 keybindings cleanly without hijacking
 * Space, Tab, or Escape. Safe and idempotent when keybindings are unavailable
 * or already registered.
 */
export function registerTacticalBarKeybindings({
  gameRef=globalThis.game,
  systemId=TACTICAL_BAR_SYSTEM_ID,
  toggleBar,
  toggleDrawer,
  focusNextMover,
  focusBar,
  bindings={}
}={}) {
  const keybindings=gameRef?.keybindings;
  if(!keybindings||typeof keybindings.register!=="function"||keybindings.bindings) {
    return {registered:[],skipped:true};
  }
  const precedence=globalThis.CONST?.KEYBINDING_PRECEDENCE?.NORMAL??1;
  const specs=[
    {
      action:"toggleTacticalBar",
      name:"Toggle Tactical Bar",
      hint:"Open or close the Ballistic Asphalt Tactical Bar.",
      editable:bindings.toggleTacticalBar??DEFAULT_TACTICAL_BAR_KEYBINDINGS.toggleTacticalBar,
      handler:toggleBar
    },
    {
      action:"toggleParticipantDrawer",
      name:"Toggle Turn Order Drawer",
      hint:"Open or close the encounter turn order drawer.",
      editable:bindings.toggleParticipantDrawer??DEFAULT_TACTICAL_BAR_KEYBINDINGS.toggleParticipantDrawer,
      handler:toggleDrawer
    },
    {
      action:"focusNextMover",
      name:"Focus Next Owed Mover",
      hint:"Focus the next counter that owes movement this phase.",
      editable:bindings.focusNextMover??DEFAULT_TACTICAL_BAR_KEYBINDINGS.focusNextMover,
      handler:focusNextMover
    },
    {
      action:"focusTacticalBar",
      name:"Focus Tactical Bar",
      hint:"Move keyboard focus into the Tactical Bar.",
      editable:bindings.focusTacticalBar??DEFAULT_TACTICAL_BAR_KEYBINDINGS.focusTacticalBar,
      handler:focusBar
    }
  ];

  // Validate every binding before registering any so partial registration never occurs on bad input.
  const validated=specs.map(spec=>({...spec,editable:assertSafeKeybindings(spec.editable,spec.action)}));
  let tracked=REGISTERED_KEYBINDINGS.get(keybindings);
  if(!tracked){tracked=new Set();REGISTERED_KEYBINDINGS.set(keybindings,tracked);}
  const registered=[];
  for(const spec of validated) {
    const fullId=`${systemId}.${spec.action}`;
    if(tracked.has(fullId)||keybindings.actions?.has?.(fullId))continue;
    keybindings.register(systemId,spec.action,{
      name:spec.name,
      hint:spec.hint,
      editable:spec.editable,
      restricted:false,
      repeat:false,
      precedence,
      onDown:context=>{
        if(typeof spec.handler!=="function")return false;
        return spec.handler(context)!==false;
      }
    });
    tracked.add(fullId);
    registered.push(fullId);
  }
  return {registered,skipped:false};
}

function defaultAutoOpenError(error,{source}={}) {
  console.error(`ballistic-asphalt | Tactical Bar auto-open failed (${source||"unknown"})`,error);
}

/**
 * Manages Tactical Bar auto-open lifecycle across `ready`, `canvasReady`, and
 * `ballisticAsphaltEncounterChanged` hooks, including canvas-less active encounters
 * and the GM inactive scene Launcher, with clean idempotent disposal.
 */
export function createTacticalBarAutoOpen({
  hooksRef=globalThis.Hooks,
  getEncounter=()=>null,
  getUser=()=>globalThis.game?.user??null,
  openBar=null,
  getBar=()=>null,
  hasBuiltSceneTokens=null,
  isLauncherDismissed=null,
  onError=defaultAutoOpenError
}={}) {
  let disposed=false;
  let wasEncounterActive=false;
  const registrations=[];

  function isAlreadyRendered() {
    return Boolean(typeof getBar==="function"&&getBar()?.rendered);
  }

  function openIfNeeded(source,reason) {
    if(disposed||isAlreadyRendered()||typeof openBar!=="function")return false;
    try {
      const result=openBar({force:true,source,reason});
      if(result&&typeof result.then==="function") {
        Promise.resolve(result).catch(error=>{
          onError?.(error,{source,reason});
        });
      }
      return true;
    } catch(error) {
      onError?.(error,{source,reason});
      return false;
    }
  }

  function handleReady() {
    if(disposed)return false;
    const state=typeof getEncounter==="function"?getEncounter():null;
    const active=Boolean(state?.active);
    wasEncounterActive=active;
    if(!active)return false;
    return openIfNeeded("ready","encounter-active");
  }

  function handleCanvasReady(canvasArg) {
    if(disposed)return false;
    const state=typeof getEncounter==="function"?getEncounter():null;
    const active=Boolean(state?.active);
    wasEncounterActive=active;
    if(active)return openIfNeeded("canvasReady","encounter-active");
    const user=typeof getUser==="function"?getUser():null;
    if(!isGmUser(user))return false;
    if(typeof isLauncherDismissed==="function"&&isLauncherDismissed())return false;
    if(typeof hasBuiltSceneTokens!=="function"||!hasBuiltSceneTokens(canvasArg))return false;
    return openIfNeeded("canvasReady","gm-launcher");
  }

  function handleEncounterChanged(nextState) {
    if(disposed)return false;
    const state=nextState??(typeof getEncounter==="function"?getEncounter():null);
    const active=Boolean(state?.active);
    const started=!wasEncounterActive&&active;
    wasEncounterActive=active;
    if(!started)return false;
    return openIfNeeded("encounter-start","encounter-started");
  }

  if(hooksRef&&typeof hooksRef.on==="function") {
    const entries=[
      ["ready",handleReady],
      ["canvasReady",handleCanvasReady],
      ["ballisticAsphaltEncounterChanged",handleEncounterChanged]
    ];
    for(const [event,handler] of entries) {
      // Foundry asks canvasReady's listeners in turn and stops at a false answer, so none is given.
      const listener=(...args)=>{handler(...args);},id=hooksRef.on(event,listener);
      registrations.push({event,token:id!==undefined?id:listener});
    }
  }

  function dispose() {
    if(disposed)return;
    disposed=true;
    for(const {event,token} of registrations.splice(0)) {
      hooksRef?.off?.(event,token);
    }
  }

  return {handleReady,handleCanvasReady,handleEncounterChanged,dispose};
}
