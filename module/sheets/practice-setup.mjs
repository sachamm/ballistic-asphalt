import { requestAction } from "../services/gameplay.mjs";
const {ApplicationV2,HandlebarsApplicationMixin}=foundry.applications.api;
export class PracticeSetup extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS={id:"ba-practice-setup",window:{title:"Ballistic Asphalt practice"},position:{width:440},actions:{
    create:async function(){try{await requestAction("practice",null);await this.close();}catch(error){ui.notifications.error(error.message);}}
  }};
  static PARTS={main:{template:"systems/ballistic-asphalt/templates/practice-setup.hbs"}};
}
