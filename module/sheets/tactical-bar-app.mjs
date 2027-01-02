// SPDX-License-Identifier: GPL-3.0-only
import {HOOK_REGISTRY_EVENTS, SheetLifecycleMixin, announceLiveText} from "./sheet-lifecycle.mjs";
import {enabled, focus, navigateTabs} from "./apg-tabs.mjs";
import {TACTICAL_BAR_APP_ID, TACTICAL_BAR_TEMPLATE, buildTacticalBarContext} from "./tactical-bar-vm.mjs";
import {CommandGate, SalvoComposer, OverrideLedger} from "./tactical-bar-state.mjs";
import {
  applyTacticalBarLayout, bindLayoutObservers, clearTacticalBarLayout, computeExpandedDockPanel, measureLayoutEnvironment, minimizeCameraDock
} from "./tactical-bar-layout.mjs";
import {ParticipantDrawerApp, buildParticipantDrawerContext, closeDrawerSafely} from "./participant-drawer.mjs";
import {setActingPin} from "./tactical-bar-counter.mjs";
import {canvasGizmoPlan} from "./canvas-gizmo.mjs";
import {showFiringArcOverlay, watchFiringArcOverlay} from "./firing-arc-overlay.mjs";

const disclosures = {
  barToggleMore: ["moreOpen", "[data-row1-overflow] button"],
  barToggleGmMenu: ["gmMenuOpen", '[data-tray-section="gm-queue"]'],
  barToggleCrewOverflow: ["crewOverflowOpen", "[data-crew-overflow] button"],
  barToggleAllActions: ["allActionsOpen", "[data-all-actions-overflow] button"]
};
const layoutHooks = new Set(["renderCameraViews", "closeCameraViews", "renderChatInput", "collapseSidebar",
  "collapseSceneNavigation", "renderSceneNavigation", "clientSettingChanged"]);
const owner = "[data-ba-app-root]";
const controls = "button, input, select, textarea, summary, [tabindex]";
const identity = el => JSON.stringify([el.tagName, el.name, el.closest("details")?.className,
  Object.entries(el.dataset).filter(([key]) => key !== "keyboardFocus").sort()]);
const report = error => {
  console.error("Tactical Bar", error);
  globalThis.ui?.notifications?.error?.("The Tactical Bar could not complete that action.");
};

function drawerData(input) {
  return {
    state: input.state, participants: input.participants, obligations: input.obligations,
    viewerIsGM: Boolean(input.user?.isGM), blockers: input.blockers,
    activeTokenUuid: input.actingToken?.uuid, activeActorUuid: input.actor?.uuid,
    targetedTokenUuid: input.targetSnapshot?.tokenUuid, targetedActorUuid: input.targetSnapshot?.uuid,
    phaseEndWaiting: input.phaseEndWaiting
  };
}

