// SPDX-License-Identifier: GPL-3.0-only
// UI admission for existing consumed numeric controls, not combat eligibility.
export const ATTACK_NUMBERS={
  modifier:{label:"Additional attack modifier",blankZero:true},
  tire:{label:"Target tire number"},
  groundX:{label:"Ground X (tabletop inches)"},
  groundY:{label:"Ground Y (tabletop inches)"},
  personalModifier:{label:"Personal attack modifier",blankZero:true},
  personalTire:{label:"Personal target tire"}
};

export function attackNumberKeys(action,{targetType,hasAim=true}={}) {
  if(action==="personalAttack")return ["personalModifier",...(targetType==="tire"?["personalTire"]:[])];
  if(action!=="attack"||!hasAim)return [];
  return ["modifier",...(targetType==="ground"?["groundX","groundY"]:targetType==="tire"?["tire"]:[])];
}

export function attackNumberError(input,key,{incomplete=false}={}) {
  const field=ATTACK_NUMBERS[key];
  if(!field||!input||input.matches(":disabled"))return null;
  if(input.validity.badInput)return `${field.label}: enter a number.`;
  if(incomplete&&input.value.trim()==="")return `${field.label}: the previous entry was incomplete. Enter a number${field.blankZero?", including 0 for no modifier.":"."}`;
  if(input.value.trim()==="")return field.blankZero?null:`${field.label}: enter a value.`;
  if(!input.validity.valid)return `${field.label}: ${input.validationMessage||"enter a valid value within the displayed limits."}`;
  return null;
}
