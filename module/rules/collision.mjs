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

// Classic p. 21: nearest-quarter approximation of the opposing damage-modifier ratio.
export function temporarySpeed(speed, ownDM, otherDM) {
  [speed, ownDM, otherDM].forEach(value => nonnegative(value, "Collision input"));
  if (!ownDM || !otherDM) throw new Error("Damage modifiers must be positive.");
  const multiplier = Math.round(4 * ownDM / (ownDM + otherDM)) / 4;
  return Math.ceil(speed * multiplier / 5) * 5;
}

export function collisionResult({ type, speedA, speedB, weightA, weightB, damageRoll = 0, ramplateA = false, ramplateB = false, opposite = false }) {
  choice(type, ["head-on", "rear-end", "t-bone", "sideswipe"], "collision type");
  [speedA, speedB, damageRoll].forEach(value => nonnegative(value, "Collision input"));
  const dmA = damageModifier(weightA), dmB = damageModifier(weightB);
  const speed = type === "head-on" ? speedA + speedB : type === "rear-end" ? Math.max(0, speedA - speedB) : type === "t-bone" ? speedA : Math.ceil((opposite ? speedA + speedB : Math.abs(speedA - speedB)) / 20) * 5;
  let finalA = speedA, finalB = speedB;
  const a = temporarySpeed(speedA, dmA, dmB), b = temporarySpeed(speedB, dmB, dmA);
  if (type === "head-on") { finalA = Math.max(0, a - b); finalB = Math.max(0, b - a); }
  if (type === "rear-end") finalA = finalB = a + b;
  if (type === "t-bone") finalA = a;
  return {
    speed, dice: ramDice(speed), dmA, dmB, speedA: finalA, speedB: finalB,
    damageA: Math.floor(damageRoll * dmB * (ramplateB ? 2 : 1) * (ramplateA ? 0.5 : 1)),
    damageB: Math.floor(damageRoll * dmA * (ramplateA ? 2 : 1) * (ramplateB ? 0.5 : 1)),
    hazardA: type === "sideswipe" ? Math.max(1, Math.ceil(speed / 10)) : Math.max(1, Math.ceil(Math.abs(finalA - speedA) / 10)),
    hazardB: type === "sideswipe" ? Math.max(1, Math.ceil(speed / 10)) : Math.max(1, Math.ceil(Math.abs(finalB - speedB) / 10))
  };
}
