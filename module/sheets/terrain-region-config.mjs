// SPDX-License-Identifier: GPL-3.0-only
// GM form for one scene Region's Ballistic Asphalt terrain tag (#13). It
// replaces the console helper for ordinary use; both save through
// configureTerrainRegion, which is GM-only and admits a tag only if the
// movement engine reads it.
import {configureTerrainRegion,terrainTagRecord,TERRAIN_GM_ONLY,TERRAIN_NOT_REGION} from "../services/terrain-regions.mjs";
import {terrainRegionFormView,readTerrainForm,applyTerrainFormView,terrainFormData,runTerrainSave} from "./terrain-region-form.mjs";
const {ApplicationV2,HandlebarsApplicationMixin}=foundry.applications.api;

export const TERRAIN_CONTROL_LABEL="Ballistic Asphalt terrain";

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
    const id=`ba-terrain-region-${region.id}`;
    const open=foundry.applications.instances?.get(id);
    if(open){open.render({force:true});return open;}
    const app=new TerrainRegionConfig({id,region});
    app.render({force:true});
    return app;
  }

  constructor({region,...options}={}) {
    super(options);
    this.region=region;this.terrainDraft=null;this.terrainStatus="";this.terrainError="";this.terrainPending=false;this.terrainSnapshot=null;
    this.terrainHooks=[];
  }

  get title(){return `${TERRAIN_CONTROL_LABEL}: ${this.region?.name??"Region"}`;}

  // The view for the Region as saved now, with the GM's unsaved draft.
  terrainView() {
    return terrainRegionFormView({source:this.region.toObject(true),isGM:game.user?.isGM===true,values:this.terrainDraft});
  }

  async _prepareContext(options) {
    // The tag decision is made against what this render shows, so the
    // snapshot the save compares is taken here.
    this.terrainSnapshot=terrainTagRecord(this.region);
    const base=`ba-terrain-${this.region.id}`;
    return {...await super._prepareContext(options),
      regionName:this.region.name,view:this.terrainView(),
      status:this.terrainStatus,error:this.terrainError,pending:this.terrainPending,
      ids:Object.fromEntries(["heading","saved","ignored","problem","kind","depthFeet","widthFeet","hasRamp","immovable","dp","status","error"].map(key=>[key,`${base}-${key}`]))};
  }

  async _onFirstRender(context,options) {
    await super._onFirstRender(context,options);
    // Another GM's change to this Region re-renders the form; its deletion closes it.
    this.terrainHooks=[
      ["updateRegion",Hooks.on("updateRegion",region=>{if(region===this.region&&!this.terrainPending)this.render();})],
      ["deleteRegion",Hooks.on("deleteRegion",region=>{if(region===this.region)this.close();})]
    ];
    // The form element outlives its re-rendered parts, so it is listened to once.
    const refresh=()=>{this.terrainDraft=readTerrainForm(this.element);applyTerrainFormView(this.element,this.terrainView());};
    this.element.addEventListener("input",refresh);this.element.addEventListener("change",refresh);
  }

  async _onRender(context,options) {
    await super._onRender(context,options);
    applyTerrainFormView(this.element,context.view);
  }

  _onClose(options) {
    super._onClose(options);
    for(const [hook,id] of this.terrainHooks)Hooks.off(hook,id);
    this.terrainHooks=[];
  }

  terrainSave(data,control) {
    return runTerrainSave(this,data,{
      configure:(value,snapshot)=>configureTerrainRegion(this.region,value,game.user,{snapshot}),
      render:()=>this.render(),control
    });
  }

  static async #save(event) {
    event?.preventDefault?.();
    await this.terrainSave(terrainFormData(readTerrainForm(this.element)),"[data-terrain-save]");
  }

  static async #clear() {
    await this.terrainSave(null,'[data-action="clear"]');
  }
}

// Adds the form to the core Region sheet's header menu, for GMs only.
export function addTerrainHeaderControl(app,controls) {
  if(!game.user?.isGM||!app?.document||app.document.documentName!=="Region")return;
  controls.push({icon:"fa-solid fa-mountain",label:TERRAIN_CONTROL_LABEL,action:"baTerrain",visible:()=>game.user?.isGM===true,onClick:()=>TerrainRegionConfig.open(app.document)});
}
