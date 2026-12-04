// SPDX-License-Identifier: GPL-3.0-only
// Necessary numeric mechanics, authored from rendered Classic pp. 15, 17–18.
export const CRASH_ORACLE={id:"classic-2014.crash-numeric.1",profile:"classic-2014",profileVersion:1,harnessVersion:1,procedures:["handling.crash-classification","handling.crash-followup"],source:{publication:"classic-2014",sha256:"6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f",pdfPages:[15,17,18],printedPages:[15,17,18]},review:{author:"Codex rendered-page pass, 2026-12-03",independentChecker:"Independent Codex review agent /root/review_motion_oracle, 2026-12-03",status:"selected-numeric-outcomes-approved"},limits:"Numeric classification, speed/skill/difficulty modifier composition and named followups only. P15 supplies the turning-key 15/30-degree angle mapping. Full pose/pivot/grid implementation remains separately qualified. Geometry, loss timing, hazard interrupts, worst-result retention, roll/vault continuation and low table-2 totals need separate audit. Additional modifier samples test arithmetic, not entitlement to those modifiers."};
export const CRASH_ONE=[
  {upper:2,kind:"skid",distance:0.25,deceleration:0,tireDamage:"0",firePenalty:-3,followup:0},
  {upper:4,kind:"skid",distance:0.5,deceleration:5,tireDamage:"0",firePenalty:-6,followup:0},
  {upper:6,kind:"skid",distance:0.75,deceleration:10,tireDamage:"1",firePenalty:-6,followup:0.25,followupDeceleration:0},
  {upper:8,kind:"skid",distance:1,deceleration:20,tireDamage:"2",firePenalty:null,followup:0.5,followupDeceleration:5},
  {upper:10,kind:"spin",angle:90,deceleration:20,tireDamage:"1d6",firePenalty:null},
  {upper:12,kind:"roll",angle:90,deceleration:20,damage:"1d6",firePenalty:null,ignition:false},
  {upper:14,kind:"roll",angle:90,deceleration:20,damage:"1d6",firePenalty:null,ignition:true},
  {upper:null,kind:"vault",distance:"1d6",tireDamage:"3d6",occupantDamage:1,firePenalty:null}
];
export const CRASH_TWO=[
  {lower:1,upper:4,rearSquares:1,followup:false,firePenalty:-3},
  {lower:5,upper:8,rearSquares:2,followup:false,firePenalty:-6},
  {lower:9,upper:10,rearSquares:1,followup:true,firePenalty:null},
  {lower:11,upper:14,rearSquares:2,followup:true,firePenalty:null},
  {lower:15,upper:null,rearSquares:3,followup:true,firePenalty:null}
];
// Explicit arithmetic from p. 17's modifiers and p. 10's speed column.
// dice, speed, effective difficulty, driver skill, additional modifier, total.
export const CRASH_TOTAL_CASES=[
  [2,10,1,0,0,-3],[12,20,4,0,0,11],[7,40,3,0,0,7],
  [9,60,2,1,0,8],[8,150,6,2,0,13],[5,300,1,3,0,9],
  [6,40,3,-1,0,7],[7,40,3,0,2,9],[7,40,3,0,-2,5]
];
