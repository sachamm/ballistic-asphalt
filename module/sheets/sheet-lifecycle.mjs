// SPDX-License-Identifier: GPL-3.0-only
// Shared application lifecycle primitives for Ballistic Asphalt sheets and
// workbench surfaces (UI/UX Workbench Spec v10.1 §7.4–§7.5, issue #842).
// Provides leak-free DOM listener scoping, coalesced Hook/DOM/observer
// registration with rAF cancellation and hidden-tab microtask fallback,
// single live-region announcement helpers, and ApplicationV2 close/teardown
// lifecycle coordination.

export const HOOK_REGISTRY_EVENTS=Object.freeze([
  "ballisticAsphaltEncounterChanged",
  "ballisticAsphaltObstaclesChanged",
  "ballisticAsphaltSettingsChanged",
  "clientSettingChanged",
  "renderChatInput",
  "collapseSidebar",
  "collapseSceneNavigation",
  "renderSceneNavigation",
  "renderCameraViews",
  "closeCameraViews",
  "controlToken",
  "targetToken",
  "createToken",
  "updateToken",
  "deleteToken",
  "createRegion",
  "updateRegion",
  "deleteRegion",
  "createRegionBehavior",
  "updateRegionBehavior",
  "deleteRegionBehavior",
  "createWall",
  "updateWall",
  "deleteWall",
  "createDrawing",
  "updateDrawing",
  "deleteDrawing",
  "updateScene",
  "createActor",
  "updateActor",
  "deleteActor",
  "createItem",
  "updateItem",
  "deleteItem",
  "updateUser",
  "userConnected",
  "sightRefresh",
  "visibilityRefresh",
  "canvasReady",
  "canvasTearDown",
  "updateChatMessage",
  "deleteChatMessage"
]);

export const HOOK_REGISTRY_DOM_CHANNELS=Object.freeze([
  "window.resize",
  "matchMedia",
  "#sidebar:transitionend",
  "MutationObserver",
  "ResizeObserver"
]);

export const BODY_DOCK_CLASS="ba-bar-docked";
export const BODY_DOCK_CSS_VARS=Object.freeze([
  "--ba-dock-height",
  "--ba-resting-bar-height",
  "--ba-tray-max-height",
  "--ba-expanded-bottom-offset",
  "--ba-expanded-left-inset",
  "--ba-expanded-right-inset",
  "--ba-expanded-max-height"
]);

/**
 * Per-render DOM binding scope backed by an AbortController plus arbitrary
 * disposer callbacks. Aborting or resetting tears down every bound listener
 * and observer so repeated renders never accumulate duplicate handlers.
 */
export class DomBindingScope {
  constructor() {
    this._controller=new AbortController();
    this._cleanups=[];
    this._disposed=false;
  }

  get signal() {
    return this._controller.signal;
  }

  get disposed() {
    return this._disposed;
  }

  get active() {
    return !this._disposed&&!this._controller.signal.aborted;
  }

  /**
   * Registers an event listener bound to this scope's AbortSignal.
   */
  on(target,type,listener,options) {
    if(this._disposed||!target?.addEventListener||typeof listener!=="function")return false;
    const resolved=typeof options==="boolean"
      ?{capture:options,signal:this.signal}
      :{...(options??{}),signal:this.signal};
    target.addEventListener(type,listener,resolved);
    return true;
  }

  /**
   * Tracks a custom cleanup callback (for example, disconnecting an observer
   * or cancelling a timer) that runs on abort(), reset(), or dispose().
   */
  add(cleanup) {
    if(typeof cleanup!=="function")return false;
    if(this._disposed||this._controller.signal.aborted){
      try{cleanup();}catch{/* Teardown cleanup must stay best-effort. */}
      return false;
    }
    this._cleanups.push(cleanup);
    return true;
  }

  _runCleanups() {
    if(!this._cleanups.length)return;
    const list=this._cleanups.splice(0);
    for(const cleanup of list)try{cleanup();}catch{/* Ignore teardown errors. */}
  }

