// SPDX-License-Identifier: GPL-3.0-only
// Presentation of the shared planner's result; this does not calculate a move.
export const MOVEMENT_PREVIEW_EMPTY="Choose movement, then select Preview movement to check it without moving.";
const number=value=>String(Number(value.toFixed(3)));
export function movementPreviewText(feedback) {
  if(!feedback)return MOVEMENT_PREVIEW_EMPTY;
  if(feedback.status==="pending")return "Checking movement. No movement committed.";
  if(feedback.status==="rejected")return `Movement unavailable: ${feedback.message}`;
  if(["invalidated","cleared"].includes(feedback.status))return feedback.message;
  if(feedback.status!=="ready")return MOVEMENT_PREVIEW_EMPTY;
  const {pose,difficulty,spent,allowance,pedestrians=[],hazards=[]}=feedback;
  // The canvas marks each hazard with a pin; the same list is read out here with its position.
  const fields=hazards.filter(hazard=>hazard.kind==="field").map(hazard=>hazard.name),pins=hazards.filter(hazard=>[hazard.x,hazard.y].every(Number.isFinite)).map(hazard=>`${hazard.name} at X ${number(hazard.x)}, Y ${number(hazard.y)}`);
  if(![pose?.x,pose?.y,pose?.rotation,difficulty,spent,allowance].every(Number.isFinite))return "Movement preview is unavailable. Preview again.";
  return `Preview available. Center X ${number(pose.x)}, Y ${number(pose.y)} inches; facing ${number(pose.rotation)} degrees. Difficulty D${number(difficulty)}. Phase movement used if committed: ${number(spent)} of ${number(allowance)} inches.${pedestrians.length?` This path hits ${pedestrians.join(", ")}, on foot.`:""}${fields.length?` This path crosses ${fields.join(", ")}.`:""}${pins.length?` Marked on the canvas: ${pins.join("; ")}.`:""} No movement committed.`;
}
