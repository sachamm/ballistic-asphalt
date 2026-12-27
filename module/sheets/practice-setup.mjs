// SPDX-License-Identifier: GPL-3.0-only
import { requestAction } from "../services/gameplay.mjs";
import { worldPublications } from "../services/publications.mjs";
import { DEFAULT_PRACTICE_DESIGN, stockDesignChoices } from "../data/stock-designs.mjs";
import { applyPracticeRequestState, practiceRequestState, resetPracticeRequestState, runPracticeRequest } from "./practice-request.mjs";
const {ApplicationV2,HandlebarsApplicationMixin}=foundry.applications.api;
export class PracticeSetup extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS={id:"ba-practice-setup",classes:["ballistic-asphalt"],window:{title:"Ballistic Asphalt practice"},position:{width:460},actions:{
    create:async function(){
      const first=this.element?.querySelector('[data-input="practiceFirst"]')?.value||"";
      const second=this.element?.querySelector('[data-input="practiceSecond"]')?.value||"";
      const payload=first||second?{...(first?{first}:{}),...(second?{second}:{})}:{};
      await runPracticeRequest(this,()=>requestAction("practice",null,payload),{notify:message=>ui.notifications?.error(message)});
    }
  }};
  static PARTS={main:{template:"systems/ballistic-asphalt/templates/practice-setup.hbs"}};
  async _prepareContext(options) {
    const state=practiceRequestState(this);
    const designs=stockDesignChoices({allowed:worldPublications()}).map(entry=>({...entry,selected:entry.value===DEFAULT_PRACTICE_DESIGN}));
    return {...await super._prepareContext(options),sheetId:this.id||"ba-practice-setup",designs,practice:{...state,locked:state.pending||state.sent}};
  }
  async _onRender(context,options) {
    await super._onRender(context,options);
    applyPracticeRequestState(this.element,practiceRequestState(this));
  }
  _onClose(options) {
    super._onClose(options);
    resetPracticeRequestState(this);
  }
}