  /**
   * Aborts active listeners and runs tracked cleanups without permanently
   * marking the scope disposed (reusable via reset()).
   */
  abort() {
    if(!this._controller.signal.aborted)this._controller.abort();
    this._runCleanups();
  }

  /**
   * Tears down existing listeners and creates a fresh AbortController so the
   * next render starts with a clean binding scope.
   */
  reset() {
    this.abort();
    this._disposed=false;
    this._controller=new AbortController();
    return this.signal;
  }

  /**
   * Permanently disposes this scope; subsequent bindings are ignored.
   */
  dispose() {
    if(this._disposed)return;
    this._disposed=true;
    this.abort();
  }
}

/**
 * Manages Foundry Hooks, DOM listeners (window.resize, matchMedia,
 * #sidebar transitionend), MutationObservers, and ResizeObservers for an
 * application instance, with coalesced rAF scheduling, cancelAnimationFrame
 * on suspend()/dispose(), and queueMicrotask fallback when rAF is absent or
 * document.hidden === true.
 */
export class HookRegistry {
  constructor({hooks,raf,cancelRaf,doc,win}={}) {
    this._hooksApi=hooks??null;
    this._rafApi=raf;
    this._cancelRafApi=cancelRaf;
    this._doc=doc??null;
    this._win=win??null;
    this._suspended=false;
    this._disposed=false;
    this._hooks=[];
    this._cleanups=[];
    this._rafId=null;
    this._microtaskQueued=false;
    this._pendingCallbacks=new Set();
  }

  get suspended() {
    return this._suspended;
  }

  get disposed() {
    return this._disposed;
  }

  get hookCount() {
    return this._hooks.length;
  }

  get size() {
    return this._hooks.length+this._cleanups.length;
  }

  _resolveHooks() {
    return this._hooksApi??globalThis.Hooks??null;
  }

  _resolveDoc() {
    return this._doc??globalThis.document??null;
  }

  _resolveWin() {
    return this._win??globalThis.window??null;
  }

  _resolveRaf() {
    return this._rafApi!==undefined?this._rafApi:globalThis.requestAnimationFrame;
  }

  _resolveCancelRaf() {
    return this._cancelRafApi!==undefined?this._cancelRafApi:globalThis.cancelAnimationFrame;
  }

  /**
   * Registers a Foundry Hook listener that automatically skips delivery while
   * suspended or disposed. When `coalesce` is true, bursts collapse into a
   * single rAF (or microtask when hidden/headless) callback.
   */
  on(event,callback,{filter,coalesce=false}={}) {
    if(this._disposed||typeof callback!=="function")return null;
    const hooks=this._resolveHooks();
    if(!hooks?.on)return null;
    const handler=(...args)=>{
      if(this._suspended||this._disposed)return;
      if(filter&&!filter(...args))return;
      if(coalesce)this.schedule(callback);
      else callback(...args);
    };
    const id=hooks.on(event,handler);
    this._hooks.push({event,id,hooks});
    return id;
  }

  /**
   * Registers the same handler across multiple Foundry Hook event names.
   */
  onMany(events,callback,options) {
    const ids=[];
    for(const event of events??[]){
      const id=this.on(event,callback,options);
      if(id!==null)ids.push(id);
    }
    return ids;
  }

  /**
   * Registers a DOM event listener (e.g. window.resize, #sidebar transitionend)
   * cleaned up automatically on dispose().
   */
  onDom(target,type,callback,{options,filter,coalesce=false}={}) {
    if(this._disposed||!target?.addEventListener||typeof callback!=="function")return false;
    const handler=event=>{
      if(this._suspended||this._disposed)return;
      if(filter&&!filter(event))return;
      if(coalesce)this.schedule(callback);
      else callback(event);
    };
    target.addEventListener(type,handler,options);
    this._cleanups.push(()=>target.removeEventListener(type,handler,options));
    return true;
  }

  /**
   * Convenience helper for window.resize with rAF coalescing enabled by default.
   */
  onWindowResize(callback,{win,coalesce=true,...rest}={}) {
    return this.onDom(win??this._resolveWin(),"resize",callback,{coalesce,...rest});
  }

