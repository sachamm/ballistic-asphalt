// SPDX-License-Identifier: GPL-3.0-only
// Shared application lifecycle primitives (UI/UX Workbench Spec v10.1 §7.4–§7.5, #842).

export const HOOK_REGISTRY_EVENTS=Object.freeze([
  "ballisticAsphaltEncounterChanged","ballisticAsphaltObstaclesChanged","ballisticAsphaltSettingsChanged",
  "clientSettingChanged","renderChatInput","collapseSidebar","collapseSceneNavigation","renderSceneNavigation",
  "renderCameraViews","closeCameraViews","controlToken","targetToken",
  "createToken","updateToken","deleteToken","createRegion","updateRegion","deleteRegion",
  "createRegionBehavior","updateRegionBehavior","deleteRegionBehavior",
  "createWall","updateWall","deleteWall","createDrawing","updateDrawing","deleteDrawing",
  "updateScene","createActor","updateActor","deleteActor","createItem","updateItem","deleteItem",
  "updateUser","userConnected","sightRefresh","visibilityRefresh",
  "canvasReady","canvasTearDown","updateChatMessage","deleteChatMessage"
]);
export const HOOK_REGISTRY_DOM_CHANNELS=Object.freeze(["window.resize","matchMedia","#sidebar:transitionend","MutationObserver","ResizeObserver"]);
export const BODY_DOCK_CLASS="ba-bar-docked";
export const BODY_DOCK_CSS_VARS=Object.freeze([
  "--ba-dock-height","--ba-resting-bar-height","--ba-tray-max-height",
  "--ba-expanded-bottom-offset","--ba-expanded-left-inset","--ba-expanded-right-inset","--ba-expanded-max-height"
]);

/** Marks a window that shows refit controls: it is redrawn when a GM connects or leaves (refreshRefitNotice). */
export const VEHICLE_REFIT_SHEET=Symbol("ballistic-asphalt.vehicleRefitSheet");

export function announceLiveText(root,text,{selector="[data-sheet-announcer]"}={}) {
  const region=root?.querySelector?.(selector),next=String(text??"").trim();
  if(!region||!next||region.textContent===next)return false;
  region.textContent=next;
  return true;
}

export class DomBindingScope {
  constructor(){this._controller=new AbortController();this._cleanups=[];this._disposed=false;}
  get signal(){return this._controller.signal;}
  get disposed(){return this._disposed;}
  get active(){return !this._disposed&&!this._controller.signal.aborted;}
  on(target,type,listener,options) {
    if(!this.active||!target?.addEventListener||typeof listener!=="function")return false;
    const resolved=typeof options==="boolean"?{capture:options,signal:this.signal}:{...(options??{}),signal:this.signal};
    target.addEventListener(type,listener,resolved);
    return true;
  }
  add(cleanup) {
    if(typeof cleanup!=="function")return false;
    if(!this.active){try{cleanup();}catch{}return false;}
    this._cleanups.push(cleanup);
    return true;
  }
  _runCleanups(){for(const cleanup of this._cleanups.splice(0))try{cleanup();}catch{}}
  abort(){if(!this._controller.signal.aborted)this._controller.abort();this._runCleanups();}
  reset(){this.abort();this._disposed=false;this._controller=new AbortController();return this.signal;}
  dispose(){if(this._disposed)return;this._disposed=true;this.abort();}
}

