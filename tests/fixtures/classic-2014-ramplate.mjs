// SPDX-License-Identifier: GPL-3.0-only
// Original bounded contact cases; physical body facing is supplied by the GM.
export const RAMPLATE_ORACLE={
  id:"classic-2014.ramplate-contact.1",profile:"classic-2014",profileVersion:1,harnessVersion:1,
  procedures:["equipment.ramplate"],
  source:{publication:"classic-2014",sha256:"6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f",pdfPages:[18,51,57,58],printedPages:[18,51,57,58]},
  review:{author:"Codex original-page pass, 2026-12-04",independentChecker:"Independent source-review agent /root/review_motion_oracle, 2026-12-04",status:"bounded-contact-cases-approved"},
  limits:"Selected ordinary upright car contact/installation cases and even whole damage only. Working status is a supplied assumption. Malformed rear-mount rejection is a fail-closed implementation policy for the front-only mounting restriction. The adjudicated physical facing is not inferred from collision type or leading travel edge. Family construction, actual contact geometry, destruction timing, fake plates, ramplate/ramplate rounding and complete collision workflows remain separate."
};
const plate={kind:"ramplate",mount:"front",location:"equipment",durability:{value:1}};
export const RAMPLATE_CONTACT_CASES=[
  {name:"no plate",side:"front",items:[],active:false},
  {name:"installed physical front",side:"front",items:[{...plate}],active:true},
  ...["rear","left","right","top","underbody"].map(side=>({name:`installed plate with ${side} contact`,side,items:[{...plate}],active:false})),
  {name:"packed spare",side:"front",items:[{...plate,location:"cargo"}],active:false},
  {name:"destroyed plate",side:"front",items:[{...plate,durability:{value:0}}],active:false},
  {name:"invalid rear mount",side:"front",items:[{...plate,mount:"rear"}],active:false},
  {name:"spare alongside installed plate",side:"front",items:[{...plate,location:"cargo"},{...plate}],active:true},
  {name:"destroyed installed plate alongside spare",side:"front",items:[{...plate,durability:{value:0}},{...plate,location:"cargo"}],active:false}
];
// Shared normal impact six, both vehicle mass modifiers one; no odd halving.
export const RAMPLATE_DAMAGE_CASES=[
  {a:false,b:false,damageA:6,damageB:6},
  {a:true,b:false,damageA:3,damageB:12},
  {a:false,b:true,damageA:12,damageB:3}
];
