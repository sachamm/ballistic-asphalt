// SPDX-License-Identifier: GPL-3.0-only
// Original bounded randomness contract for newly queued plain skids.
export const SKID_DIRECTION_ORACLE={
  id:"classic-2014.plain-skid-direction.1",profile:"classic-2014",profileVersion:1,harnessVersion:1,
  procedures:["handling.crash-classification","handling.crash-followup"],
  source:{publication:"classic-2014",sha256:"6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f",pdfPages:[10,12,17],printedPages:[10,12,17]},
  initial:{speed:90,handling:-6,difficulty:1,driverSkill:0,table:1,crashSpeedModifier:2,controlOutcome:"automatic-loss",maneuver:{kind:"bend",distance:1,angle:15}},
  review:{author:"Codex original-page pass, 2026-12-04",independentChecker:"Independent source-review agent /root/review_motion_oracle, 2026-12-04",status:"bounded-plain-skid-selector-approved"},
  limits:"Selected plain table-one skid classifications only. Prior travel path determines their motion; no direction selector is used. Formula lists cover queue classification, not physical continuation/tire effects. Field omission is an implementation representation. Geometry, timing, crash triggers, other crash kinds and inherited/random direction entitlement remain separate. Retained historical queues keep their serialized fields; a newly selected replacement uses its new format."
};
// At these inputs the speed and difficulty contributions cancel: total = 2d6.
export const PLAIN_SKID_CASES=[
  {label:"trivial",dice:[1,1],total:2,distance:0.25,queueFormulas:["2d6"]},
  {label:"minor",dice:[2,2],total:4,distance:0.5,queueFormulas:["2d6"]},
  {label:"moderate",dice:[3,3],total:6,distance:0.75,queueFormulas:["2d6"]},
  {label:"severe",dice:[4,4],total:8,distance:1,queueFormulas:["2d6"]}
];
