// SPDX-License-Identifier: GPL-3.0-only
// Slice 0C tests for Workshop theatre-of-mind default, effectiveWorkshopAccess, structured complete/partial GM query
// reporting, and FightAwards non-auto-open behavior (#841, spec §§1.2, 3.2, 4.3, 7.5).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,gm,owner,saved} from "./support/gameplay-fixture.mjs";
import {registerGameplay,requestGmQueryReport} from "../module/services/gameplay.mjs";
import {
  WORKSHOP_LOCKED_CAMPAIGN,
  WORKSHOP_LOCKED_ENCOUNTER,
  WORKSHOP_POLICIES,
  WORKSHOP_POLICY_CHOICES,
  WORKSHOP_POLICY_DEFAULT,
  WORKSHOP_POLICY_SETTING,
  WORKSHOP_REQUIRES_OWNERSHIP,
  effectiveWorkshopAccess
} from "../module/services/workshop-access.mjs";
import {actionFeedbackText,actionReportView} from "../module/sheets/action-feedback.mjs";

beforeEach(()=>{resetGameplay();});

test("WORKSHOP_POLICY_DEFAULT is theatre-of-mind and policy choices include both supported modes",()=>{
  assert.equal(WORKSHOP_POLICY_SETTING,"workshopPolicy");
  assert.equal(WORKSHOP_POLICY_DEFAULT,"theatre-of-mind");
  assert.deepEqual(WORKSHOP_POLICIES,["theatre-of-mind","campaign-locked"]);
  assert.deepEqual(Object.keys(WORKSHOP_POLICY_CHOICES),["theatre-of-mind","campaign-locked"]);
});

test("effectiveWorkshopAccess locks ALL Workshop edits during an active encounter under both policies",()=>{
  for(const policy of WORKSHOP_POLICIES) {
    for(const role of ["gm","player",4,1]) {
      for(const initialized of [false,true]) {
        for(const workshopOpenFlag of [false,true]) {
          const access=effectiveWorkshopAccess({policy,initialized,encounterActive:true,role,ownership:"OWNER",workshopOpenFlag});
          assert.equal(access.allowed,false,`${policy}/${role}/${initialized}/${workshopOpenFlag}`);
          assert.equal(access.mode,"locked-encounter");
          assert.equal(access.canResetBuild,false);
          assert.equal(access.canEditStructure,false);
          assert.equal(access.canEditService,false);
          assert.equal(access.canToggleWorkshopLock,false);
          assert.equal(access.reason,WORKSHOP_LOCKED_ENCOUNTER);
        }
      }
    }
  }
});

test("effectiveWorkshopAccess grants GM outright changes and build reset between encounters under both policies",()=>{
  for(const policy of WORKSHOP_POLICIES) {
    for(const role of ["gm","GM","gamemaster","assistant",4,3,{isGM:true}]) {
      const access=effectiveWorkshopAccess({policy,initialized:true,encounterActive:false,role,ownership:"NONE",workshopOpenFlag:false});
      assert.equal(access.allowed,true);
      assert.equal(access.mode,"gm");
      assert.equal(access.canResetBuild,true);
      assert.equal(access.canEditStructure,true);
      assert.equal(access.canEditService,true);
      assert.equal(access.canToggleWorkshopLock,true);
      assert.equal(access.originalConstructionLocked,false);
      assert.equal(access.reason,null);
    }
  }
});