export function createTacticalBarClass(Base) {
  let instance;
  return class TacticalBar extends SheetLifecycleMixin(Base) {
    static DEFAULT_OPTIONS = {
      id: TACTICAL_BAR_APP_ID, tag: "div", classes: ["ballistic-asphalt", "ba-tactical-bar"],
      window: {frame: false, positioned: false}
    };
    static PARTS = {barContent: {template: TACTICAL_BAR_TEMPLATE}};
    static get instance() { return instance; }
    static getInstance(options) { return instance ?? new this(options); }
    static open(options) { return this.getInstance(options).render({force: true}); }

    constructor({getInput, dispatch, Drawer = ParticipantDrawerApp, clearPreview = null, showCollision = null, showGizmo = null, ...options} = {}) {
      if (instance) return instance;
      if (typeof getInput !== "function" || typeof dispatch !== "function") {
        throw new TypeError("Tactical Bar requires getInput and dispatch.");
      }
      super(options);
      this.getInput = getInput;
      this.dispatch = dispatch;
      this.Drawer = Drawer;
      this.clearPreview = clearPreview;
      this.showCollision = showCollision;
      this.showGizmo = showGizmo;
      this.ui = {commandGate: new CommandGate(), salvoComposer: new SalvoComposer(), overrideLedger: new OverrideLedger()};
      this.drawer = null;
      this._themes = new Set();
      this._events = new WeakSet();
      instance = this;
    }

    async render(options = {}) {
      if (this._shutdown && !options.rebindAfterFailedClose) await this._shutdown;
      if (instance && instance !== this) return instance.render(options);
      instance = this;
      return super.render(options);
    }

    async _renderFrame(options) {
      const frame = await super._renderFrame(options);
      frame.classList.remove("application");
      frame.setAttribute("data-ba-app-root", "");
      frame.setAttribute("data-keyboard-focus", "true");
      frame.setAttribute("role", "region");
      frame.setAttribute("aria-label", "Tactical Bar");
      frame.tabIndex = -1;
      return frame;
    }

    _insertElement(element) {
      const doc = element.ownerDocument;
      const bottom = doc.querySelector("#ui-bottom");
      if (bottom) bottom.insertBefore(element, bottom.querySelector("#hotbar"));
      else doc.body.appendChild(element);
    }

    _measure() {
      const doc = this.element?.ownerDocument ?? globalThis.document;
      const env = measureLayoutEnvironment({doc, win: doc?.defaultView, barElement: this.element,
        drawerElement: this.drawer?.element, drawerOpen: this.ui.drawerOpen});
      const previousState = this._layout?.stateSnapshot;
      const reEvaluateUnlatch = previousState && (["viewportWidthPx", "viewportHeightPx", "uiScale"]
        .some(key => env[key] !== previousState[key]) || this._rootPx !== env.rootPx ||
        this._camera !== JSON.stringify(env.cameraDock) || (this.context?.drawerOpen && !this.ui.drawerOpen));
      return {...env, previousState, reEvaluateUnlatch};
    }

    async _snapshot() {
      const arcWeaponId = this.ui.arcWeaponId;
      let live = await this.getInput({ui: this.ui, app: this});
      const scope = JSON.stringify([live.user?.id, live.user?.isGM, live.state?.active, live.state?.id,
        live.actor?.uuid, live.actingToken?.uuid]);
      if (this._actorScope && this._actorScope !== scope) {
        // A changed counter must not inherit the previous counter's aim or drafts.
        this._resetDrafts();
        delete this.ui.actingCrewId;
        this._clearDisclosures();
        if (!this.ui.drawerOpen || !live.state?.active) this._panel(null);
        live = await this.getInput({ui: this.ui, app: this});
      }
      this._actorScope = scope;
      // Only drafts and presentation state may override the live provider.
      const input = {...live, layout: undefined, layoutInput: {...live.layoutInput, ...this._measure()}};
      for (const key of ["actingCrewId", "commandGate", "gateAction", "salvoComposer", "overrideLedger", "pointPicker",
        "activePanel", "panelOpen", "trayOpen", "activeTraySection", "drawerOpen", "moreOpen", "crewOverflowOpen",
        "allActionsOpen", "gmMenuOpen", "actingChoices", "preview", "fireDraft", "grenadeDraft", "paceDraft", "exitDraft", "rammerConfirmed", "rammerContact", "invalidFields", "fieldErrors", "elevationDismissed"]) {
        if (Object.hasOwn(this.ui, key)) input[key] = this.ui[key];
      }
      for (const key of ["moveDraft", "speedDraft", "salvo", "launcher", "collision"]) {
        if (this.ui[key]) input[key] = {...live[key], ...this.ui[key]};
      }
      // The weapon may have been switched while the documents were read.
      if (arcWeaponId !== this.ui.arcWeaponId) input.firingArc = null;
      let context = buildTacticalBarContext(input);
      if (this.ui.arcWeaponId && !this._keepsFiringArc(input, context)) {
        this._dropFiringArc();
        // A refusal is still told once, by the notice in place of the weapons.
        if (!context.tray.fire.concealed) {
          input.firingArc = null;
          context = buildTacticalBarContext(input);
        }
      }
      return {input, context};
    }

    // Where an arc was switched on: the Fire tray, in one mode and on one scene. Null anywhere else.
    _firingArcPlace(input, context) {
      return context.showTraySection && context.tray.isFire ? JSON.stringify([context.mode, input.scene?.id]) : null;
    }

    _keepsFiringArc(input, context) {
      return this._arcPlace === this._firingArcPlace(input, context) &&
        context.tray.fire.weapons.some(weapon => weapon.id === this.ui.arcWeaponId);
    }

    _showFiringArc() {
      const plan = this._input.firingArc;
      if (!this.ui.arcWeaponId || plan?.weaponId !== this.ui.arcWeaponId) return;
      showFiringArcOverlay(plan, {origin: TACTICAL_BAR_APP_ID});
      this._stopFiringArc ??= watchFiringArcOverlay(TACTICAL_BAR_APP_ID, () => this.hookRegistry.schedule(this._update));
    }

    // Switches the arc off and takes it from the canvas at once, without waiting for a render.
    _dropFiringArc() {
      delete this.ui.arcWeaponId;
      this._arcPlace = null;
      this._stopFiringArc?.();
      this._stopFiringArc = null;
    }

    async _prepareContext(options) {
      const base = await super._prepareContext(options);
      const {input, context} = await this._snapshot();
      this._input = input;
      const draft = this.ui.specialDraft;
      const row = draft && context.specialized.find(r => r.key === draft.key);
      if (!row) delete this.ui.specialDraft;
      else for (const field of row.fields) {
        if (!draft.values.has(field.key)) continue;
        const value = draft.values.get(field.key);
        if (field.options) {
          if (field.options.some(o => String(o.value) === value)) {
            for (const option of field.options) option.selected = String(option.value) === value;
          }
        } else field.value = value;
      }
      // Providers can mutate the state object without replacing its reference.
      this._renderedEncounterId = input.state?.id;
      // A side view put away stays away only while the same things call for it; the next jump is a new one.
      if (!context.tray?.isGmQueue && context.tray?.elevation?.signature !== this.ui.elevationDismissed) delete this.ui.elevationDismissed;
      return {...base, ...context};
    }

    async _preRender(context, options) {
      await super._preRender?.(context, options);
      const active = this.element?.ownerDocument.activeElement;
      this._priorFocus = active?.closest(owner) === this.element && active ? identity(active) : null;
      this._drawerFocus = !!this.drawer?.element?.contains(active);
      if (this._drawerFocus) this.drawer._captureFocusIdentity?.();
    }

    _applyLayout(context) {
      const doc = this.element.ownerDocument;
      const args = {doc, barElement: this.element, themeTracker: this._themes};
      this.element.hidden = context.hidden;
      if (context.hidden) {
        this._panel(null);
        this._clearDisclosures();
        clearTacticalBarLayout(args);
        this._layout = null;
        return;
      }
      applyTacticalBarLayout(context.layout, args);
      this._layout = context.layout;
      if (context.isDocked && !context.collapsedDockBar && context.layout?.docked) {
        const dockBar = this.element.querySelector("[data-ba-dock-bar]");
        const barPart = this.element.querySelector(".ba-tactical-bar-part");
        const liveHeight = Math.max(dockBar?.getBoundingClientRect?.().height ?? 0, barPart?.getBoundingClientRect?.().height ?? 0);
        if (liveHeight > 0 && Math.abs(liveHeight - context.layout.docked.restingBarHeightPx) > 1) {
          const li = this._input?.layoutInput ?? {};
          const panel = computeExpandedDockPanel({
            viewportWidthPx: li.viewportWidthPx, viewportHeightPx: li.viewportHeightPx,
            rootPx: li.rootPx, restingBarHeightPx: liveHeight,
            cameraDock: li.cameraDock, panelOpen: context.panelOpen
          });
          this._layout = { ...context.layout, docked: { ...context.layout.docked, restingBarHeightPx: panel.restingHeightPx, expandedPanel: panel } };
          const vars = {
            "--ba-dock-height": `${panel.restingHeightPx}px`,
            "--ba-resting-bar-height": `${panel.restingHeightPx}px`,
            ...panel.cssVars
          };
          for (const [name, value] of Object.entries(vars)) doc.body?.style?.setProperty?.(name, value);
        }
      }
      this._rootPx = this._input.layoutInput.rootPx;
      this._camera = JSON.stringify(this._input.layoutInput.cameraDock);
    }

    _bindObservers() {
      const registry = this.hookRegistry;
      if (registry === this._boundRegistry) return;
      this._boundRegistry = registry;
      const doc = this._layoutDocument = this.element.ownerDocument;
      const update = this._update = () => this.refresh().catch(report);
      registry.on("canvasTearDown", () => this._dropFiringArc());
      registry.onMany(HOOK_REGISTRY_EVENTS.filter(name => !layoutHooks.has(name)), update, {coalesce: true});
      bindLayoutObservers({
        hookRegistry: registry, doc, win: doc.defaultView, barElement: this.element,
        onLayoutChange: () => registry.schedule(update),
        getDockFocusState: () => ({isDocked: this.context.isDocked, isPanelOpen: this.context.panelOpen,
          isTinyViewport: this.context.layout.tinyViewport}),
        onCollapsePanel: () => {
          this._panel(null);
          this._clearDisclosures();
          update();
        }
      });
    }

    async _onRender(context, options) {
      await super._onRender(context, options);
      if (this._closing || this._disposed || !this.element) return;
      const root = this.element;
      this.context = context;
      // Keep the dock panel outside the replaceable Handlebars part.
      const panel = root.querySelector(".ba-tactical-bar-part [data-ba-dock-panel]");
      if (this._panelElement !== panel) this._panelElement?.remove();
      this._panelElement = panel;
      if (panel) root.insertBefore(panel, root.firstChild);
      this._applyLayout(context);
      // A drawn move belongs to the draft it was planned for.
      if (!this.ui.preview) this.clearPreview?.();
      const {tray} = context;
      const collisionShown = context.showTraySection && tray?.isCollision && tray.collision.showGmResolve;
      this.showCollision?.(collisionShown ? tray.collision.overlay : null);
      this._showFiringArc();
      const place = this._mapPlace(this._input, context);
      this.showGizmo?.(canvasGizmoPlan({context, input: this._input}), {onChange: draft => this._draftFromMap(draft, place)});
      this._bindObservers();
      this._bindControls();
      await this._syncDrawer(context);
      if (this._closing || this._disposed || this.context !== context) return;
      this._restoreFocus();
      // A newly mounted drawer can narrow the desktop before any resize event.
      if (context.drawerOpen && context.isDesktop) {
        const rect = this._measure().rightObstructions.participantDrawer;
        if (JSON.stringify(rect) !== JSON.stringify(this._input.layoutInput.rightObstructions.participantDrawer)) {
          this.hookRegistry.schedule(() => this.refresh().catch(report));
        }
      }
    }

    _bindControls() {
      const root = this.element;
      const bind = (type, fn) => this.domScope.on(root, type, event => {
        if (event.target.closest(owner) !== root || this._events.has(event)) return;
        this._events.add(event);
        fn(event);
      });
      const pointer = event => {
        event.stopPropagation();
        const target = event.target.closest("[data-action]");
        if ((event.button ?? 0) !== 0 || !enabled(target) || target.closest(owner) !== root || target.matches("input, select, textarea")) return;
        this._route(target.dataset.action, event, target).catch(report);
      };
      bind("click", pointer);
      bind("auxclick", pointer);
      bind("input", event => {
        const {specialField, specialOwner} = event.target.dataset;
        if (!specialField) return;
        if (this.ui.specialDraft?.key !== specialOwner) this.ui.specialDraft = {key: specialOwner, values: new Map()};
        this.ui.specialDraft.values.set(specialField, event.target.type === "checkbox" ? event.target.checked : event.target.value);
      });
      bind("change", event => {
        const target = event.target;
        if (!enabled(target) || !target.matches("input, select, textarea")) return;
        event.stopPropagation();
        if (target.dataset.specialField) return;
        this._route(target.dataset.action || (target.dataset.field === "counter" ? "barSelectCounter" : "barChange"), event, target).catch(report);
      });
      bind("keydown", event => this._keydown(event));
      bind("focusin", event => event.target.scrollIntoView?.({block: "nearest", inline: "nearest"}));
      for (const details of root.querySelectorAll("details")) {
        if (details.closest(owner) !== root) continue;
        if (details.matches("[data-launcher-checklist]")) {
          if ("checklistOpen" in this.ui) details.open = this.ui.checklistOpen;
          this.domScope.on(details, "toggle", () => { this.ui.checklistOpen = details.open; });
          continue;
        }
        // Each tray's exact fields open on their own.
        const key = details.dataset.exactKey ?? "";
        details.open = Boolean(this.ui.exactOpen?.[key]);
        this.domScope.on(details, "toggle", () => { this.ui.exactOpen = {...this.ui.exactOpen, [key]: details.open}; });
      }
      const verbs = root.querySelector("[data-verb-bar]");
      const tabs = root.querySelectorAll('[role="tab"]');
      if (verbs && tabs.length) {
        verbs.id = TACTICAL_BAR_APP_ID + "-verbs";
        verbs.setAttribute("role", "tabpanel");
        if (!verbs.querySelector("button:not(:disabled)")) {
          verbs.tabIndex = 0;
          verbs.dataset.keyboardFocus = "true";
        }
        for (const tab of tabs) {
          tab.setAttribute("aria-controls", verbs.id);
          if (tab.getAttribute("aria-selected") === "true") verbs.setAttribute("aria-labelledby", tab.id);
        }
      }
    }

    _keydown(event) {
      const {key, target} = event;
      if (key === "Tab" || key === "Enter" || key === " " || event.code === "Space") {
        event.stopPropagation();
        return; // Leave focus traversal and activation to native controls.
      }
      if (target.matches('[role="tab"]')) navigateTabs(event, target);
      const picker = target.closest("[data-point-picker]");
      if (picker && ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft", "Escape"].includes(key)) {
        event.preventDefault();
        event.stopPropagation();
        const button = picker.querySelector(key === "Escape" ? '[data-action="barPointCancel"]'
          : '[data-direction="' + key.slice(5).toLowerCase() + '"]');
        if (enabled(button)) this._route(button.dataset.action, event, button).catch(report);
        return;
      }
      if (key !== "Escape") return;
      const action = Object.keys(disclosures).find(name => this.ui[disclosures[name][0]]) ??
        (this.context.drawerOpen ? "barToggleOrder" : this.context.showPanelContainer ? "barCloseTray" : null);
      if (!action) return;
      event.preventDefault();
      event.stopPropagation();
      this._route(action, event, target).catch(report);
    }

    _resetDrafts() {
      this._dropFiringArc();
      for (const key of ["speedDraft", "moveDraft", "launcher", "checklistOpen", "salvo", "collision", "pointPicker", "activeTraySection",
        "exactOpen", "specialDraft", "gateAction", "preview", "fireDraft", "grenadeDraft", "paceDraft", "exitDraft", "rammerConfirmed", "invalidFields", "fieldErrors"]) delete this.ui[key];
      this.ui.salvoComposer = new SalvoComposer();
      this.ui.overrideLedger = new OverrideLedger();
    }

    _clearDisclosures() {
      for (const [key] of Object.values(disclosures)) this.ui[key] = false;
    }

    _panel(name, section = null) {
      Object.assign(this.ui, {activePanel: name, activeTraySection: section,
        drawerOpen: name === "drawer", trayOpen: name === "tray", panelOpen: !!name});
    }

    // Whether the bar on screen is no longer the one a control was drawn for.
    _outdated(input, context) {
      return context.hidden || context.row1.actorUuid !== this.context.row1.actorUuid ||
        context.active !== this.context.active || context.row1.tokenUuid !== this.context.row1.tokenUuid ||
        input.state?.id !== this._renderedEncounterId || context.isGM !== this.context.isGM;
    }

    // The counter and encounter a handle on the map was drawn for.
    _mapPlace(input, {row1}) {
      return JSON.stringify([row1?.actorUuid, row1?.tokenUuid, input.state?.id]);
    }

    // A handle on the map drafts through the same commands as the Move tray's own controls. It commits nothing.
    // `place` is where the draft was made: once another counter or encounter is up, the rest of it is dropped.
    _draftFromMap(draft, place) {
      return this._mapDraft = (this._mapDraft ?? Promise.resolve()).then(() => this._applyMapDraft(draft, place)).catch(report);
    }

    async _applyMapDraft({verb, value}, place) {
      const send = async (action, dataset, fieldValue) => {
        if (this._disposed || this._closing || !this.element) return false;
        const {input, context} = await this._snapshot();
        if (this._disposed || this._closing || !this.element) return false;
        if (this._mapPlace(input, context) !== place || this._outdated(input, context) || !context.showTraySection || !context.tray.isMove) {
          await this.refresh();
          return false;
        }
        if (action === "barSelectMoveSlot" && context.tray.move.slots.some(slot => slot.id === dataset.moveSlot && slot.selected)) return true;
        const result = await this.dispatch({action, event: null, target: {dataset, value: fieldValue}, ui: this.ui, app: this, input, context,
          refresh: () => this.refresh()});
        return result?.ok !== false;
      };
      if (verb === "skid") return send("barSelectSkid", {skidDistance: String(value)});
      if (!["straight", "bend"].includes(verb) || !await send("barSelectMoveSlot", {moveSlot: verb})) return;
      return send("barChange", {field: verb === "bend" ? "angle" : "distance"}, String(value));
    }

    async _route(action, event, target) {
      if (!/^bar[A-Z]/.test(action) || this._disposed || this._closing) return;
      const {input, context} = await this._snapshot();
      if (this._disposed || this._closing || !this.element) return;
      if (target.closest(owner) !== this.element || !this.element.contains(target) || this._outdated(input, context)) return this.refresh();
      if (Object.hasOwn(disclosures, action)) {
        const [key, selector] = disclosures[action];
        if (key === "gmMenuOpen" && !context.isGM) return;
        const open = !this.ui[key];
        this._clearDisclosures();
        this.ui[key] = open;
        this._nextFocus = open ? selector : '[data-action="' + action + '"]';
      } else switch (action) {
        case "barToggleOrder": return this.toggleDrawer();
        case "barToggleDockPanel":
          this._panel(context.panelOpen ? null : "tray");
          this._nextFocus = context.panelOpen ? "[data-ba-dock-restore]" : "[data-ba-panel-heading]";
          break;
        case "barCollapseDockPanel":
        case "barCloseTray":
          this.ui.preview = null;
          this._clearDisclosures();
          this._panel(null);
          this._nextFocus = this._trayOpener ?? "[data-ba-dock-restore]";
          break;
        case "barOpenTraySection":
          if (!context.isGM && target.dataset.traySection === "gm-queue") return;
          this._trayOpener = {id: identity(target)};
          this._clearDisclosures();
          this._panel("tray", target.dataset.traySection);
          this._nextFocus = '[data-action="barCloseTray"]';
          break;
        case "barToggleFiringArc": {
          const place = this._firingArcPlace(input, context), {weaponId} = target.dataset;
          if (!place || !context.tray.fire.weapons.some(weapon => weapon.id === weaponId && weapon.canShowArc)) break;
          const shown = this.ui.arcWeaponId === weaponId;
          this._dropFiringArc();
          if (!shown) {
            this.ui.arcWeaponId = weaponId;
            this._arcPlace = place;
          }
          break;
        }
        case "barDismissElevation":
          // Kept away until something else on the ground, or the counter's own height, calls for it.
          this.ui.elevationDismissed = context.tray.elevation?.signature;
          this._nextFocus = '[data-action="barCloseTray"]';
          break;
        case "barSelectCrew":
          if (!context.row2.crewTabs.tabs.some(tab => tab.id === target.dataset.crewId)) return;
          if (target.dataset.crewId !== context.row2.crewTabs.selectedId) this._resetDrafts();
          this.ui.actingCrewId = target.dataset.crewId;
          this._clearDisclosures();
          this._nextFocus = '[role="tab"][aria-selected="true"]';
          break;
        case "barSelectCounter": {
          const choice = context.row1.counterPicker.options.find(row => row.value === target.value);
          if (!choice) return;
          // A counter still selected on the map would take the bar back from a vehicle that has none.
          if (!choice.tokenUuid) for (const held of [...globalThis.canvas?.tokens?.controlled ?? []]) held.release?.();
          setActingPin(this.ui, choice);
          const token = globalThis.canvas?.tokens?.placeables?.find(t => t.document?.uuid === choice.tokenUuid);
          if (token?.isOwner) token.control({releaseOthers: true});
          this._nextFocus = '[role="tab"][aria-selected="true"]';
          break;
        }
        case "barMinimizeCameraDock":
          if (!context.spaceRecovery.canMinimizeCameraDock) return;
          this._nextFocus = "[data-ba-panel-heading]";
          return minimizeCameraDock({doc: this.element.ownerDocument, barElement: this.element,
            triggerElement: target, onAfterMinimize: () => this.refresh()});
        default:
          return this.dispatch({action, event, target, ui: this.ui, app: this, input, context, refresh: () => this.refresh()});
      }
      return this.refresh();
    }

    _restoreFocus() {
      const root = this.element;
      const active = root.ownerDocument.activeElement;
      const next = this._nextFocus;
      this._nextFocus = null;
      if ((this._drawerFocus && this.drawer) || (active && active !== root.ownerDocument.body &&
          active.isConnected && active.closest(owner) !== root && !next)) return;
      const key = next?.id ?? this._priorFocus;
      const exact = key && [...root.querySelectorAll(controls)].find(el => el.closest(owner) === root && identity(el) === key);
      if (typeof next === "string" && focus(root.querySelector(next))) return;
      if (next || key) {
        if (!focus(exact)) this.focusBar();
      }
    }

    focusBar() {
      return focus(this.element?.querySelector("[data-ba-dock-restore]")) ||
        focus(this.element?.querySelector('[data-action="barToggleOrder"]')) ||
        focus(this.element?.querySelector("summary")) || focus(this.element);
    }

    toggleDrawer() {
      if (!this.context?.active || this._disposed || this._closing) return;
      this._clearDisclosures();
      if (this.ui.drawerOpen) {
        this._panel(this.context.collapsedDockBar ? "tray" : null);
        this._nextFocus = '[data-action="barToggleOrder"]';
      } else {
        this.ui.salvoComposer.suspendForDrawer();
        this._panel("drawer");
      }
      return this.refresh();
    }

    async _syncDrawer(context) {
      if (!context.active || !context.drawerOpen) {
        const old = this.drawer;
        this.drawer = null;
        if (!context.active && this.ui.drawerOpen) this._panel(null);
        await closeDrawerSafely(old);
        return;
      }
      const mode = context.isDocked ? "narrow" : "desktop";
      const opener = this.element.querySelector('[data-action="barToggleOrder"]');
      const first = !this.drawer;
      if (first) {
        this.drawer = new this.Drawer({
          layoutMode: mode, document: this.element.ownerDocument,
          onClose: ({drawer}) => {
            if (this.drawer !== drawer || this._closing || this._disposed) return;
            this.drawer = null;
            this.toggleDrawer()?.catch(report);
          },
          onTargetParticipant: detail => this._participant(detail, true).catch(report),
          onFocusParticipant: detail => this._participant(detail, false).catch(report),
          onHoldMovement: ({uuid, event}) => this._drawerDispatch("barHoldMovement", {participantUuid: uuid}, event).catch(report),
          onJumpIn: ({uuid, event}) => this._drawerDispatch("barReclaimMovement", {participantUuid: uuid}, event).catch(report),
          onToggleStop: ({uuid, phase, event}) => this._drawerDispatch("barTogglePhaseStop", {participantUuid: uuid, phase: String(phase)}, event).catch(report),
          onNextPhase: ({event}) => this._drawerDispatch("barNextPhase", {}, event).catch(report),
          onSkipEmpty: ({event}) => this._drawerDispatch("barSkipEmptyPhases", {}, event).catch(report),
          onRevealSpeeds: ({event}) => this._drawerDispatch("barRevealSpeeds", {}, event).catch(report),
          onResolveBlocker: () => {
            if (!this.context.isGM) return;
            this._panel("tray", "gm-queue");
            this._nextFocus = '[data-action="barCloseTray"]';
            this.refresh().catch(report);
          }
        });
      }
      const drawer = this.drawer;
      drawer.setOpener(opener);
      drawer.setData({...drawerData(this._input), canAdvance: context.tray.gmQueue.canAdvance});
      drawer.reparent(mode, {dockPanel: this._panelElement});
      await drawer.render({force: true, focusOnOpen: first || this._drawerFocus});
      if (this._disposed || this._closing || this.drawer !== drawer) await closeDrawerSafely(drawer);
    }

    async _drawerDispatch(action, dataset, event) {
      if (this._closing || this._disposed) return;
      const {input, context} = await this._snapshot();
      if (this._closing || this._disposed || !context.active) return;
      return this.dispatch({
        action,
        event,
        target: {dataset, disabled: false},
        ui: this.ui,
        app: this,
        input,
        context,
        refresh: () => this.refresh()
      });
    }

    async focusNextMover() {
      const {input} = await this._snapshot();
      const next = buildParticipantDrawerContext(drawerData(input)).nextOwedMover;
      if (next) return this._participant(next, false);
    }

    async _participant({uuid, tokenUuid}, targeting) {
      // A refresh can replace both the rendered encounter and the provider's state mid-click.
      const encounterId = this._renderedEncounterId;
      const {input, context} = await this._snapshot();
      if (this._closing || this._disposed) return;
      if (this._renderedEncounterId !== encounterId) return;
      if (!context.active || input.state?.id !== encounterId) return this.refresh();
      const rows = buildParticipantDrawerContext(drawerData(input)).rows;
      if (!rows.some(row => row.uuid === uuid && row.tokenUuid === tokenUuid)) return;
      const canvas = globalThis.canvas;
      const token = canvas?.tokens?.placeables?.find(t => t.actor?.uuid === uuid &&
        (!tokenUuid || t.document?.uuid === tokenUuid));
      if (!token?.document || (!context.isGM && (token.document.hidden || token.visible === false))) return;
      if (!targeting) {
        if (token.isOwner) token.control({releaseOthers: true});
        if (token.center) await canvas.animatePan?.({x: token.center.x, y: token.center.y});
        return;
      }
      if (!token.document.id || !canvas.tokens.setTargets) return;
      await canvas.tokens.setTargets([token.document.id], {mode: "replace"});
      if (this._renderedEncounterId !== encounterId || input.state?.id !== encounterId) return;
      if (!this.ui.salvoComposer.armedPick || !this.ui.drawerOpen || this._disposed || this._closing) return;
      const {groupId, pickResult} = this.ui.salvoComposer.resumeFromDrawer({pickedTargetUuid: token.document.uuid});
      if (!pickResult?.ok) return this.announce(pickResult?.reason);
      this._panel("tray", "fire");
      await this.refresh();
      if (!this.element || this._disposed) return;
      const group = [...this.element.querySelectorAll("[data-salvo-group]")].find(el => el.dataset.salvoGroup === groupId);
      if (group) {
        group.tabIndex = -1;
        group.dataset.keyboardFocus = "true";
        focus(group);
      }
    }

    announce(text) { return announceLiveText(this.element, text); }

    async refresh() {
      if (!this._disposed && !this._closing && this.element) return this.render({force: true});
    }

    async close(options = {}) {
      if (this._shutdown) return this._shutdown;
      if (this._disposed) return this;
      this._shutdown = super.close({...options, animate: false});
      try {
        const result = await this._shutdown;
        await this._drawerClose;
        return result;
      } finally {
        this._shutdown = null;
      }
    }

    _onDisposeLifecycle() {
      if (instance === this) instance = null;
      this.clearPreview?.();
      this.showCollision?.(null);
      this.showGizmo?.(null);
      this._dropFiringArc();
      const drawer = this.drawer;
      this.drawer = null;
      this._drawerClose = closeDrawerSafely(drawer);
      clearTacticalBarLayout({doc: this._layoutDocument ?? this.element?.ownerDocument,
        barElement: this.element, themeTracker: this._themes});
      this._layoutDocument = this._boundRegistry = this._layout = this._input = this.context = this._panelElement = null;
    }
  };
}

const api = globalThis.foundry?.applications?.api;
export const TacticalBarApp = createTacticalBarClass(api?.HandlebarsApplicationMixin && api.ApplicationV2
  ? api.HandlebarsApplicationMixin(api.ApplicationV2) : class {});