  /**
   * Registers a matchMedia change listener (accepting a media query string or
   * an existing MediaQueryList) and tears it down on dispose().
   */
  onMediaQuery(queryOrList,callback,{win,coalesce=false}={}) {
    if(this._disposed||typeof callback!=="function")return null;
    const list=typeof queryOrList==="string"
      ?(win??this._resolveWin())?.matchMedia?.(queryOrList)
      :queryOrList;
    if(!list)return null;
    const handler=event=>{
      if(this._suspended||this._disposed)return;
      if(coalesce)this.schedule(()=>callback(event,list));
      else callback(event,list);
    };
    if(typeof list.addEventListener==="function"){
      list.addEventListener("change",handler);
      this._cleanups.push(()=>list.removeEventListener("change",handler));
    } else if(typeof list.addListener==="function"){
      list.addListener(handler);
      this._cleanups.push(()=>list.removeListener?.(handler));
    }
    return list;
  }

  /**
   * Attaches a MutationObserver (for #interface class, #players class,
   * body style --ui-scale, document.documentElement style fontSize, etc.)
   * and disconnects it on dispose().
   */
  observeMutations(target,init,callback,{MutationObserver:ObserverCtor,filter,coalesce=true}={}) {
    if(this._disposed||!target||typeof callback!=="function")return null;
    const Ctor=ObserverCtor??globalThis.MutationObserver;
    if(typeof Ctor!=="function")return null;
    const observer=new Ctor((records,obs)=>{
      if(this._suspended||this._disposed)return;
      if(filter&&!filter(records,obs))return;
      if(coalesce)this.schedule(()=>callback(records,obs));
      else callback(records,obs);
    });
    observer.observe(target,init);
    this._cleanups.push(()=>observer.disconnect());
    return observer;
  }

  /**
   * Observes a single inline CSS style property (such as `--ui-scale` on body
   * or `font-size` on document.documentElement), firing only when the observed
   * property's value actually changes so unrelated writes never trigger ticks.
   */
  observeStyleProperty(target,propertyName,callback,{MutationObserver:ObserverCtor,coalesce=true}={}) {
    if(this._disposed||!target||typeof callback!=="function")return null;
    const read=()=>target.style?.getPropertyValue?.(propertyName)??target.style?.[propertyName]??"";
    let lastValue=read();
    return this.observeMutations(
      target,
      {attributes:true,attributeFilter:["style"]},
      ()=>{
        const next=read();
        if(next===lastValue)return;
        const previous=lastValue;
        lastValue=next;
        callback(next,previous);
      },
      {MutationObserver:ObserverCtor,coalesce}
    );
  }

  /**
   * Attaches a ResizeObserver (coalesced via rAF by default) and disconnects
   * it automatically on dispose().
   */
  observeResize(target,callback,{ResizeObserver:ObserverCtor,filter,coalesce=true}={}) {
    if(this._disposed||!target||typeof callback!=="function")return null;
    const Ctor=ObserverCtor??globalThis.ResizeObserver;
    if(typeof Ctor!=="function")return null;
    const observer=new Ctor((entries,obs)=>{
      if(this._suspended||this._disposed)return;
      if(filter&&!filter(entries,obs))return;
      if(coalesce)this.schedule(()=>callback(entries,obs));
      else callback(entries,obs);
    });
    observer.observe(target);
    this._cleanups.push(()=>observer.disconnect());
    return observer;
  }

  /**
   * Tracks an arbitrary teardown function to execute during dispose().
   */
  track(cleanup) {
    if(typeof cleanup!=="function")return false;
    if(this._disposed){
      try{cleanup();}catch{/* Best-effort teardown. */}
      return false;
    }
    this._cleanups.push(cleanup);
    return true;
  }