test("effectiveWorkshopAccess defaults to theatre-of-mind for non-GM owners and enforces campaign-locked and ownership",()=>{
  // Default omitted policy -> theatre-of-mind allows non-GM owner between encounters without per-vehicle flag.
  const defaultBuilt=effectiveWorkshopAccess({initialized:true,encounterActive:false,role:"player",ownership:"OWNER",workshopOpenFlag:false});
  assert.equal(defaultBuilt.policy,"theatre-of-mind");
  assert.equal(defaultBuilt.allowed,true);
  assert.equal(defaultBuilt.mode,"theatre-of-mind");
  assert.equal(defaultBuilt.canResetBuild,false);
  assert.equal(defaultBuilt.canEditStructure,false);
  assert.equal(defaultBuilt.canEditService,false);
  assert.equal(defaultBuilt.canToggleWorkshopLock,false);
  assert.equal(defaultBuilt.originalConstructionLocked,true);
  assert.equal(defaultBuilt.reason,null);

  // Numeric Foundry role (1 = PLAYER) and ownership (3 = OWNER) work identically.
  assert.equal(effectiveWorkshopAccess({policy:"theatre-of-mind",initialized:true,encounterActive:false,role:1,ownership:3,workshopOpenFlag:false}).allowed,true);

  // Campaign-locked denies built vehicle for non-GM owner unless workshopOpenFlag is true.
  const locked=effectiveWorkshopAccess({policy:"campaign-locked",initialized:true,encounterActive:false,role:"player",ownership:"OWNER",workshopOpenFlag:false});
  assert.equal(locked.allowed,false);
  assert.equal(locked.mode,"campaign-locked");
  assert.equal(locked.originalConstructionLocked,true);
  assert.equal(locked.reason,WORKSHOP_LOCKED_CAMPAIGN);

  const unlocked=effectiveWorkshopAccess({policy:"campaign-locked",initialized:true,encounterActive:false,role:"player",ownership:"OWNER",workshopOpenFlag:true});
  assert.equal(unlocked.allowed,true);
  assert.equal(unlocked.mode,"gm-unlocked");
  assert.equal(unlocked.unlockedByFlag,true);
  assert.equal(unlocked.canResetBuild,false);
  assert.equal(unlocked.canEditService,false);
  assert.equal(unlocked.originalConstructionLocked,true);
  assert.equal(unlocked.reason,null);

  // Unbuilt draft (initialized: false) stays editable by owner between encounters under both policies.
  for(const policy of WORKSHOP_POLICIES) {
    const draft=effectiveWorkshopAccess({policy,initialized:false,encounterActive:false,role:"player",ownership:"OWNER",workshopOpenFlag:false});
    assert.equal(draft.allowed,true);
    assert.equal(draft.mode,"draft");
    assert.equal(draft.canEditStructure,true);
    assert.equal(draft.originalConstructionLocked,false);
  }

  // Non-owners cannot edit under either policy even if workshopOpenFlag is true.
  for(const ownership of ["OBSERVER","LIMITED","NONE",2,1,0,null,undefined]) {
    const denied=effectiveWorkshopAccess({policy:"theatre-of-mind",initialized:true,encounterActive:false,role:"player",ownership,workshopOpenFlag:true});
    assert.equal(denied.allowed,false);
    assert.equal(denied.mode,"no-ownership");
    assert.equal(denied.reason,WORKSHOP_REQUIRES_OWNERSHIP);
  }

  // Unknown policy string fails closed to campaign-locked.
  const unknown=effectiveWorkshopAccess({policy:"unknown-policy",initialized:true,encounterActive:false,role:"player",ownership:"OWNER",workshopOpenFlag:false});
  assert.equal(unknown.policy,"campaign-locked");
  assert.equal(unknown.allowed,false);
});

test("registerGameplay registers workshopPolicy world setting defaulting to theatre-of-mind",()=>{
  const registered=new Map();
  const prevRegister=game.settings.register;
  game.settings.register=(scope,key,config)=>{registered.set(`${scope}.${key}`,config);};
  try {
    registerGameplay();
  } finally {
    game.settings.register=prevRegister;
  }
  const setting=registered.get("ballistic-asphalt.workshopPolicy");
  assert.ok(setting,"workshopPolicy setting must be registered");
  assert.equal(setting.scope,"world");
  assert.equal(setting.config,false);
  assert.equal(setting.type,String);
  assert.equal(setting.default,"theatre-of-mind");
  assert.deepEqual(Object.keys(setting.choices),["theatre-of-mind","campaign-locked"]);
});

