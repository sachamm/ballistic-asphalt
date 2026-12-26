# Rules engine

Deterministic Classic rules use plain input/output data. Foundry globals and
persistence remain in module/services and module/sheets.

- movement.mjs: phase schedules, speed changes, braking and maneuver budgets.
- movement-readiness.mjs: read-side reasons and remedies for refused vehicle speed, movement, maneuver and hazard commands.
- utility-readiness.mjs: read-side reasons and remedies for refused Select feed, portable extinguisher and ignition commands.
- geometry.mjs: rectangular counters, movement, arcs, swept contact and firing rays.
- handling.mjs: reflexes, control, recovery and crash effects.
- maneuver-readiness.mjs: read-side reasons and remedies for refused Continue special maneuver, crash movement and Waive remaining movement commands.
- combat.mjs: attack modifiers, ammunition, armor, internal damage and fire.
- target-size.mjs: what each vehicle body adds to a roll to hit it, by the firer's arc (Classic p. 27); a new body needs one row.
- collision.mjs: impact speeds, damage modifiers and post-impact speed changes.
- collision-geometry.mjs: OBB/swept contact detection, impact face/type classification and conforming poses.
- collision-contact.mjs: combines GM collision choices with counter geometry, names the half of a long side a collision strikes, and tracks continuing contacts.
- run-over.mjs: a bus or truck driving over a small vehicle (Compendium 1990 p. 19).
- pedestrian-collision.mjs: a vehicle hitting a person on foot: type, speed, damage to both and accessory bonuses.
- fixed-obstacle-collision.mjs: vehicle collisions with DP-rated fixed objects (counter/Region contact, damage cap, speed and hazard).
- construction.mjs: loaded weight/cost, space, armor, power and design validation.
- hazards.mjs: road contact, trigger mechanics and cloud visibility.
- encounter-readiness.mjs: read-side reasons and remedies for refused GM Start, next-phase and End encounter commands.
- movement-order.mjs: who moves before whom in a phase, and the better reflexes' choice at equal speeds.
- phase-obligations.mjs: read-side summary of who moves next, what each participant still owes and what blocks the phase advance.
- weapon-readiness.mjs: read-side reasons and remedies for refused vehicle weapon commands.
- crew-weapon-readiness.mjs: read-side reasons and remedies for refused area-effect sweep and vehicle grenade launcher commands.
- personal-readiness.mjs: read-side reasons and remedies for refused personal fire, reload and skill-check commands.
- melee-aid-readiness.mjs: read-side reasons and remedies for refused adjacent melee and first-aid commands.
- link-readiness.mjs: read-side reasons and remedies for refused Fire link, Fire linked group and linked-deployment commands.
- jumping.mjs: ramp launch distances, landing hazards/tire checks, fall timing/damage and edge-drop outcomes.
- airborne.mjs: saved jump-flight records, flight timing, in-flight movement limits and the -2 fire modifier.
- gasoline.mjs: combustion engines, fuel tanks, engine modifications, mileage, tank leaks, fire odds and the engine fault table (Compendium 1990). Play settles tank breaches, fire and engine faults; the designer offers the engines where the publication is allowed.
- racing-slicks.mjs: racing slick tires in play (Compendium 1990 pp. 15, 54): slippery-surface difficulty, the oil hazard and double tire damage.
- funds-ledger.mjs: keyed funds ledger bookkeeping (derived balance, transaction planning, version-gated migration); not a game rule.

Source references are in docs/rules-sources.md. Tests check numerical outcomes,
boundary cases, state transitions and invalid inputs.
