// SPDX-License-Identifier: GPL-3.0-only
// The sheet's jump angle field. Blank means "use the ramp marker" (takeoff)
// or "not given" (landing). A number field holding text it cannot parse
// reports an empty value with validity.badInput set; that is sent as NaN so
// the command refuses it, never mistaken for a blank field.
export function jumpAngleValue(input) {
  if(input?.validity?.badInput)return Number.NaN;
  const text=String(input?.value??"").trim();
  return text===""?undefined:Number(text);
}
