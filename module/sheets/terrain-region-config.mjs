// SPDX-License-Identifier: GPL-3.0-only
// GM form for one scene Region's Ballistic Asphalt terrain tag (#13). It
// replaces the console helper for ordinary use; both save through
// configureTerrainRegion on the active GM's one queue (requestTerrainWrite,
// #197), which is GM-only and admits a tag only if the movement engine reads it.
import {regionOutline,terrainTagRecord,TERRAIN_GM_ONLY,TERRAIN_NOT_REGION,TERRAIN_CHANGED,TERRAIN_OVERLAPPED,TERRAIN_UNCONFIRMED} from "../services/terrain-regions.mjs";
import {terrainRegionFormView,readTerrainForm,writeTerrainForm,applyTerrainFormView,applyTerrainPending,terrainFormData,runTerrainSave} from "./terrain-region-form.mjs";
import {DomBindingScope,announceLiveText} from "./sheet-lifecycle.mjs";
import {terrainTagRefusal} from "../rules/terrain-scene.mjs";
import {requestTerrainWrite} from "../services/gameplay.mjs";
const {ApplicationV2,HandlebarsApplicationMixin}=foundry.applications.api;

const ID="ballistic-asphalt";
export const TERRAIN_CONTROL_LABEL="Ballistic Asphalt terrain";
// Region ids are unique only within their scene, so the form is keyed by both.
export const terrainFormKey=region=>`ba-terrain-${region.parent?.id??"scene"}-${region.id}`;