test("requestGmQueryReport extracts result.text for both complete and partial structured payloads without [object Object]",async()=>{
  const pilot=driver("Pat"),car=vehicle("Roadster",pilot);
  game.actors.push(pilot,car);
  game.user=owner;
  const prevChat=globalThis.ChatMessage;
  const created=[];
  globalThis.ChatMessage={
    create:async data=>{
      const message={
        id:`msg-${created.length+1}`,
        author:{id:owner.id},
        visible:true,
        isContentVisible:true,
        ...data,
        getFlag(scope,key){return this.flags?.[scope]?.[key];}
      };
      created.push(message);
      return message;
    }
  };
  try {
    gm.query=async()=>({status:"complete",text:"Saved Workshop changes for Roadster.",resultingActorVersion:"v2"});
    const completeMsg=await requestGmQueryReport("workshopSave",car.uuid,{operationId:"op1"});
    assert.equal(completeMsg.flags["ballistic-asphalt"].status,"complete");
    assert.match(completeMsg.content,/Saved Workshop changes for Roadster\./);
    assert.doesNotMatch(completeMsg.content,/\[object Object\]/);
    const completeReq={action:"workshopSave",actorUuid:car.uuid,authorId:owner.id,messageId:completeMsg.id};
    assert.deepEqual(actionReportView(completeMsg,completeReq),{status:"complete",canOpen:true});

    gm.query=async()=>({status:"partial",text:"Armor updated, but weapon install failed. Review records before retrying.",receiptId:"rcpt1"});
    const partialMsg=await requestGmQueryReport("workshopSave",car.uuid,{operationId:"op2"});
    assert.equal(partialMsg.flags["ballistic-asphalt"].status,"partial");
    assert.match(partialMsg.content,/Armor updated, but weapon install failed\. Review records before retrying\./);
    assert.doesNotMatch(partialMsg.content,/\[object Object\]/);
    const partialReq={action:"workshopSave",actorUuid:car.uuid,authorId:owner.id,messageId:partialMsg.id};
    assert.deepEqual(actionReportView(partialMsg,partialReq),{status:"partial",canOpen:true});
    assert.match(actionFeedbackText(partialReq,"partial"),/Recovery required/);

    // Partial payload missing text or containing only whitespace falls back cleanly, never [object Object].
    for(const payload of [{status:"partial"},{status:"partial",text:"   \t\n "}]) {
      gm.query=async()=>payload;
      const partialNoText=await requestGmQueryReport("installCataloguePreset",car.uuid,{operationId:"op3"});
      assert.equal(partialNoText.flags["ballistic-asphalt"].status,"partial");
      assert.doesNotMatch(partialNoText.content,/\[object Object\]/);
      assert.match(partialNoText.content,/Partial changes were saved/);
    }

    // Structured failure/blocked/unexpected statuses render refusalCard and fall back cleanly on whitespace-only text.
    const errors=[];
    ui.notifications.error=text=>errors.push(text);
    gm.query=async()=>({status:"failed",text:"Save refused by admission."});
    const failedMsg=await requestGmQueryReport("workshopSave",car.uuid,{operationId:"op4"});
    assert.equal(failedMsg.flags["ballistic-asphalt"].status,"failed");
    assert.match(failedMsg.content,/ba-card--error.*Save refused by admission\./);
    assert.equal(errors.at(-1),"Save refused by admission.");

    gm.query=async()=>({status:"failed",text:"   "});
    const blankFailedMsg=await requestGmQueryReport("workshopSave",car.uuid,{operationId:"op4b"});
    assert.equal(blankFailedMsg.flags["ballistic-asphalt"].status,"failed");
    assert.match(blankFailedMsg.content,/ba-card--error.*The request stopped\./);

    gm.query=async()=>({status:"blocked",text:"Encounter active."});
    const blockedMsg=await requestGmQueryReport("workshopSave",car.uuid,{operationId:"op5"});
    assert.equal(blockedMsg.flags["ballistic-asphalt"].status,"blocked");
    assert.match(blockedMsg.content,/ba-card--error.*Encounter active\./);

    gm.query=async()=>({status:"blocked",text:"  \n "});
    const blankBlockedMsg=await requestGmQueryReport("workshopSave",car.uuid,{operationId:"op5b"});
    assert.equal(blankBlockedMsg.flags["ballistic-asphalt"].status,"blocked");
    assert.match(blankBlockedMsg.content,/ba-card--error.*The request stopped\./);

    gm.query=async()=>({status:"complete",text:"   ",summary:"Fallback structured summary."});
    const blankCompleteSummary=await requestGmQueryReport("workshopSave",car.uuid,{operationId:"op5c"});
    assert.equal(blankCompleteSummary.flags["ballistic-asphalt"].status,"complete");
    assert.match(blankCompleteSummary.content,/Fallback structured summary\./);

    gm.query=async()=>({status:"unexpected",text:"Should fail closed"});
    const unexpectedMsg=await requestGmQueryReport("workshopSave",car.uuid,{operationId:"op6"});
    assert.equal(unexpectedMsg.flags["ballistic-asphalt"].status,"failed");
    assert.match(unexpectedMsg.content,/ba-card--error.*Unsupported query outcome/);

    // Non-string malformed statuses (null, numeric) also fail closed instead of falling through to complete.
    for(const malformedStatus of [null,500,false]) {
      gm.query=async()=>({status:malformedStatus,text:"Save failed"});
      const malformedMsg=await requestGmQueryReport("workshopSave",car.uuid,{operationId:`op-${String(malformedStatus)}`});
      assert.equal(malformedMsg.flags["ballistic-asphalt"].status,"failed",`malformed status ${String(malformedStatus)} must not report complete`);
      assert.match(malformedMsg.content,/ba-card--error.*Unsupported query outcome/);
    }
  } finally {
    globalThis.ChatMessage=prevChat;
    delete gm.query;
    game.user=gm;
  }
});

