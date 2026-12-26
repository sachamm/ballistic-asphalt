// SPDX-License-Identifier: GPL-3.0-only
// What a vehicle's size adds to a roll to hit it (Classic p. 27, "Vehicle Targets"; p. 26 for the trike's top).
// Every attack that rolls to hit a vehicle reads this one table. A new body needs only a row here: what is added
// when the firer is in its front arc, its rear arc or beside it, and `top` for the extra on a shot at its top.

const row=(front,rear,side,top=0)=>Object.freeze({front,rear,side,top});

// Sacha, 2026-12-26 (#293): the two car lines add up, so a compact from the front is -2, and pickups, campers and
// vans are cars. The racing bodies are cars too (Compendium 1990 p. 75).
const CAR=row(-1,-1,0),SMALL_CAR=row(-2,-2,-1),CYCLE=row(-3,-3,-2);

export const TARGET_SIZES=Object.freeze({
  subcompact:SMALL_CAR,compact:SMALL_CAR,
  midsize:CAR,sedan:CAR,luxury:CAR,wagon:CAR,pickup:CAR,camper:CAR,van:CAR,
  formulaOne:CAR,canAm:CAR,sprint:CAR,
  cycleLight:CYCLE,cycleMedium:CYCLE,cycleHeavy:CYCLE,
  trikeLight:row(-3,-3,-2,-2),trikeMedium:row(-2,-2,-1,-2),trikeHeavy:row(-1,-1,-1,-2),trikeXL:row(-1,-1,0,-2)
});
export const SIDECAR_SIZE=CYCLE;
// Buses (Compendium 1990 p. 29): a minibus is +1 from the side, a longer bus +2. The page gives them nothing from
// the front or rear. Kept apart from the table above, which lists the bodies the designer offers.
export const BUS_TARGET_SIZES=Object.freeze({minibus:row(0,0,1),bus30:row(0,0,2),bus40:row(0,0,2)});

// `firerArc`: the target's arc the firer is in. `side`: the facing aimed at. `targetType`: the part aimed at. The
// size counts for a shot at a part as well (the page's tire example; Sacha, 2026-12-26, for turrets and
// searchlights); only a shot at the top armor itself takes the top's extra. A body with no row adds nothing.
export function targetSizeModifier({body="",firerArc="front",side=firerArc,targetType="body"}={}) {
  const size=targetType==="sidecar"?SIDECAR_SIZE:Object.hasOwn(TARGET_SIZES,body)?TARGET_SIZES[body]:Object.hasOwn(BUS_TARGET_SIZES,body)?BUS_TARGET_SIZES[body]:null;
  if(!size)return 0;
  return (firerArc==="front"?size.front:firerArc==="rear"?size.rear:size.side)+(side==="top"&&targetType==="body"?size.top:0);
}