  /**
   * Coalesces callbacks into one animation frame (cancelling via
   * cancelAnimationFrame on suspend/dispose), falling back to queueMicrotask
   * when requestAnimationFrame is unavailable or document.hidden === true.
   * Always re-checks `!this._suspended && !this._disposed` inside the callback.
   */
  schedule(callback) {
    if(this._suspended||this._disposed||typeof callback!=="function")return false;
    this._pendingCallbacks.add(callback);
    if(this._rafId!==null||this._microtaskQueued)return true;
    const raf=this._resolveRaf();
    const doc=this._resolveDoc();
    if(typeof raf==="function"&&doc?.hidden!==true){
      this._rafId=raf(()=>{
        this._rafId=null;
        this._flushScheduled();
      });
    } else {
      this._microtaskQueued=true;
      queueMicrotask(()=>{
        this._microtaskQueued=false;
        this._flushScheduled();
      });
    }
    return true;
  }

  _flushScheduled() {
    if(this._suspended||this._disposed){
      this._pendingCallbacks.clear();
      return;
    }
    const callbacks=[...this._pendingCallbacks];
    this._pendingCallbacks.clear();
    for(const callback of callbacks){
      if(this._suspended||this._disposed)break;
      callback();
    }
  }

  _cancelScheduled() {
    if(this._rafId!==null){
      const cancel=this._resolveCancelRaf();
      if(typeof cancel==="function")cancel(this._rafId);
      this._rafId=null;
    }
    this._pendingCallbacks.clear();
  }

  /**
   * Suspends hook delivery and cancels any pending rAF / queued callbacks.
   */
  suspend() {
    this._suspended=true;
    this._cancelScheduled();
  }

  /**
   * Resumes hook delivery when not permanently disposed.
   */
  resume() {
    if(this._disposed)return;
    this._suspended=false;
  }

  /**
   * Permanently cancels scheduled callbacks, unhooks every Foundry Hook, and
   * disconnects every tracked DOM listener and observer. Idempotent.
   */
  dispose() {
    if(this._disposed)return;
    this._disposed=true;
    this._suspended=true;
    this._cancelScheduled();
    const hooks=this._hooks.splice(0);
    for(const {event,id,hooks:api} of hooks)api?.off?.(event,id);
    const cleanups=this._cleanups.splice(0);
    for(const cleanup of cleanups)try{cleanup();}catch{/* Best-effort teardown. */}
  }
}

/**
 * Mixin adding unified SheetLifecycleMixin semantics (§7.5) to any
 * ApplicationV2 / DocumentSheetV2 / ActorSheetV2 / ItemSheetV2 base class:
 * - Lazy `hookRegistry` and per-render `domScope` reset in `_onRender`.
 * - Safe `close()` that skips `this.submit()` when `!isEditable` (or deleted /
 *   unsupported / non-form), suspends hooks & aborts `domScope` before
 *   `await this.submit()`, and re-renders explicit active parts with
 *   `{ force: true, parts: this._activeParts(), rebindAfterFailedClose: true }`
 *   on failure.
 * - Single idempotent `_disposeLifecycle()` guarded by `_disposed` (reset in
 *   `_onRender`), invoked in both `_onClose()` and post-`super.close()`,
 *   removing owned body-dock class/variables, stripping copied theme classes,
 *   and disconnecting all hooks/observers/listeners.
 */
