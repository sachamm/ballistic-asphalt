// SPDX-License-Identifier: GPL-3.0-only
// UI admission for existing consumed numeric controls, not combat eligibility.
export const PERSONAL_INJURY_DEFAULT="ordinary";
export const PERSONAL_INJURY_KINDS=Object.freeze([
  {value:"ordinary",label:"Ordinary injury"},
  {value:"impact",label:"Fall / collision"},
  {value:"environmentalFire",label:"One turn of oil / building fire"},
  {value:"vehicleFire",label:"One turn of vehicle fire"},
  {value:"flamethrower",label:"Flame-weapon hit"}
].map(Object.freeze));
export function personalInjuryKindView(value=PERSONAL_INJURY_DEFAULT){
  const chosen=PERSONAL_INJURY_KINDS.find(option=>option.value===value);
  return {options:[...(chosen?[]:[{value:"",label:"Choose an injury kind",selected:true}]),...PERSONAL_INJURY_KINDS.map(option=>({...option,selected:option===chosen}))],summary:chosen?`Selected injury kind: ${chosen.label}`:"Choose an injury kind."};
}
export const ATTACK_NUMBERS={
  modifier:{label:"Additional attack modifier",blankZero:true},
  tire:{label:"Target tire number"},
  searchlightNumber:{label:"Target searchlight number"},
  groundX:{label:"Ground X (tabletop inches)"},
  groundY:{label:"Ground Y (tabletop inches)"},
  personalModifier:{label:"Personal attack modifier",blankZero:true},
  personalTire:{label:"Personal target tire"},
  personalSearchlight:{label:"Personal target searchlight number"},
  grenadeX:{label:"Grenade target X (tabletop inches)"},
  grenadeY:{label:"Grenade target Y (tabletop inches)"},
  throwOffset:{label:"Throw target height (feet)",blankZero:true},
  grenadeModifier:{label:"Grenade modifier",blankZero:true},
  grenadeDelay:{label:"Grenade timer (seconds)"},
  difficulty:{label:"Hazard difficulty"},
  injuryAmount:{label:"Incoming damage before protection"},
  pedestrianSpeed:{label:"Running speed (mph)"},
  exitSquareX:{label:"Exit square X (tabletop inches)"},
  exitSquareY:{label:"Exit square Y (tabletop inches)"}
};

const GROUPS={attack:["modifier","tire","searchlightNumber","groundX","groundY"],areaSweep:["modifier"],fireGrenadeLauncher:["groundX","groundY","modifier","grenadeDelay"],personalAttack:["personalModifier","personalTire","personalSearchlight"],fireTripod:["personalModifier","personalTire"],operateSearchlight:["modifier"],throwGrenade:["grenadeX","grenadeY","throwOffset","grenadeModifier"],throwOutGrenade:["grenadeX","grenadeY","throwOffset","grenadeModifier"],pickUpGrenade:["grenadeX","grenadeY","throwOffset","grenadeModifier"],firePersonalGrenadeLauncher:["grenadeX","grenadeY","grenadeModifier","grenadeDelay"],setGrenadeTimer:["grenadeDelay"],hazard:["difficulty"],injurePerson:["injuryAmount"],pedestrianPace:["pedestrianSpeed"],disembark:["exitSquareX","exitSquareY"],jumpFromVehicle:["exitSquareX","exitSquareY"]};
export function attackNumberGroup(action) {return [...(GROUPS[action]??[])];}

export function attackNumberKeys(action,{targetType,hasAim=true,pace,exitAutomatic=false,fuse}={}) {
  // An impact-fused launcher round ignores the timer, so its input is not validated.
  if(["firePersonalGrenadeLauncher","fireGrenadeLauncher"].includes(action)&&fuse==="impact")return attackNumberGroup(action).filter(key=>key!=="grenadeDelay");
  if(action==="pedestrianPace")return pace==="run"?["pedestrianSpeed"]:[];
  if(action==="disembark"||action==="jumpFromVehicle")return exitAutomatic?[]:attackNumberGroup(action);
  if(["throwGrenade","throwOutGrenade","pickUpGrenade","firePersonalGrenadeLauncher","setGrenadeTimer","hazard","injurePerson","operateSearchlight","areaSweep","fireGrenadeLauncher"].includes(action))return attackNumberGroup(action);
  if(["personalAttack","fireTripod"].includes(action)&&["ground","building","lamppost"].includes(targetType))return ["personalModifier","grenadeX","grenadeY"];
  if(action==="fireTripod")return ["personalModifier",...(targetType==="tire"?["personalTire"]:[])];
  if(action==="personalAttack")return ["personalModifier",...(targetType==="tire"?["personalTire"]:targetType==="searchlight"?["personalSearchlight"]:[])];
  if(action!=="attack"||!hasAim)return [];
  return ["modifier",...(["ground","building","lamppost"].includes(targetType)?["groundX","groundY"]:targetType==="tire"?["tire"]:targetType==="searchlight"?["searchlightNumber"]:[])];
}

export function grenadeActionLabels(items) {
  const grenades=items.filter(item=>item.system.kind==="personalGrenade").map(item=>({id:item.id,name:String(item.name??"").replace(/\s+/g," ").trim()||"Unnamed grenade"})),totals=new Map(),seen=new Map();
  for(const item of grenades)totals.set(item.name,(totals.get(item.name)??0)+1);
  return new Map(grenades.map(item=>{const index=(seen.get(item.name)??0)+1;seen.set(item.name,index);const ordinal=totals.get(item.name)>1?`Grenade ${index} of ${totals.get(item.name)}`:"";return [item.id,{ordinal,label:ordinal?`${item.name} · ${ordinal}`:item.name}];}));
}

// `grenadeDelayMin` is the edition's shortest delay in seconds: 0 in Deluxe, 1 in Classic. A control drawn for the other
// edition is held to the one in force.
export function attackNumberError(input,key,{incomplete=false,grenadeDelayMin}={}) {
  const field=ATTACK_NUMBERS[key];
  if(!field||!input||input.matches(":disabled"))return null;
  if(input.validity.badInput)return `${field.label}: enter a number.`;
  if(incomplete&&input.value.trim()==="")return `${field.label}: the previous entry was incomplete. Enter a number${field.blankZero?", including 0 for no modifier.":"."}`;
  if(input.value.trim()==="")return field.blankZero?null:`${field.label}: enter a value.`;
  if(!input.validity.valid)return `${field.label}: ${input.validationMessage||"enter a valid value within the displayed limits."}`;
  if(key==="grenadeDelay"&&grenadeDelayMin!==undefined&&Number(input.value)<grenadeDelayMin)return `${field.label}: enter ${grenadeDelayMin} or more.`;
  return null;
}