export class HookRegistry {
  constructor({hooks,raf,cancelRaf,doc,win}={}) {
    this._hooksApi=hooks??null;this._rafApi=raf;this._cancelRafApi=cancelRaf;this._doc=doc??null;this._win=win??null;
    this._suspended=false;this._disposed=false;this._hooks=[];this._cleanups=[];this._onCancel=[];this._rafId=null;this._microtaskQueued=false;this._pendingCallbacks=new Set();
  }
  get suspended(){return this._suspended;}
  get disposed(){return this._disposed;}
  get hookCount(){return this._hooks.length;}
  get size(){return this._hooks.length+this._cleanups.length;}
  _resolveHooks(){return this._hooksApi??globalThis.Hooks??null;}
  _resolveDoc(){return this._doc??globalThis.document??null;}
  _resolveWin(){return this._win??globalThis.window??null;}
  _resolveRaf(){return this._rafApi!==undefined?this._rafApi:globalThis.requestAnimationFrame;}
  _resolveCancelRaf(){return this._cancelRafApi!==undefined?this._cancelRafApi:globalThis.cancelAnimationFrame;}

  on(event,callback,{filter,coalesce=false}={}) {
    const hooks=this._resolveHooks();
    if(this._disposed||typeof callback!=="function"||!hooks?.on)return null;
    const id=hooks.on(event,(...args)=>{
      if(this._suspended||this._disposed||(filter&&!filter(...args)))return;
      if(coalesce)this.schedule(callback);else callback(...args);
    });
    this._hooks.push({event,id,hooks});
    return id;
  }
  onMany(events,callback,options){const ids=[];for(const event of events??[]){const id=this.on(event,callback,options);if(id!==null)ids.push(id);}return ids;}
  onDom(target,type,callback,{options,filter,coalesce=false}={}) {
    if(this._disposed||!target?.addEventListener||typeof callback!=="function")return false;
    let latest=null;
    const flush=()=>{const event=latest;latest=null;callback(event);};
    const handler=event=>{
      if(this._suspended||this._disposed||(filter&&!filter(event)))return;
      if(coalesce){latest=event;this.schedule(flush);}else callback(event);
    };
    target.addEventListener(type,handler,options);
    this._onCancel.push(()=>{latest=null;});
    this._cleanups.push(()=>{latest=null;target.removeEventListener(type,handler,options);});
    return true;
  }
  onWindowResize(callback,{win,coalesce=true,...rest}={}){return this.onDom(win??this._resolveWin(),"resize",callback,{coalesce,...rest});}
  onMediaQuery(queryOrList,callback,{win,coalesce=false}={}) {
    if(this._disposed||typeof callback!=="function")return null;
    const list=typeof queryOrList==="string"?(win??this._resolveWin())?.matchMedia?.(queryOrList):queryOrList;
    if(!list)return null;
    let latest=null;
    const flush=()=>{const event=latest;latest=null;callback(event,list);};
    const handler=event=>{if(this._suspended||this._disposed)return;if(coalesce){latest=event;this.schedule(flush);}else callback(event,list);};
    if(typeof list.addEventListener==="function"){list.addEventListener("change",handler);this._cleanups.push(()=>{latest=null;list.removeEventListener("change",handler);});}
    else if(typeof list.addListener==="function"){list.addListener(handler);this._cleanups.push(()=>{latest=null;list.removeListener?.(handler);});}
    this._onCancel.push(()=>{latest=null;});
    return list;
  }
  observeMutations(target,init,callback,{MutationObserver:Ctor,filter,coalesce=true}={}) {
    const Observer=Ctor??globalThis.MutationObserver;
    if(this._disposed||!target||typeof callback!=="function"||typeof Observer!=="function")return null;
    let queued=[],ref=null;
    const flush=()=>{callback(queued.splice(0),ref);};
    const observer=new Observer((records,obs)=>{
      if(this._suspended||this._disposed||(filter&&!filter(records,obs)))return;
      if(coalesce){if(Array.isArray(records))queued.push(...records);ref=obs;this.schedule(flush);}else callback(records,obs);
    });
    ref=observer;observer.observe(target,init);
    this._onCancel.push(()=>{queued.length=0;observer.takeRecords?.();});
    this._cleanups.push(()=>{queued.length=0;observer.takeRecords?.();observer.disconnect();});
    return observer;
  }
  observeStyleProperty(target,propertyName,callback,{MutationObserver:Ctor,coalesce=true}={}) {
    if(this._disposed||!target||typeof callback!=="function")return null;
    const read=()=>target.style?.getPropertyValue?.(propertyName)??target.style?.[propertyName]??"";
    let last=read();
    return this.observeMutations(target,{attributes:true,attributeFilter:["style"]},()=>{
      const next=read();if(next===last)return;const prev=last;last=next;callback(next,prev);
    },{MutationObserver:Ctor,coalesce});
  }
  observeResize(target,callback,{ResizeObserver:Ctor,filter,coalesce=true}={}) {
    const Observer=Ctor??globalThis.ResizeObserver;
    if(this._disposed||!target||typeof callback!=="function"||typeof Observer!=="function")return null;
    let latest=[],ref=null;
    const flush=()=>{const batch=latest;latest=[];callback(batch,ref);};
    const observer=new Observer((entries,obs)=>{
      if(this._suspended||this._disposed||(filter&&!filter(entries,obs)))return;
      if(coalesce){latest=entries;ref=obs;this.schedule(flush);}else callback(entries,obs);
    });
    ref=observer;observer.observe(target);
    this._onCancel.push(()=>{latest=[];});
    this._cleanups.push(()=>{latest=[];observer.disconnect();});
    return observer;
  }
  track(cleanup){if(typeof cleanup!=="function")return false;if(this._disposed){try{cleanup();}catch{}return false;}this._cleanups.push(cleanup);return true;}
  schedule(callback) {
    if(this._suspended||this._disposed||typeof callback!=="function")return false;
    this._pendingCallbacks.add(callback);
    const raf=this._resolveRaf(),useRaf=typeof raf==="function"&&this._resolveDoc()?.hidden!==true;
    if(!useRaf&&this._rafId!==null){const cancel=this._resolveCancelRaf();if(typeof cancel==="function")cancel(this._rafId);this._rafId=null;}
    if(this._rafId!==null||this._microtaskQueued)return true;
    if(useRaf)this._rafId=raf(()=>{this._rafId=null;this._flushScheduled();});
    else {this._microtaskQueued=true;queueMicrotask(()=>{this._microtaskQueued=false;this._flushScheduled();});}
    return true;
  }
  _flushScheduled() {
    if(this._suspended||this._disposed){this._pendingCallbacks.clear();return;}
    const list=[...this._pendingCallbacks];this._pendingCallbacks.clear();
    for(const cb of list){if(this._suspended||this._disposed)break;cb();}
  }
  _cancelScheduled() {
    if(this._rafId!==null){const cancel=this._resolveCancelRaf();if(typeof cancel==="function")cancel(this._rafId);this._rafId=null;}
    this._pendingCallbacks.clear();
    for(const clear of this._onCancel)clear();
  }
  suspend(){this._suspended=true;this._cancelScheduled();}
  resume(){if(this._disposed||!this._suspended)return;this._cancelScheduled();this._suspended=false;}
  dispose() {
    if(this._disposed)return;
    this._disposed=true;this._suspended=true;this._cancelScheduled();
    this._onCancel.length=0;
    for(const {event,id,hooks} of this._hooks.splice(0))hooks?.off?.(event,id);
    for(const cleanup of this._cleanups.splice(0))try{cleanup();}catch{}
  }
}

