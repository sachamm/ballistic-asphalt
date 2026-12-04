// SPDX-License-Identifier: GPL-3.0-only
// Original selected states and literal expected outcomes, prepared before the fix.
export const TIRE_LOSS_ORACLE={
  id:"classic-2014.paired-wheel-penalty.1",profile:"classic-2014",profileVersion:1,harnessVersion:1,
  procedure:"handling.tire-wheel-loss",
  source:{publication:"classic-2014",sha256:"6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f",pdfPages:[9,15,59],printedPages:[9,15,59]},
  review:{author:"Codex original-page review, 2026-12-04",independentChecker:"Independent motion/oracle source reviewer, 2026-12-04",status:"bounded-source-approved",scope:"All fourteen static expectations and ten single-loss transitions checked before production changes. Paired active outcomes and per-corner totals are cross-page derivations, not printed examples. Complete timing, batching, immobilization and runtime workflow are not approved."},
  contract:{
    inputs:"An ordered tire list identifying corners, remaining tire DP and separately lost wheel assemblies; working active-suspension option. A missing tire does not imply a lost wheel.",
    decisions:"No discretionary choice in this calculation. The caller establishes authoritative damage/restoration and equipment state through separate procedures.",
    randomness:"No die in the static penalty/delta. A returned hazard difficulty enters the separately conditional control procedure; it does not itself require an unconditional roll.",
    effects:"One corner penalty: ordinary whole-wheel loss three, active whole-wheel loss two, otherwise all tires lost two, otherwise zero. Add affected-corner penalties without charging both wheel and tire penalties at one corner. Active suspension's separate on-road HC bonus is excluded from this penalty calculation.",
    limits:"Selected static penalties and single-loss transitions only. Existing bare/lostWheels/immobilization counting, simultaneous/batched hazards, a wheel lost after earlier complete tire depletion, HC next-turn timing versus immediate handling status, repairs, full family eligibility and complete workflow remain separate. This does not certify preserved immobilization or batch semantics, migrate stored HC or reroll history."
  }
};
// Each tuple is [corner, remaining tire DP, whole wheel lost].
export const TIRE_STATES={
  intact:[["rear-left",9,false],["rear-left",9,false]],
  firstTire:[["rear-left",0,false],["rear-left",9,false]],
  bothTires:[["rear-left",0,false],["rear-left",0,false]],
  firstWheel:[["rear-left",0,true],["rear-left",9,false]],
  wheelAndBareMate:[["rear-left",0,true],["rear-left",0,false]],
  bothWheels:[["rear-left",0,true],["rear-left",0,true]],
  twoPartialCorners:[["rear-left",0,true],["rear-left",9,false],["rear-right",0,true],["rear-right",9,false]]
};
export const TIRE_PENALTY_CASES=[
  {state:"intact",active:false,penalty:0},{state:"firstTire",active:false,penalty:0},
  {state:"bothTires",active:false,penalty:2},{state:"firstWheel",active:false,penalty:3},
  {state:"wheelAndBareMate",active:false,penalty:3},{state:"bothWheels",active:false,penalty:3},
  {state:"twoPartialCorners",active:false,penalty:6},
  {state:"intact",active:true,penalty:0},{state:"firstTire",active:true,penalty:0},
  {state:"bothTires",active:true,penalty:2},{state:"firstWheel",active:true,penalty:2},
  {state:"wheelAndBareMate",active:true,penalty:2},{state:"bothWheels",active:true,penalty:2},
  {state:"twoPartialCorners",active:true,penalty:4}
];
export const TIRE_TRANSITION_CASES=[
  {id:"ordinary-first-tire",before:"intact",after:"firstTire",active:false,classChange:0,handlingLost:false,difficulties:[2]},
  {id:"ordinary-last-tire",before:"firstTire",after:"bothTires",active:false,classChange:-2,handlingLost:true,difficulties:[6]},
  {id:"ordinary-first-wheel",before:"intact",after:"firstWheel",active:false,classChange:-3,handlingLost:false,difficulties:[2]},
  {id:"ordinary-second-wheel",before:"firstWheel",after:"bothWheels",active:false,classChange:0,handlingLost:true,difficulties:[6]},
  {id:"ordinary-last-tire-after-wheel",before:"firstWheel",after:"wheelAndBareMate",active:false,classChange:0,handlingLost:true,difficulties:[6]},
  {id:"ordinary-no-repeat",before:"firstWheel",after:"firstWheel",active:false,classChange:0,handlingLost:false,difficulties:[]},
  {id:"active-first-tire",before:"intact",after:"firstTire",active:true,classChange:0,handlingLost:false,difficulties:[2]},
  {id:"active-first-wheel",before:"intact",after:"firstWheel",active:true,classChange:-2,handlingLost:false,difficulties:[6]},
  {id:"active-second-wheel",before:"firstWheel",after:"bothWheels",active:true,classChange:0,handlingLost:false,difficulties:[6]},
  {id:"active-no-repeat",before:"firstWheel",after:"firstWheel",active:true,classChange:0,handlingLost:false,difficulties:[]}
];