export class TerrainRegionConfig extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS={
    tag:"form",classes:["ballistic-asphalt"],window:{title:TERRAIN_CONTROL_LABEL,icon:"fa-solid fa-mountain"},position:{width:420},
    form:{handler:TerrainRegionConfig.#save,submitOnChange:false,closeOnSubmit:false},
    actions:{clear:TerrainRegionConfig.#clear}
  };
  static PARTS={main:{template:"systems/ballistic-asphalt/templates/terrain-region-config.hbs"}};

  // Opens (or brings forward) the form for `region`. Refusals are the
  // service's own texts, shown as a notification.
  static open(region,{user=game.user,notify=message=>ui.notifications?.warn(message)}={}) {
    if(!user?.isGM){notify(TERRAIN_GM_ONLY);return null;}
    if(!region||region.documentName!=="Region"){notify(TERRAIN_NOT_REGION);return null;}
    const id=terrainFormKey(region);
    const open=foundry.applications.instances?.get(id);
    if(open){open.render({force:true});return open;}
    const app=new TerrainRegionConfig({id,region});
    app.render({force:true});
    return app;
  }

  constructor({region,...options}={}) {
    super(options);
    this.region=region;this.terrainDraft=null;this.terrainStatus="";this.terrainError="";this.terrainPending=false;this.terrainSnapshot=null;this.terrainRetake=true;this.terrainIntervened=false;
    // A draft keeps the snapshot of the controls it was started on (its base)
    // and a revision counter; renders never re-base it, except after a refused
    // stale save has shown the GM the Region as it now is.
    this.terrainDraftBase=null;this.terrainDraftRevision=0;
    this.terrainHooks=[];this.terrainDomScope=null;
  }

  get title(){return `${TERRAIN_CONTROL_LABEL}: ${this.region?.name??"Region"}`;}

  // The view for the Region as saved now, with the GM's unsaved draft.
  terrainView() {
    const outline=regionOutline(this.region);
    return terrainRegionFormView({source:{...this.region.toObject(true),...(outline?{outline}:{})},isGM:game.user?.isGM===true,values:this.terrainDraft});
  }

  async _prepareContext(options) {
    // The tag decision is made against what the GM was shown when the draft
    // began: the snapshot is retaken only while there is no draft (or after a
    // refused stale save has shown the GM the Region as it now is), so another
    // GM's change re-renders the form without blessing the open draft. It is
    // staged here, with the view, and takes effect in _onRender, once the
    // controls showing that view are in place.
    // Each render carries its own staged snapshot, so a slower earlier render
    // cannot undo a later request for a fresh one.
    const retake=this.terrainRetake,fresh=this.terrainDraft===null||retake;
    const terrainStage={fresh,retake,snapshot:fresh?terrainTagRecord(this.region):this.terrainSnapshot,revision:this.terrainDraftRevision};
    const base=terrainFormKey(this.region);
    return {...await super._prepareContext(options),
      terrainStage,regionName:this.region.name,view:this.terrainView(),
      status:this.terrainStatus,error:this.terrainError,pending:this.terrainPending,
      ids:Object.fromEntries(["heading","saved","ignored","problem","kind","heightFeet","depthFeet","widthFeet","hasRamp","immovable","dp","wall","collapseAt","dm","angle","direction","steep","bankHint","downhill","slopeMph","steepSideways","slopeHint","climb","climbGrade","climbFeet","climbHeight","ceilingDp","status","error"].map(key=>[key,`${base}-${key}`]))};
  }

  async _onFirstRender(context,options) {
    await super._onFirstRender(context,options);
    // Another GM's change to this Region re-renders the form; its deletion closes it.
    this.terrainHooks=[
      // A change by another user during a save is remembered and reported.
      // Any update that is not this form's own write counts, whoever made it.
      ["updateRegion",Hooks.on("updateRegion",(region,changed,options)=>{
        if(region!==this.region)return;
        if(this.terrainPending){if(options?.[ID]?.terrainWrite!==this.terrainWriteId)this.terrainIntervened=true;return;}
        // The saved tag may now differ from the last success message.
        this.terrainStatus="";
        if(this.rendered!==false)this.render();
      })],
      ["deleteRegion",Hooks.on("deleteRegion",region=>{if(region===this.region)this.close();})]
    ];
    // The form element outlives its re-rendered parts, so it is listened to once.
    // A refused draft's error is about that draft, so it clears once the GM
    // edits; write failures and conflicts stay until the next save.
    const refresh=()=>{
      // A new draft is based on the controls it was typed into, even while a
      // newer render is still being prepared.
      if(this.terrainDraft===null)this.terrainDraftBase=this.terrainSnapshot;
      this.terrainDraft=readTerrainForm(this.element);this.terrainDraftRevision++;
      const prevProblem=this.element.querySelector("[data-terrain-problem]")?.textContent??"";
      const view=this.terrainView();
      applyTerrainFormView(this.element,view);
      if(this.terrainError.startsWith(terrainTagRefusal(""))){this.terrainError="";applyTerrainPending(this.element,this);}
      if(view.problem&&view.problem!==prevProblem){if(!announceLiveText(this.element,view.problem))announceLiveText(this.element,view.problem,{selector:"[data-terrain-status]"});}
      else if(!view.problem&&prevProblem){const live=this.element.querySelector("[data-sheet-announcer]")??this.element.querySelector("[data-terrain-status]");if(live&&live.textContent!==this.terrainStatus)live.textContent=this.terrainStatus;}
    };
    this.terrainDomScope?.dispose();
    this.terrainDomScope=new DomBindingScope();
    this.terrainDomScope.on(this.element,"input",refresh);
    this.terrainDomScope.on(this.element,"change",refresh);
  }

  async _onRender(context,options) {
    await super._onRender(context,options);
    const stage=context.terrainStage;
    if(stage?.fresh)this.terrainSnapshot=stage.snapshot;
    if(stage?.retake){this.terrainRetake=false;if(this.terrainDraft!==null)this.terrainDraftBase=stage.snapshot;}
    // Edits made while this render was prepared are put back into the new controls.
    if(this.terrainDraft!==null&&stage&&stage.revision!==this.terrainDraftRevision)writeTerrainForm(this.element,this.terrainDraft);
    applyTerrainFormView(this.element,this.terrainView());
    // A render during a pending save (another open, another GM's change) keeps the lock.
    applyTerrainPending(this.element,this);
  }

  _onClose(options) {
    super._onClose(options);
    this.terrainDomScope?.dispose();
    this.terrainDomScope=null;
    // A save still being written keeps watching for overlapping changes; its
    // outcome is then reported by notification (terrainSave).
    if(!this.terrainPending)this.terrainUnhook();
  }

  terrainUnhook() {
    for(const [hook,id] of this.terrainHooks)Hooks.off(hook,id);
    this.terrainHooks=[];
  }

  async terrainSave(data,control) {
    const saved=await runTerrainSave(this,data,{
      configure:async(value)=>{
        this.terrainIntervened=false;this.terrainWriteId=`${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const snapshot=this.terrainDraft!==null?this.terrainDraftBase:this.terrainSnapshot;
        try {
          // No snapshot means no rendered view to have decided against.
          if(snapshot===null)throw new Error(TERRAIN_CHANGED);
          // Written on the active GM's one queue (requestTerrainWrite, #197).
          const result=await requestTerrainWrite(this.region,value,{snapshot,operation:{[ID]:{terrainWrite:this.terrainWriteId}}});
          // Foundry has no compare-and-set: another user's write that landed
          // during this one may have been overwritten, or may have overwritten it.
          if(this.terrainIntervened)throw new Error(TERRAIN_OVERLAPPED);
          return result;
        } catch(error) {
          // An observed overlap explains a failed read-back too.
          const reported=this.terrainIntervened&&error?.message===TERRAIN_UNCONFIRMED?new Error(TERRAIN_OVERLAPPED):error;
          if([TERRAIN_CHANGED,TERRAIN_OVERLAPPED].includes(reported?.message))this.terrainRetake=true;
          throw reported;
        }
      },
      render:async()=>{if(this.rendered!==false)await this.render();},control
    });
    // Closed while the save was written: the form cannot show the outcome.
    if(this.rendered===false) {
      this.terrainUnhook();
      if(!saved&&this.terrainError)ui.notifications?.error(`${TERRAIN_CONTROL_LABEL} (${this.region?.name??"Region"}): ${this.terrainError}`);
    }
    return saved;
  }

  static async #save(event) {
    event?.preventDefault?.();
    const values=readTerrainForm(this.element);
    // Choosing "No terrain" (kind === "") submits null to remove the saved tag.
    await this.terrainSave(values.kind===""?null:terrainFormData(values),"[data-terrain-save]");
  }

  static async #clear() {
    // Explicit "Remove terrain tag" always submits null to remove the saved tag.
    await this.terrainSave(null,'[data-action="clear"]');
  }
}

// Adds the form to the core Region sheet's header menu, for GMs only.
export function addTerrainHeaderControl(app,controls) {
  if(!game.user?.isGM||!app?.document||app.document.documentName!=="Region")return;
  controls.push({icon:"fa-solid fa-mountain",label:TERRAIN_CONTROL_LABEL,action:"baTerrain",visible:()=>game.user?.isGM===true,onClick:()=>TerrainRegionConfig.open(app.document)});
}
