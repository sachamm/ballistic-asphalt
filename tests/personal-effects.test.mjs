// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {concussionEffects,flashEffects,irritantEffects,addPersonalEffects,tickPersonalEffects,personalImpairment,controlsAvailable,conscious} from "../module/rules/personal-effects.mjs";
test("concussion preserves unconscious time, later stun time and the distinct cover modifiers",()=>{
  assert.equal(concussionEffects(1).unconscious,3000);assert.equal(concussionEffects(2).unconscious,3000);
  assert.equal(concussionEffects(3).unconscious,300);assert.equal(concussionEffects(3).stunned,900);
  assert.equal(concussionEffects(4).unconscious,50);assert.equal(concussionEffects(4).stunned,650);
  assert.equal(concussionEffects(5).stunned,150);assert.equal(concussionEffects(6).stunned,50);
  assert.equal(concussionEffects(1,"solid").stunned,50);assert.equal(concussionEffects(2,"solid").stunned,0);
  assert.equal(concussionEffects(1,"opening").unconscious,50);assert.equal(concussionEffects(1,"intactVehicle").unconscious,0);
});
test("flash affects night only, doubles worn-optic exposure and preserves a full post-turn interval",()=>{
  assert.equal(flashEffects().blind,0);assert.equal(flashEffects({night:true}).blind,5);assert.equal(flashEffects({night:true,goggles:true}).blind,10);
  const exposed=addPersonalEffects({},flashEffects({night:true}),{phaseOffset:1});assert.equal(tickPersonalEffects(exposed).blind,5);assert.equal(tickPersonalEffects(exposed,6).blind,0);
});
test("gas results keep separate expiry clocks and mild exposure ends after the current and three further turns",()=>{
  assert.equal(irritantEffects(1).unconscious,1500);assert.equal(irritantEffects(2).gasSevere,300);assert.equal(irritantEffects(4).gasSevere,300);assert.equal(irritantEffects(5,{phase:3}).gasMild,18);assert.equal(irritantEffects(6,{protectedFromGas:true}).gasMild,0);
  const severe=addPersonalEffects(irritantEffects(3),irritantEffects(6));const system={health:{value:3},personalEffects:severe};assert.equal(personalImpairment(system).penalty,-6);assert.equal(personalImpairment(system).crawlOnly,true);assert.equal(controlsAvailable(system),true);
  system.personalEffects=addPersonalEffects(severe,concussionEffects(4));assert.equal(conscious(system),false);assert.equal(controlsAvailable(system),false);
  system.personalEffects=tickPersonalEffects(system.personalEffects,50);assert.equal(conscious(system),true);assert.equal(controlsAvailable(system),false);assert.equal(personalImpairment(system).penalty,-6);
});
