// SPDX-License-Identifier: GPL-3.0-only
// Slice 0C tests for Workshop theatre-of-mind default, effectiveWorkshopAccess, structured complete/partial GM query
// reporting, and FightAwards non-auto-open behavior (#841, spec §§1.2, 3.2, 4.3, 7.5).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resetGameplay,driver,vehicle,gm,owner} from "./support/gameplay-fixture.mjs";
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
  assert.equal(setting.config,true);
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

    // Partial payload missing text falls back to a clear recovery message, never [object Object].
    gm.query=async()=>({status:"partial"});
    const partialNoText=await requestGmQueryReport("installCataloguePreset",car.uuid,{operationId:"op3"});
    assert.equal(partialNoText.flags["ballistic-asphalt"].status,"partial");
    assert.doesNotMatch(partialNoText.content,/\[object Object\]/);
    assert.match(partialNoText.content,/Partial changes were saved/);
  } finally {
    globalThis.ChatMessage=prevChat;
    delete gm.query;
    game.user=gm;
  }
});

test("ballistic-asphalt.mjs never auto-opens FightAwards on fightEnded and registers the GM menu entry",()=>{
  const entry=readFileSync(new URL("../ballistic-asphalt.mjs",import.meta.url),"utf8");
  const fightEndedMatch=/Hooks\.on\(`\$\{SYSTEM_ID\}\.fightEnded`,[\s\S]*?\n\}\);/.exec(entry);
  assert.ok(fightEndedMatch,"fightEnded hook must be registered");
  assert.doesNotMatch(fightEndedMatch[0],/FightAwards\.open\(/,"fightEnded must never auto-open FightAwards");
  assert.match(fightEndedMatch[0],/fightSummaryCard\(/,"fightEnded must build a non-intrusive Chat summary link via chat-cards.mjs");
  assert.match(entry,/game\.settings\.registerMenu\(SYSTEM_ID,"fightAwards",\{[^}]*name:"View fight awards \(GM\)"[^}]*restricted:true/);
});
