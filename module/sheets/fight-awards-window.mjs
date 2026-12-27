// SPDX-License-Identifier: GPL-3.0-only
// The GM's window for what a finished fight earned (issue #590). Every change works the proposal out again; one button
// records it all. Corrections are kept per fight while the client runs, so closing the window or a failed save loses none.
import {requestAction} from "../services/gameplay.mjs";
import {fightReports,currentReport} from "../services/fight-awards.mjs";
import {correctionsFrom,proposeAwards} from "../rules/fight-proposal.mjs";
import {fightAwardsView} from "./fight-awards-view.mjs";
const {ApplicationV2,HandlebarsApplicationMixin,DialogV2}=foundry.applications.api;

const ID="ba-fight-awards",drafts=new Map();

export class FightAwards extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS={
    id:ID,tag:"form",classes:["ballistic-asphalt"],window:{title:"Fight awards",icon:"fa-solid fa-trophy"},position:{width:620},
    form:{handler:FightAwards.#changed,submitOnChange:true,closeOnSubmit:false},
    actions:{record:FightAwards.#record,drop:FightAwards.#drop}
  };
  static PARTS={main:{template:"systems/ballistic-asphalt/templates/fight-awards.hbs",scrollable:[""]}};
  fight=null;sending=false;openPeople=new Set();

  /** Opens the window on a finished fight, the latest unless one is named. */
  static open(fight=null) {
    if(!game.user?.isGM){ui.notifications?.warn("Only the GM records what a fight earned.");return null;}
    const reports=fightReports();if(!reports.length){ui.notifications?.info("No finished fight has awards waiting.");return null;}
    const app=foundry.applications.instances?.get(ID)??new FightAwards();
    for(const id of drafts.keys())if(!reports.some(entry=>entry.id===id))drafts.delete(id);
    const chosen=reports.some(entry=>entry.id===fight)?fight:reports.at(-1).id;
    if(app.fight!==chosen)app.openPeople=new Set();
    app.fight=chosen;
    app.render({force:true});return app;
  }

  async _prepareContext(options) {
    const reports=fightReports(),report=currentReport(this.fight)??currentReport(reports.at(-1)?.id);
    this.fight=report?.id??null;
    return {...await super._prepareContext(options),sheetId:this.id||ID,fight:report?fightAwardsView(report,drafts.get(report.id)??{},{open:this.openPeople}):null,
      reports:reports.length>1?reports.map((entry,index)=>({value:entry.id,label:`${index+1}. ${entry.scene||"Fight"}: ${entry.vehicles.map(vehicle=>vehicle.name).join(", ")||entry.people.map(person=>person.name).join(", ")}`,selected:entry.id===this.fight})):null};
  }

  #error(text) {const node=this.element?.querySelector("[data-fight-error]");if(node)node.textContent=text;}
  // The form read back and checked. An entry that cannot be used is explained, and the form is left as typed.
  #read(values) {
    const report=currentReport(this.fight);if(!report)throw new Error("The awards of this fight are already recorded or dropped.");
    const corrections=correctionsFrom(report,values);proposeAwards(report,corrections);
    drafts.set(report.id,corrections);return corrections;
  }
  static async #changed(event,form,formData) {
    const values=formData.object;
    this.openPeople=new Set([...form.querySelectorAll("details[data-person][open]")].map(node=>node.dataset.person));
    if(values.fight&&values.fight!==this.fight){this.fight=values.fight;this.openPeople=new Set();await this.render();return;}
    try{this.#read(values);}catch(error){this.#error(error.message);return;}
    await this.render();
  }
  async #send(action,payload) {
    if(this.sending)return;
    this.sending=true;
    try{await requestAction(action,null,payload);await this.close();}
    catch(error){this.#error(error.message);}
    finally{this.sending=false;}
  }
  static async #record() {
    let corrections;
    try{corrections=this.#read(new foundry.applications.ux.FormDataExtended(this.element).object);}catch(error){this.#error(error.message);return;}
    await this.#send("recordFightAwards",{fight:this.fight,corrections});
  }
  static async #drop() {
    const fight=this.fight,sure=await DialogV2.confirm({window:{title:"Drop this fight's report"},content:"<p>Nobody will earn anything from this fight, and its record is deleted. This cannot be undone.</p>"});
    if(sure)await this.#send("dropFightReport",{fight});
  }
}