test("init registers only the four Workbench sheets and the GM awards menu, and fightEnded offers awards through GM chat",async()=>{
  class Field {constructor(options={}){this.options=options;}}
  class BaseModel {}
  class BaseApp {async render(){return this;}}
  const prevFoundry=globalThis.foundry,prevHooks=globalThis.Hooks,prevChat=globalThis.ChatMessage,prevConfig=globalThis.CONFIG;
  const hookLists={once:new Map(),on:new Map()};
  const menus=new Map(),sheets=new Map();
  const collection=name=>({registerSheet(scope,Sheet,options){
    assert.equal(scope,"ballistic-asphalt");
    assert.ok(!sheets.has(Sheet.name),`Duplicate sheet registration for ${Sheet.name}`);
    sheets.set(Sheet.name,[name,options]);
  }});
  globalThis.Hooks={
    once:(name,fn)=>{const list=hookLists.once.get(name)??[];list.push(fn);hookLists.once.set(name,list);},
    on:(name,fn)=>{const list=hookLists.on.get(name)??[];list.push(fn);hookLists.on.set(name,list);}
  };
  globalThis.foundry={
    ...prevFoundry,
    abstract:{TypeDataModel:BaseModel},
    data:{
      ...prevFoundry?.data,
      fields:{
        ...prevFoundry?.data?.fields,
        NumberField:Field,StringField:Field,SchemaField:Field,ArrayField:Field,
        BooleanField:Field,ObjectField:Field,AnyField:Field,DataField:Field
      }
    },
    applications:{
      api:{ApplicationV2:BaseApp,HandlebarsApplicationMixin:Base=>Base,DialogV2:{confirm:async()=>false}},
      sheets:{ActorSheetV2:BaseApp,ItemSheetV2:BaseApp}
    },
    documents:{
      ...prevFoundry?.documents,
      collections:{Actors:collection("Actors"),Items:collection("Items")}
    },
    utils:{...prevFoundry?.utils,escapeHTML:value=>String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}
  };
  globalThis.CONFIG={...prevConfig,Actor:{dataModels:{}},Item:{dataModels:{}}};
  game.settings.registerMenu=(scope,key,config)=>{menus.set(`${scope}.${key}`,config);};
  const gmTwo={id:"gm-2",isGM:true};
  game.users=[gm,owner,gmTwo];
  game.users.activeGM=gm;
  game.users.get=id=>[gm,owner,gmTwo].find(user=>user.id===id);
  const posted=[];
  globalThis.ChatMessage={create:async data=>{posted.push(data);return data;}};
  saved.fight={reports:[{id:"fight-42",scene:"Practice Arena",vehicles:[],people:[]}]};
  try {
    await import("../ballistic-asphalt.mjs");
    const {FightAwards}=await import("../module/sheets/fight-awards-window.mjs");
    const opened=[];
    const prevOpen=FightAwards.open;
    FightAwards.open=fightId=>{opened.push(fightId??null);return null;};
    try {
      for(const fn of hookLists.once.get("init")??[])fn();
      assert.deepEqual(sheets,new Map([
        ["VehicleBlueprintSheet",["Actors",{types:["vehicle"],makeDefault:true,label:"BA.Blueprint.Title"}]],
        ["DriverHubSheet",["Actors",{types:["driver"],makeDefault:true,label:"BA.Hub.Title"}]],
        ["WeaponSheet",["Items",{types:["weapon"],makeDefault:true,label:"BA.Item.WeaponSheet"}]],
        ["ComponentSheet",["Items",{types:["component"],makeDefault:true,label:"BA.Item.ComponentSheet"}]]
      ]));

      // Invoking the GM settings menu delegates to FightAwards.open().
      const menu=menus.get("ballistic-asphalt.fightAwards");
      assert.ok(menu,"fightAwards menu must be registered");
      assert.equal(menu.name,"View fight awards (GM)");
      assert.equal(menu.restricted,true);
      await new menu.type().render();
      assert.deepEqual(opened,[null]);
      opened.length=0;

      // fightEnded never auto-opens FightAwards under either policy, and whispers summary link only to GMs.
      const fightEndedHandlers=hookLists.on.get("ballistic-asphalt.fightEnded")??[];
      assert.equal(fightEndedHandlers.length,1);
      for(const policy of WORKSHOP_POLICIES) {
        const prevGet=game.settings.get;
        game.settings.get=(scope,key)=>key==="workshopPolicy"?policy:prevGet(scope,key);
        try {
          game.user=gm;
          fightEndedHandlers[0]("fight-42");
        } finally {
          game.settings.get=prevGet;
        }
      }
      assert.deepEqual(opened,[],"fightEnded must never auto-open FightAwards under either policy");
      assert.equal(posted.length,2);
      for(const card of posted) {
        assert.deepEqual(card.whisper,["gm","gm-2"]);
        assert.deepEqual(card.flags["ballistic-asphalt"].fightSummary,{fightId:"fight-42"});
        assert.match(card.content,/Practice Arena/);
        assert.match(card.content,/data-action="openFightAwards" data-fight-id="fight-42"/);
      }

      // Non-GM client posts nothing on fightEnded.
      game.user=owner;
      fightEndedHandlers[0]("fight-42");
      assert.equal(posted.length,2);
      assert.deepEqual(opened,[]);

      // renderChatMessageHTML requires authentic GM-authored fightSummary flag, ignores unrelated/forged messages,
      // removes the form for non-GMs, and uses the flag's fightId (not arbitrary dataset markup) on form submit.
      const renderHandlers=hookLists.on.get("renderChatMessageHTML")??[];
      assert.equal(renderHandlers.length,1);
      const gmMessage={author:gm,getFlag:(scope,key)=>scope==="ballistic-asphalt"&&key==="fightSummary"?{fightId:"fight-42"}:undefined};
      const unrelatedMessage={author:gm,getFlag:()=>undefined};
      const forgedPlayerMessage={author:owner,getFlag:(scope,key)=>scope==="ballistic-asphalt"&&key==="fightSummary"?{fightId:"forged"}:undefined};

      for(const untrusted of [unrelatedMessage,forgedPlayerMessage]) {
        const untrustedForm={remove(){throw new Error("Untrusted message form must be ignored");},addEventListener(){throw new Error("Untrusted message must not bind submit");}};
        game.user=gm;
        renderHandlers[0](untrusted,{querySelector:selector=>selector==="[data-fight-awards-form]"?untrustedForm:null});
      }

      let removed=false;
      const nonGmForm={remove(){removed=true;},addEventListener(){throw new Error("Non-GM must not bind submit");}};
      game.user=owner;
      renderHandlers[0](gmMessage,{querySelector:selector=>selector==="[data-fight-awards-form]"?nonGmForm:null});
      assert.equal(removed,true);

      let submitHandler=null;
      const gmForm={remove(){throw new Error("GM must keep form");},addEventListener(type,fn){if(type==="submit")submitHandler=fn;}};
      game.user=gm;
      renderHandlers[0](gmMessage,{querySelector:selector=>selector==="[data-fight-awards-form]"?gmForm:null});
      assert.equal(typeof submitHandler,"function");
      let prevented=false;
      submitHandler({preventDefault(){prevented=true;}});
      assert.equal(prevented,true);
      assert.deepEqual(opened,["fight-42"]);
    } finally {
      FightAwards.open=prevOpen;
    }
  } finally {
    globalThis.foundry=prevFoundry;
    globalThis.Hooks=prevHooks;
    globalThis.ChatMessage=prevChat;
    globalThis.CONFIG=prevConfig;
  }
});
