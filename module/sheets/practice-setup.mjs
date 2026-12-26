// SPDX-License-Identifier: GPL-3.0-only
import { requestAction } from "../services/gameplay.mjs";
import { applyPracticeRequestState, practiceRequestState, resetPracticeRequestState, runPracticeRequest } from "./practice-request.mjs";
const {ApplicationV2,HandlebarsApplicationMixin}=foundry.applications.api;
export class PracticeSetup extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS={id:"ba-practice-setup",classes:["ballistic-asphalt"],window:{title:"Ballistic Asphalt practice"},position:{width:440},actions:{
    create:async function(){await runPracticeRequest(this,()=>requestAction("practice",null),{notify:message=>ui.notifications?.error(message)});}
  }};
  static PARTS={main:{template:"systems/ballistic-asphalt/templates/practice-setup.hbs"}};
  async _prepareContext(options) {
    const state=practiceRequestState(this);
    return {...await super._prepareContext(options),practice:{...state,locked:state.pending||state.sent}};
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