export function SheetLifecycleMixin(Base) {
  return class BallisticSheetLifecycle extends Base {
    _disposed=false;_closing=false;_lifecycleRenderGeneration=0;_lifecycleHooks=null;_domScope=null;_bodyDockDocument=null;_copiedThemeClasses=null;
    get hookRegistry() {
      if(!this._lifecycleHooks){this._lifecycleHooks=new HookRegistry({doc:this.element?.ownerDocument});if(this._disposed)this._lifecycleHooks.dispose();}
      else if(!this._disposed&&this._lifecycleHooks.disposed)this._lifecycleHooks=new HookRegistry({doc:this.element?.ownerDocument});
      return this._lifecycleHooks;
    }
    get domScope() {
      if(!this._domScope){this._domScope=new DomBindingScope();if(this._disposed)this._domScope.dispose();}
      else if(!this._disposed&&this._domScope.disposed)this._domScope=new DomBindingScope();
      return this._domScope;
    }
    _activeParts() {
      if(this.parts&&typeof this.parts==="object"){const mounted=Object.keys(this.parts);if(mounted.length)return mounted;}
      return this.constructor?.PARTS&&typeof this.constructor.PARTS==="object"?Object.keys(this.constructor.PARTS):undefined;
    }
    _isDocumentDeleted() {
      for(let r=this.document;r;r=r.parent)if(r.id&&r.collection?.has&&!r.collection.has(r.id))return true;
      return false;
    }
    _claimBodyDock(doc=this.element?.ownerDocument??globalThis.document){if(doc?.body)this._bodyDockDocument=doc;}
    _clearBodyDock(doc=this._bodyDockDocument??this.element?.ownerDocument??globalThis.document) {
      const body=doc?.body;if(!body)return;
      body.classList?.remove?.(BODY_DOCK_CLASS);
      for(const v of BODY_DOCK_CSS_VARS)body.style?.removeProperty?.(v);
      if(doc===this._bodyDockDocument)this._bodyDockDocument=null;
    }
    _syncCopiedThemeClasses(source,target=this.element) {
      if(!target?.classList)return;
      this._stripCopiedThemeClasses(target);
      const has=n=>typeof target.classList.contains==="function"?target.classList.contains(n):Boolean(target.classList.has?.(n));
      const added=[...(source?.classList??[])].filter(n=>(n==="themed"||n.startsWith("theme-"))&&!has(n));
      if(!added.length)return;
      this._copiedThemeClasses=new Set(added);
      for(const n of added)target.classList.add(n);
    }
    _stripCopiedThemeClasses(target=this.element) {
      if(!this._copiedThemeClasses?.size)return;
      for(const n of this._copiedThemeClasses)target?.classList?.remove?.(n);
      this._copiedThemeClasses.clear();
    }
    async _onRender(context,options) {
      const generation=++this._lifecycleRenderGeneration;
      this._disposed=false;
      this._domScope?.abort();
      const scope=new DomBindingScope();
      this._domScope=scope;
      if(this._lifecycleHooks?.disposed)this._lifecycleHooks=new HookRegistry({doc:this.element?.ownerDocument});
      else this._lifecycleHooks?.resume();
      await super._onRender?.(context,options);
      if(generation!==this._lifecycleRenderGeneration||this._closing||this._disposed)scope.abort();
    }
    async close(options={}) {
      const shouldSubmit=!this._isDocumentDeleted()&&Boolean(this.rendered)&&this.isEditable===true&&this._rulesSupported!==false&&Boolean(this.form)&&typeof this.submit==="function";
      this._closing=true;this._lifecycleRenderGeneration++;this._lifecycleHooks?.suspend();this._domScope?.abort();
      try {
        if(shouldSubmit)await this.submit();
        const result=await super.close(options);
        this._disposeLifecycle();
        return result;
      } catch(error) {
        this._closing=false;
        if(this.rendered){
          const parts=this._activeParts();
          await this.render({force:true,rebindAfterFailedClose:true,...(Array.isArray(parts)&&parts.length?{parts}:{})});
        }
        throw error;
      } finally {this._closing=false;}
    }
    _onClose(options){this._disposeLifecycle();return super._onClose?.(options);}
    _disposeLifecycle() {
      if(this._disposed)return;
      this._disposed=true;
      this._lifecycleHooks?.dispose();this._domScope?.dispose();
      if(this._bodyDockDocument||this.constructor?.MANAGES_BODY_DOCK)this._clearBodyDock();
      this._stripCopiedThemeClasses();
      this._onDisposeLifecycle?.();
    }
  };
}