export function SheetLifecycleMixin(Base) {
  return class BallisticSheetLifecycle extends Base {
    _disposed=false;
    _closing=false;
    _lifecycleRenderGeneration=0;
    _lifecycleHooks=null;
    _domScope=null;
    _bodyDockDocument=null;
    _copiedThemeClasses=null;

    get hookRegistry() {
      if(!this._lifecycleHooks||this._lifecycleHooks.disposed){
        this._lifecycleHooks=new HookRegistry({doc:this.element?.ownerDocument});
      }
      return this._lifecycleHooks;
    }

    get domScope() {
      if(!this._domScope||this._domScope.disposed){
        this._domScope=new DomBindingScope();
      }
      return this._domScope;
    }

    /**
     * Explicit list of currently active Handlebars part IDs to re-render when
     * `close()` fails during `submit()`. Subclasses with conditional parts
     * (e.g. `view` vs `edit`) override this to return only mounted parts.
     */
    _activeParts() {
      if(this.parts&&typeof this.parts==="object"){
        const mounted=Object.keys(this.parts);
        if(mounted.length)return mounted;
      }
      if(this.constructor?.PARTS&&typeof this.constructor.PARTS==="object"){
        return Object.keys(this.constructor.PARTS);
      }
      return undefined;
    }

    _isDocumentDeleted() {
      for(let record=this.document;record;record=record.parent){
        if(record.id&&record.collection?.has&&!record.collection.has(record.id))return true;
      }
      return false;
    }

    /**
     * Marks this surface as the owner of `body.ba-bar-docked` and its
     * companion `--ba-*` custom properties so `_disposeLifecycle()` removes
     * them cleanly on teardown without disturbing other open sheets.
     */
    _claimBodyDock(doc=this.element?.ownerDocument??globalThis.document) {
      if(doc?.body)this._bodyDockDocument=doc;
    }

    _clearBodyDock(doc=this._bodyDockDocument??this.element?.ownerDocument??globalThis.document) {
      const body=doc?.body;
      if(!body)return;
      body.classList?.remove?.(BODY_DOCK_CLASS);
      for(const variable of BODY_DOCK_CSS_VARS)body.style?.removeProperty?.(variable);
      if(doc===this._bodyDockDocument)this._bodyDockDocument=null;
    }

    /**
     * Copies `themed` and `theme-*` classes from a source element (such as
     * `#interface`) onto a docked target element, tracking them so they are
     * stripped automatically when undocking or disposing.
     */
    _syncCopiedThemeClasses(source,target=this.element) {
      if(!target?.classList)return;
      this._stripCopiedThemeClasses(target);
      const classes=[...(source?.classList??[])].filter(name=>name==="themed"||name.startsWith("theme-"));
      if(!classes.length)return;
      this._copiedThemeClasses=new Set(classes);
      for(const name of classes)target.classList.add(name);
    }

    _stripCopiedThemeClasses(target=this.element) {
      if(!this._copiedThemeClasses?.size)return;
      for(const name of this._copiedThemeClasses)target?.classList?.remove?.(name);
      this._copiedThemeClasses.clear();
    }

    async _onRender(context,options) {
      const generation=++this._lifecycleRenderGeneration;
      this._disposed=false;
      this._domScope??=new DomBindingScope();
      this._domScope.reset();
      if(this._lifecycleHooks?.disposed){
        this._lifecycleHooks=new HookRegistry({doc:this.element?.ownerDocument});
      } else {
        this._lifecycleHooks?.resume();
      }
      await super._onRender?.(context,options);
      if(generation!==this._lifecycleRenderGeneration||this._closing||this._disposed){
        this._domScope?.abort();
      }
    }

    async close(options={}) {
      const deleted=this._isDocumentDeleted();
      const shouldSubmit=!deleted&&Boolean(this.rendered)&&this.isEditable===true&&this._rulesSupported!==false&&Boolean(this.form)&&typeof this.submit==="function";
      this._closing=true;
      this._lifecycleRenderGeneration++;
      this._lifecycleHooks?.suspend();
      this._domScope?.abort();
      try {
        if(shouldSubmit)await this.submit();
        const result=await super.close(options);
        this._disposeLifecycle();
        return result;
      } catch(error) {
        this._closing=false;
        if(this.rendered){
          const parts=this._activeParts();
          const renderOptions={force:true,rebindAfterFailedClose:true};
          if(Array.isArray(parts)&&parts.length)renderOptions.parts=parts;
          await this.render(renderOptions);
        }
        throw error;
      } finally {
        this._closing=false;
      }
    }

    _onClose(options) {
      this._disposeLifecycle();
      return super._onClose?.(options);
    }

    /**
     * Single idempotent teardown path (guarded by `_disposed`, reset on next
     * `_onRender`). Invoked by both `_onClose()` and post-`super.close()`.
     */
    _disposeLifecycle() {
      if(this._disposed)return;
      this._disposed=true;
      this._lifecycleHooks?.dispose();
      this._domScope?.dispose();
      if(this._bodyDockDocument||this.constructor?.MANAGES_BODY_DOCK){
        this._clearBodyDock();
      }
      this._stripCopiedThemeClasses();
      this._onDisposeLifecycle?.();
    }
  };
}
