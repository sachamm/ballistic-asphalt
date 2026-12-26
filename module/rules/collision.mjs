// SPDX-License-Identifier: GPL-3.0-only
import { finite, nonnegative, choice } from "./validation.mjs";

export function damageModifier(weight) {
  nonnegative(weight, "Vehicle weight");
  return weight <= 2000 ? 1/3 : weight <= 4000 ? 2/3 : weight <= 8000 ? 1 : Math.ceil((weight - 8000) / 4000) + 1;
}
export function ramDice(speed) {
  finite(speed, "Collision speed", { min: 0, max: 600 });
  if (speed === 0) return { count: 0, modifier: 0 };
  if (speed <= 5) return {count: 1,modifier: -4};
  if (speed <= 10) return {count: 1,modifier: -2};
  if (speed <= 15) return {count: 1,modifier: -1};
  return { count: Math.max(1, Math.ceil(speed / 5) - 5), modifier: 0 };
}

// Classic p. 21, exact printed vehicle factors. Columns/rows are 1/3, 2/3,
// then 1..20. Each row stores counts of 1, 3/4, 1/2, 1/4; remaining cells are 0.
// A rounded mass ratio disagrees with six printed cells, including (7, 1).
const TEMPORARY_SPEED_SEGMENTS=[
  [0,0,1,3],[0,1,2,3],[0,1,2,6],[0,3,2,10],
  [1,2,3,16],[1,3,4,14],[2,3,5,12],[2,3,6,11],
  [2,4,7,9],[3,3,9,7],[3,4,9,6],[3,5,10,4],
  [3,5,12,2],[3,6,12,1],[3,6,13,0],[4,6,12,0],
  [4,7,11,0],[4,7,11,0],[4,8,10,0],[4,8,10,0],
  [4,9,9,0],[4,10,8,0]
];
function temporarySpeedIndex(modifier) {
  if(modifier===1/3)return 0;
  if(modifier===2/3)return 1;
  if(Number.isInteger(modifier)&&modifier>=1&&modifier<=20)return modifier+1;
  throw new Error("Temporary speed requires a printed vehicle damage modifier (1/3, 2/3, or 1–20). Resolve this collision by adjudication.");
}
export function temporarySpeed(speed, ownDM, otherDM) {
  [speed, ownDM, otherDM].forEach(value => nonnegative(value, "Collision input"));
  const row=TEMPORARY_SPEED_SEGMENTS[temporarySpeedIndex(ownDM)],column=temporarySpeedIndex(otherDM);
  let end=0,multiplier=0;
  for(const [segment,count]of row.entries()) {
    end+=count;
    if(column<end){multiplier=1-segment/4;break;}
  }
  return Math.ceil(speed * multiplier / 5) * 5;
}

// spikeA/spikeB are the extra bumper-spike die each vehicle adds to the damage
// it gives (Classic p. 57); it joins the shared roll before that vehicle's DM.
export function collisionResult({ type, speedA, speedB, weightA, weightB, damageRoll = 0, ramplateA = false, ramplateB = false, spikeA = 0, spikeB = 0, opposite = false }) {
  choice(type, ["head-on", "rear-end", "t-bone", "sideswipe"], "collision type");
  [speedA, speedB, damageRoll, spikeA, spikeB].forEach(value => nonnegative(value, "Collision input"));
  const dmA = damageModifier(weightA), dmB = damageModifier(weightB);
  const speed = type === "head-on" ? speedA + speedB : type === "rear-end" ? Math.max(0, speedA - speedB) : type === "t-bone" ? speedA : Math.ceil((opposite ? speedA + speedB : Math.abs(speedA - speedB)) / 20) * 5;
  let finalA = speedA, finalB = speedB;
  // Sideswipes retain actual speeds and do not consult the temporary-speed table.
  const a = type==="sideswipe"?speedA:temporarySpeed(speedA, dmA, dmB), b = type==="sideswipe"?speedB:temporarySpeed(speedB, dmB, dmA);
  if (type === "head-on") { finalA = Math.max(0, a - b); finalB = Math.max(0, b - a); }
  if (type === "rear-end") finalA = finalB = a + b;
  if (type === "t-bone") finalA = a;
  return {
    speed, dice: ramDice(speed), dmA, dmB, speedA: finalA, speedB: finalB,
    damageA: Math.floor((damageRoll + spikeB) * dmB * (ramplateB ? 2 : 1) * (ramplateA ? 0.5 : 1)),
    damageB: Math.floor((damageRoll + spikeA) * dmA * (ramplateA ? 2 : 1) * (ramplateB ? 0.5 : 1)),
    hazardA: type === "sideswipe" ? Math.max(1, Math.ceil(speed / 10)) : Math.max(1, Math.ceil(Math.abs(finalA - speedA) / 10)),
    hazardB: type === "sideswipe" ? Math.max(1, Math.ceil(speed / 10)) : Math.max(1, Math.ceil(Math.abs(finalB - speedB) / 10))
  };
}
