// SPDX-License-Identifier: GPL-3.0-only
// The sheet's jump angle field. Blank means "use the ramp marker" (takeoff)
// or "not given" (landing). A number field holding text it cannot parse
// reports an empty value with validity.badInput set. That is sent as a
// string the command refuses (it survives the JSON command transport, where
// NaN would become null and read as blank), never mistaken for a blank field.
export const UNREADABLE_ANGLE="unreadable";
export function jumpAngleValue(input) {
  if(input?.validity?.badInput)return UNREADABLE_ANGLE;
  const text=String(input?.value??"").trim();
  return text===""?undefined:Number(text);
}
