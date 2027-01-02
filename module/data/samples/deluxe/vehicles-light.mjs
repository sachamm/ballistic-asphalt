// SPDX-License-Identifier: GPL-3.0-only
// Round 1 (Original / Deluxe 1985) light sample vehicles — Wave R1-2A (#865).
// 24 original designs (14 cars, 5 cycles/sidecars, 5 trikes) with dealer brochure copy.

import {INSTALLABLE_PRESETS} from "../../equipment.mjs";
import {fitMagazineHardware} from "../../../rules/purchases.mjs";

// Resolve fresh item documents before passing them to importSampleVehicle.
export function resolveLightVehicleItem(spec) {
  const base = INSTALLABLE_PRESETS[spec.preset];
  if (!base) throw new Error(`Missing INSTALLABLE_PRESETS entry "${spec.preset}"`);
  const item = structuredClone(base);
  if (spec.mount !== undefined) item.system.mount = spec.mount;
  if (spec.location !== undefined) item.system.location = spec.location;
  if (spec.quantity !== undefined) item.system.quantity = spec.quantity;
  if (spec.onSidecar !== undefined) item.system.onSidecar = spec.onSidecar;
  if (spec.armorType !== undefined) item.system.armorType = spec.armorType;
  if (spec.guardConfigured !== undefined) item.system.guardConfigured = spec.guardConfigured;
  if (spec.aimingPosition !== undefined) item.system.aimingPosition = spec.aimingPosition;
  if (spec.guardCorner !== undefined) item.system.guardCorner = spec.guardCorner;
  if (spec.guardArmor !== undefined) item.system.guardArmor = structuredClone(spec.guardArmor);
  if (spec.retractable !== undefined) item.system.retractable = spec.retractable;
  if (spec.extraMag) item.system = fitMagazineHardware(item, "magazine", "mag-1");
  return item;
}

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

function attachTokenImage(list) {
  return list.map(vehicle => ({
    ...vehicle,
    tokenImage: `systems/ballistic-asphalt/assets/samples/deluxe/tokens/vehicles/${vehicle.key}.png`
  }));
}

export const DELUXE_LIGHT_VEHICLES = deepFreeze(attachTokenImage([
  {
    "key": "v-sub-commuter-d5",
    "name": "Mesa Pocket 4",
    "family": "car",
    "division": "div5",
    "role": "commuter",
    "manufacturer": "mesa",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-sub-commuter-d5.jpg",
    "roleSummary": "Economical Division 5 subcompact commuter built for daily errands with puncture-resistant tires, rear smoke, and spare cargo room.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "subcompact",
      "chassis": "heavy",
      "suspension": "improved",
      "plant": "car1",
      "tire": "resistant",
      "armorType": "plastic",
      "wheels": 4
    },
    "armor": {
      "front": 18,
      "rear": 14,
      "left": 13,
      "right": 13,
      "top": 5,
      "underbody": 7
    },
    "items": [
      {
        "preset": "smoke",
        "mount": "rear"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "armorType": "plastic",
        "guardCorner": "rear-left",
        "guardArmor": {
          "value": 5,
          "max": 5
        }
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "armorType": "plastic",
        "guardCorner": "rear-right",
        "guardArmor": {
          "value": 5,
          "max": 5
        }
      }
    ],
    "marketing": {
      "headline": "Honest Daily Steel for Unpredictable Streets",
      "tagline": "Small footprint, honest armor, zero commuter drama.",
      "modelYear": "Series I",
      "brochureCopy": "Built in Redstone Basin for drivers who just want groceries, spare parts, and themselves home in one piece, the Mesa Pocket 4 keeps operating costs low without cutting corners on survival. Its heavy subcompact chassis and improved suspension soak up rough pavement while leaving a full open interior space and 85 lb of usable payload for daily hauling.\n\nWhen trouble pulls up behind you, the Pocket 4 does not pick a fight—it breaks contact. Seventy points of molded plastic armor, four puncture-resistant tires, rear wheel guards, and a ten-shot rear smokescreen turn a routine commute into a dependable round trip.",
      "highlights": [
        "70 points of plastic armor (18F / 14R / 13L / 13Rt / 5T / 7U) plus 5-point plastic rear wheel guards",
        "Rear 10-shot smokescreen for clean disengagements without sacrificing forward cabin visibility",
        "Heavy chassis, improved suspension (HC 2), and 4 puncture-resistant tires rated to 80 mph",
        "1 open interior space and 85 lb of usable payload for groceries, luggage, or shop parts"
      ]
    }
  },
  {
    "key": "v-sub-arena-d5",
    "name": "Foundry Rivet S",
    "family": "car",
    "division": "div5",
    "role": "arena",
    "manufacturer": "foundry",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-sub-arena-d5.jpg",
    "roleSummary": "Scrappy Division 5 subcompact arena brawler pairing HC 3 cornering, 47-point plastic armor, a nose machine gun, and rear smoke.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "subcompact",
      "chassis": "heavy",
      "suspension": "heavy",
      "plant": "car1",
      "tire": "resistant",
      "armorType": "plastic",
      "wheels": 4
    },
    "armor": {
      "front": 17,
      "rear": 8,
      "left": 8,
      "right": 8,
      "top": 3,
      "underbody": 3
    },
    "items": [
      {
        "preset": "gun",
        "mount": "front"
      },
      {
        "preset": "smoke",
        "mount": "rear"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "armorType": "plastic",
        "guardCorner": "rear-left",
        "guardArmor": {
          "value": 5,
          "max": 5
        }
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "armorType": "plastic",
        "guardCorner": "rear-right",
        "guardArmor": {
          "value": 5,
          "max": 5
        }
      }
    ],
    "marketing": {
      "headline": "Entry-Bracket Iron That Refuses to Fold",
      "tagline": "Built to take a first-heat punch and still roll home.",
      "modelYear": "Series I",
      "brochureCopy": "Foundry Motor Works stamped the Rivet S for hungry newcomers who want a real arena chassis without mortgaging their garage. Heavy suspension locks in a full Handling Class 3 so you can hug the inside wall past wider cars, while a twenty-round forward machine gun keeps pressure on any opponent who opens a flank.\n\nEvery pound on the heavy chassis earns its keep under the stadium lights. Forty-seven points of plastic armor, puncture-resistant rubber on all four corners, five-point rear wheel guards, and a ten-shot rear smokescreen let you survive a bad bounce and still roll back into the paddock under your own power.",
      "highlights": [
        "Forward-mounted machine gun (20 rounds) paired with a 10-shot rear smokescreen",
        "47 points of plastic armor (17F / 8R / 8L / 8Rt / 3T / 3U) plus 5-point rear wheel guards",
        "Heavy suspension (HC 3) and 4 puncture-resistant tires for tight inside-wall arena lines",
        "Small electric plant delivering 80 mph top speed and 5 mph/turn acceleration under the $5,000 cap"
      ]
    }
  },
  {
    "key": "v-cmp-courier-d5",
    "name": "Mesa City Post",
    "family": "car",
    "division": "div5",
    "role": "delivery",
    "manufacturer": "mesa",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-cmp-courier-d5.jpg",
    "roleSummary": "Nimble Division 5 armored parcel compact with 10 mph/turn unloaded acceleration, front micro-missiles, rear smoke, and open trunk capacity.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "compact",
      "chassis": "standard",
      "suspension": "improved",
      "plant": "car2",
      "tire": "resistant",
      "armorType": "plastic",
      "wheels": 4
    },
    "armor": {
      "front": 11,
      "rear": 8,
      "left": 8,
      "right": 8,
      "top": 3,
      "underbody": 3
    },
    "items": [
      {
        "preset": "microLauncher",
        "mount": "front"
      },
      {
        "preset": "smoke",
        "mount": "rear"
      }
    ],
    "marketing": {
      "headline": "Fast Routes, Intact Parcels, Room to Spare",
      "tagline": "Quick on the throttle, roomy in the hatch.",
      "modelYear": "Series II",
      "brochureCopy": "Built by Mesa Fabrication for district couriers and field technicians, the City Post reaches 90 mph on a medium electric plant. Acceleration is 10 mph/turn empty and 5 mph/turn once parcels weigh more than 4 lb. Two open interior spaces and 904 lb of spare load leave ample room for bonded parcels or a mechanic tool kit.\n\nWhen suburban corridors turn hostile, the City Post makes its own exit. Forty-one points of plastic armor, puncture-resistant tires, a ten-shot front micro-missile launcher, and a rear smokescreen deter ambushers and clear the lane.",
      "highlights": [
        "Medium electric plant achieving 90 mph top speed and 10 mph/turn unloaded acceleration",
        "2 open interior spaces and 904 lb of spare load margin for parcels or a stowed mechanic tool kit",
        "Forward 10-shot micro-missile launcher paired with a 10-shot rear smokescreen",
        "41 points of plastic armor (11F / 8R / 8L / 8Rt / 3T / 3U), improved suspension (HC 2), and 4 PR tires"
      ]
    }
  },
  {
    "key": "v-cmp-duel-d10",
    "name": "Foundry Quarryman",
    "family": "car",
    "division": "div10",
    "role": "arena",
    "manufacturer": "foundry",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-cmp-duel-d10.jpg",
    "roleSummary": "Agile Division 10 compact arena duelist with HC 3 cornering, 100 mph speed, computer-aimed rotary fire, and 131-point armor.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "compact",
      "chassis": "heavy",
      "suspension": "heavy",
      "plant": "car3",
      "tire": "resistant",
      "armorType": "plastic",
      "wheels": 4
    },
    "armor": {
      "front": 35,
      "rear": 24,
      "left": 26,
      "right": 26,
      "top": 10,
      "underbody": 10
    },
    "items": [
      {
        "preset": "rotary",
        "mount": "front"
      },
      {
        "preset": "extinguisher"
      },
      {
        "preset": "aimComputer",
        "aimingPosition": "driver"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "armorType": "plastic",
        "guardCorner": "rear-left",
        "guardArmor": {
          "value": 8,
          "max": 8
        }
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "armorType": "plastic",
        "guardCorner": "rear-right",
        "guardArmor": {
          "value": 8,
          "max": 8
        }
      }
    ],
    "marketing": {
      "headline": "Built to Own the Inside Apex",
      "tagline": "Hug the inside line and outlast the field.",
      "modelYear": "Series IV",
      "brochureCopy": "The Foundry Quarryman is Steel Valley's benchmark Division 10 compact duelist, engineered to carve tight corners without giving up punch. A large electric plant pushes this heavy-chassis frame to 100 mph with crisp 10 mph per turn acceleration, while heavy suspension delivers full Handling Class 3 for late-braking drifts.\n\nUp front, a twenty-round rotary machine gun guided by a targeting computer punishes any rival who drifts wide. Backed by 131 points of plastic armor, eight-point rear wheel guards, puncture-resistant tires, and an onboard fire extinguisher, the Quarryman stays in the heat until the last buzzer.",
      "highlights": [
        "Forward rotary machine gun (20 rounds) backed by a targeting computer (+1 to hit)",
        "131 points of plastic armor (35F / 24R / 26L / 26Rt / 10T / 10U) plus 8-point rear wheel guards",
        "Large electric plant and heavy suspension delivering 100 mph, 10 mph/turn unloaded and HC 3",
        "Onboard fire extinguisher and 4 puncture-resistant tires packaged cleanly under the $10,000 cap"
      ]
    }
  },
  {
    "key": "v-cmp-patrol-d10",
    "name": "Sentinel Warder C",
    "family": "car",
    "division": "div10",
    "role": "police",
    "manufacturer": "sentinel",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-cmp-patrol-d10.jpg",
    "roleSummary": "Municipal Division 10 compact patrol cruiser with 360-degree turreted machine gun, targeting computer, searchlight, and HC 3 handling.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "compact",
      "chassis": "heavy",
      "suspension": "heavy",
      "plant": "car3",
      "tire": "resistant",
      "armorType": "plastic",
      "wheels": 4
    },
    "armor": {
      "front": 35,
      "rear": 26,
      "left": 28,
      "right": 28,
      "top": 12,
      "underbody": 10
    },
    "items": [
      {
        "preset": "turret1",
        "mount": "turret"
      },
      {
        "preset": "gun",
        "mount": "turret"
      },
      {
        "preset": "searchlight"
      },
      {
        "preset": "extinguisher"
      },
      {
        "preset": "aimComputer",
        "aimingPosition": "driver"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "armorType": "plastic",
        "guardCorner": "rear-left",
        "guardArmor": {
          "value": 8,
          "max": 8
        }
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "armorType": "plastic",
        "guardCorner": "rear-right",
        "guardArmor": {
          "value": 8,
          "max": 8
        }
      }
    ],
    "marketing": {
      "headline": "Disciplined Pursuit for Tight Municipal Corridors",
      "tagline": "Precinct reliability built for tight suburban turns.",
      "modelYear": "Mark II",
      "brochureCopy": "Sentinel Fleet Systems built the Warder C for municipal precincts patrolling tight strip crossroads where larger interceptors run out of room. A large electric plant and heavy suspension deliver 100 mph top speed, 10 mph/turn acceleration, and Handling Class 3 for crisp pursuit lines.\n\nArmament stays disciplined: a one-space roof turret mounts a twenty-round machine gun guided by a targeting computer for clean tire-shot interdiction, backed by a searchlight, fire extinguisher, eight-point rear wheel guards, and 139 points of plastic armor.",
      "highlights": [
        "1-space roof turret with 20-round machine gun and targeting computer (+1 to hit) for 360-degree tracking",
        "139 points of plastic armor (35F / 26R / 28L / 28Rt / 12T / 10U) plus 8-point rear wheel guards",
        "Large electric plant and heavy suspension delivering 100 mph top speed, 10 mph/turn accel, and HC 3",
        "Dedicated searchlight, onboard fire extinguisher, and 4 puncture-resistant tires for night patrol duty"
      ]
    }
  },
  {
    "key": "v-mid-commuter-d10",
    "name": "Foundry Ridgeway-4",
    "family": "car",
    "division": "div10",
    "role": "commuter",
    "manufacturer": "foundry",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-mid-commuter-d10.jpg",
    "roleSummary": "Dependable Division 10 inter-city midsize cruiser with 100 mph highway speed, HC 3 handling, light defense, and generous cargo space.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "midsize",
      "chassis": "heavy",
      "suspension": "heavy",
      "plant": "car3",
      "tire": "resistant",
      "armorType": "plastic",
      "wheels": 4
    },
    "armor": {
      "front": 22,
      "rear": 18,
      "left": 16,
      "right": 16,
      "top": 6,
      "underbody": 6
    },
    "items": [
      {
        "preset": "gun",
        "mount": "front"
      },
      {
        "preset": "smoke",
        "mount": "rear"
      },
      {
        "preset": "extinguisher"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "armorType": "plastic",
        "guardCorner": "rear-left",
        "guardArmor": {
          "value": 6,
          "max": 6
        }
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "armorType": "plastic",
        "guardCorner": "rear-right",
        "guardArmor": {
          "value": 6,
          "max": 6
        }
      }
    ],
    "marketing": {
      "headline": "Quiet Miles Between Sanctioned Towns",
      "tagline": "Steady highway poise with room for the long trip.",
      "modelYear": "Series II",
      "brochureCopy": "For inter-city commuters and circuit regulars traveling between meets, the Foundry Ridgeway-4 delivers calm highway manners without feeling stripped down. Its heavy-chassis midsize frame and large electric plant deliver 100 mph and Handling Class 3. Three interior spaces take up to 1,285 lb. Acceleration is 10 mph/turn unloaded and 5 mph/turn with a passenger or more than 5 lb of luggage.\n\nPractical defense comes standard: 84 points of plastic armor, puncture-resistant tires, six-point rear wheel guards, a front machine gun, rear smoke, and a fire extinguisher.",
      "highlights": [
        "3 open interior spaces and 1,285 lb of spare payload capacity for passengers, luggage, or stowed tools",
        "Large electric plant and heavy suspension delivering 100 mph top speed, 10 mph/turn unloaded, and HC 3",
        "Forward 20-round machine gun, 10-shot rear smokescreen, and onboard fire extinguisher",
        "84 points of plastic armor (22F / 18R / 16L / 16Rt / 6T / 6U), 4 PR tires, and 6-point rear wheel guards"
      ]
    }
  },
  {
    "key": "v-mid-arena-d15",
    "name": "Foundry Anvil GT",
    "family": "car",
    "division": "div15",
    "role": "arena",
    "manufacturer": "foundry",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-mid-arena-d15.jpg",
    "roleSummary": "Hard-hitting Division 15 midsize arena headliner combining a front rotary gun, turreted rocket launcher, HC 3 handling, and 127-point armor.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "midsize",
      "chassis": "heavy",
      "suspension": "heavy",
      "plant": "car4",
      "tire": "resistant",
      "armorType": "plastic",
      "wheels": 4
    },
    "armor": {
      "front": 36,
      "rear": 24,
      "left": 24,
      "right": 24,
      "top": 11,
      "underbody": 8
    },
    "items": [
      {
        "preset": "rotary",
        "mount": "front"
      },
      {
        "preset": "turret2",
        "mount": "turret"
      },
      {
        "preset": "launcher",
        "mount": "turret"
      },
      {
        "preset": "extinguisher"
      },
      {
        "preset": "aimComputer",
        "aimingPosition": "driver"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "armorType": "plastic",
        "guardCorner": "rear-left",
        "guardArmor": {
          "value": 10,
          "max": 10
        }
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "armorType": "plastic",
        "guardCorner": "rear-right",
        "guardArmor": {
          "value": 10,
          "max": 10
        }
      }
    ],
    "marketing": {
      "headline": "Main-Event Armament on a Razor-Sharp Line",
      "tagline": "Heavy punches delivered from every corner of the bowl.",
      "modelYear": "Series IV",
      "brochureCopy": "Foundry Motor Works forged the Anvil GT for Division 15 main events where a single blown corner decides the purse. A super electric plant on a heavy chassis with heavy suspension delivers 100 mph top speed, 10 mph/turn acceleration, and Handling Class 3 for tight banked turns under fire.\n\nThe solo driver chooses one shot at a time. Rake the straight with the front rotary machine gun or swing the ten-shot rocket launcher through a full circle in its two-space turret. A targeting computer, 127 points of plastic armor, ten-point rear wheel guards and a fire extinguisher complete the build.",
      "highlights": [
        "Forward rotary machine gun (20 rounds) plus 2-space roof turret with 10-shot rocket launcher and targeting computer",
        "127 points of plastic armor (36F / 24R / 24L / 24Rt / 11T / 8U) plus 10-point plastic rear wheel guards",
        "Super electric plant and heavy suspension delivering 100 mph top speed, 10 mph/turn accel, and HC 3",
        "Onboard fire extinguisher and 4 puncture-resistant tires tuned for Division 15 arena endurance"
      ]
    }
  },
  {
    "key": "v-mid-pursuit-d20",
    "name": "Sentinel Pursuer M",
    "family": "car",
    "division": "div20",
    "role": "police",
    "manufacturer": "sentinel",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-mid-pursuit-d20.jpg",
    "roleSummary": "High-speed Division 20 highway patrol interceptor built for rapid closure, radar-assisted tire shots, and sustained corridor pursuit.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "midsize",
      "chassis": "heavy",
      "suspension": "heavy",
      "plant": "car4",
      "tire": "radial",
      "armorType": "plastic",
      "wheels": 4
    },
    "armor": {
      "front": 32,
      "rear": 22,
      "left": 20,
      "right": 20,
      "top": 8,
      "underbody": 6
    },
    "items": [
      {
        "preset": "turret2",
        "mount": "turret"
      },
      {
        "preset": "rotary",
        "mount": "turret"
      },
      {
        "preset": "tearGasSmoke",
        "mount": "rear"
      },
      {
        "preset": "searchlight"
      },
      {
        "preset": "extinguisher"
      },
      {
        "preset": "aimComputer",
        "aimingPosition": "driver"
      },
      {
        "preset": "radar"
      },
      {
        "preset": "spoiler"
      },
      {
        "preset": "airdam"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "front-left",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "plastic"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "front-right",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "plastic"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "rear-left",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "plastic"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "rear-right",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "plastic"
      }
    ],
    "marketing": {
      "headline": "Close the Gap Before the Exit Ramp",
      "tagline": "Calibrated for clean highway interdiction at triple digits.",
      "modelYear": "Mark III",
      "brochureCopy": "Built at Capital Depot for county patrol bureaus and highway enforcement units, the Sentinel Pursuer M pairs a heavy-chassis midsize frame with a 100 mph electric drive capable of 10 mph-per-turn acceleration. Heavy suspension, radial tires, front air dam, and rear spoiler hold Handling Class 3 through sharp lane changes even with full four-wheel armor guards.\n\nA two-space roof turret mounts a rotary machine gun backed by a targeting computer and radar to track fleeing targets in any arc, while a searchlight, rear tear-gas smokescreen, fire extinguisher, and 108 points of plastic armor keep officers in command.",
      "highlights": [
        "Two-space roof turret with rotary machine gun, targeting computer, radar, searchlight, and rear tear-gas smoke",
        "108 points of plastic armor (32 F / 22 R / 20 L / 20 Rt / 8 T / 6 U) plus four 10-pt wheel guards",
        "Heavy suspension and radial tires (HC 3), plus a front air dam and rear spoiler for maneuvers at 60 mph and up",
        "100 mph top speed and 10 mph/turn acceleration with onboard fire extinguisher"
      ]
    }
  },
  {
    "key": "v-mid-recon-d25",
    "name": "Mesa Dusthound XR",
    "family": "car",
    "division": "div25",
    "role": "offroad",
    "manufacturer": "mesa",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-mid-recon-d25.jpg",
    "roleSummary": "Long-range Division 25 off-road desert recon midsize with roof turret armament, night-vision sensors, and puncture-proof tires.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "midsize",
      "chassis": "extraHeavy",
      "suspension": "offroad",
      "plant": "car4",
      "tire": "offroadSolid",
      "armorType": "plastic",
      "wheels": 4
    },
    "armor": {
      "front": 36,
      "rear": 26,
      "left": 25,
      "right": 25,
      "top": 10,
      "underbody": 8
    },
    "items": [
      {
        "preset": "turret2",
        "mount": "turret"
      },
      {
        "preset": "gun",
        "mount": "turret"
      },
      {
        "preset": "microLauncher",
        "mount": "turret"
      },
      {
        "preset": "brushcutter",
        "mount": "front"
      },
      {
        "preset": "irSight"
      },
      {
        "preset": "radar"
      },
      {
        "preset": "aimComputer",
        "aimingPosition": "driver"
      },
      {
        "preset": "extinguisher"
      },
      {
        "preset": "spoiler"
      }
    ],
    "marketing": {
      "headline": "Fast Where the Pavement Ends",
      "tagline": "Built to read the ridge before the dust settles.",
      "modelYear": "Series IV",
      "brochureCopy": "Forged in Redstone Basin for desert trials and outback scouting, the Mesa Dusthound XR mates an extra-heavy midsize chassis to off-road suspension and four solid off-road tires. The super electric plant delivers 100 mph. Pack a field tool kit into the one free space and keep 10 mph/turn acceleration through 95 lb of extra load. From 96 to 655 lb, acceleration is 5 mph/turn.\n\nFrom the two-space roof turret, choose the machine gun for a running fight or the micro-missile launcher for a hard target. Radar, infrared sight, and a targeting computer help you pick the shot. A front brushcutter clears scrub, and 130 points of plastic armor plus a fire extinguisher shrug off badlands hazards.",
      "highlights": [
        "Two-space roof turret with independently fired machine gun and micro-missile launcher",
        "Full recon sensor suite: infrared sight, radar, and targeting computer",
        "Off-road suspension (HC 2), four solid off-road tires, front brushcutter, and rear spoiler",
        "130 points of plastic armor (36 F / 26 R / 25 L / 25 Rt / 10 T / 8 U), 100 mph, 10 mph/turn through 95 lb added, 5 up to 655 lb"
      ]
    }
  },
  {
    "key": "v-lux-exec-d20",
    "name": "Meridian Sovereign",
    "family": "car",
    "division": "div20",
    "role": "executive",
    "manufacturer": "meridian",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-lux-exec-d20.jpg",
    "roleSummary": "Discreet Division 20 armored executive luxury sedan offering two-passenger VIP comfort, concealed turret defense, and full escape counter-measures.",
    "crew": 1,
    "gunners": 0,
    "passengers": 2,
    "design": {
      "body": "luxury",
      "chassis": "extraHeavy",
      "suspension": "heavy",
      "plant": "car4",
      "tire": "radial",
      "armorType": "plastic",
      "wheels": 4
    },
    "armor": {
      "front": 44,
      "rear": 35,
      "left": 33,
      "right": 33,
      "top": 10,
      "underbody": 10
    },
    "items": [
      {
        "preset": "popup1",
        "mount": "turret"
      },
      {
        "preset": "gun",
        "mount": "turret"
      },
      {
        "preset": "smoke",
        "mount": "rear"
      },
      {
        "preset": "oil",
        "mount": "rear"
      },
      {
        "preset": "paint",
        "mount": "rear"
      },
      {
        "preset": "improvedExtinguisher"
      },
      {
        "preset": "soundSystem"
      },
      {
        "preset": "aimComputer",
        "aimingPosition": "driver"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "front-left",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "plastic"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "front-right",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "plastic"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "rear-left",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "plastic"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "rear-right",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "plastic"
      }
    ],
    "marketing": {
      "headline": "Arrive Unannounced, Depart Untouched",
      "tagline": "Coachbuilt discretion for high-value principals.",
      "modelYear": "Mark II",
      "brochureCopy": "Hand-finished at Meridian Coachbuilders in Harbor Point, the Sovereign conceals 165 points of plastic armor beneath composed luxury sedan lines. Seating a professional chauffeur and two executive passengers in a sound-insulated cabin with a full audio system, its extra-heavy chassis, heavy suspension, and radial tires deliver Handling Class 3 composure even with four 10-point wheel guards.\n\nWhen a corridor turns hostile, a flush pop-up roof turret deploys a computer-aimed machine gun while rear smoke, oil, and paint dispensers sever pursuit cleanly. An improved fire extinguisher safeguards the cabin to 100 mph.",
      "highlights": [
        "Concealed one-space pop-up turret with machine gun and targeting computer, plus rear smoke, oil, and paint",
        "165 points of plastic armor (44 F / 35 R / 33 L / 33 Rt / 10 T / 10 U) and four 10-pt wheel guards",
        "Executive interior for two VIP passengers with cabin sound system and improved fire extinguisher",
        "Extra-heavy chassis, heavy suspension, and radial tires achieving Handling Class 3 and 100 mph top speed"
      ]
    }
  },
  {
    "key": "v-lux-escort-d30",
    "name": "Meridian Consulate",
    "family": "car",
    "division": "div30",
    "role": "escort",
    "manufacturer": "meridian",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-lux-escort-d30.jpg",
    "roleSummary": "Formidable Division 30 armored diplomatic escort and broadside dueler with a turret laser, heavy quick-release hitch, and VIP seating.",
    "crew": 1,
    "gunners": 0,
    "passengers": 1,
    "design": {
      "body": "luxury",
      "chassis": "extraHeavy",
      "suspension": "heavy",
      "plant": "car4",
      "tire": "radial",
      "armorType": "plastic",
      "wheels": 4,
      "hitch": "heavy",
      "hitchRelease": "quickRelease"
    },
    "armor": {
      "front": 44,
      "rear": 34,
      "left": 33,
      "right": 33,
      "top": 11,
      "underbody": 10
    },
    "items": [
      {
        "preset": "turret2",
        "mount": "turret"
      },
      {
        "preset": "laser",
        "mount": "turret"
      },
      {
        "preset": "gun",
        "mount": "front"
      },
      {
        "preset": "smoke",
        "mount": "rear"
      },
      {
        "preset": "paint",
        "mount": "rear"
      },
      {
        "preset": "improvedExtinguisher"
      },
      {
        "preset": "precisionAimComputer",
        "aimingPosition": "driver"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "front-left",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "plastic"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "front-right",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "plastic"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "rear-left",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "plastic"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "rear-right",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "plastic"
      }
    ],
    "marketing": {
      "headline": "Diplomatic Authority in Every Arc",
      "tagline": "Armored poise designed to command the broadside.",
      "modelYear": "Mark II",
      "brochureCopy": "Engineered by Meridian Coachbuilders for high-threat diplomatic details and Division 30 broadside duels, the Consulate anchors its extra-heavy luxury frame on heavy suspension and radial tires for Handling Class 3 poise with four 10-point wheel guards. The quick-release hitch is rated for 12,000 lb. At the listed weight the plant can pull a 1,270 lb trailer. Every pound of extra cargo cuts that allowance by a pound.\n\nIts two-space roof turret houses a 3d6 laser paired with a high-resolution targeting computer for 360-degree precision, backed by a front machine gun, rear smoke and paint, improved extinguisher, one VIP seat, and 165 points of plastic armor.",
      "highlights": [
        "Two-space roof turret with 3d6 laser, front machine gun, rear smoke and paint, and high-res targeting computer",
        "165 points of plastic armor (44 F / 34 R / 33 L / 33 Rt / 11 T / 10 U) plus four 10-pt wheel guards",
        "Heavy trailer hitch (12,000 lb rating) with reusable quick-release mechanism and one VIP passenger seat",
        "Handling Class 3, 100 mph top speed, improved fire extinguisher, and four spare interior spaces"
      ]
    }
  },
  {
    "key": "v-wgn-utility-d15",
    "name": "Foundry Homestead",
    "family": "car",
    "division": "div15",
    "role": "commuter",
    "manufacturer": "foundry",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-wgn-utility-d15.jpg",
    "roleSummary": "Rugged Division 15 armored utility wagon with six free cargo spaces, standard towing hitch, solid tires, and balanced road defense.",
    "crew": 1,
    "gunners": 0,
    "passengers": 1,
    "design": {
      "body": "wagon",
      "chassis": "extraHeavy",
      "suspension": "heavy",
      "plant": "car4",
      "tire": "solid",
      "armorType": "plastic",
      "wheels": 4,
      "hitch": "standard"
    },
    "armor": {
      "front": 28,
      "rear": 20,
      "left": 19,
      "right": 19,
      "top": 8,
      "underbody": 6
    },
    "items": [
      {
        "preset": "gun",
        "mount": "front",
        "extraMag": true
      },
      {
        "preset": "smoke",
        "mount": "rear"
      },
      {
        "preset": "oil",
        "mount": "rear"
      },
      {
        "preset": "extinguisher"
      },
      {
        "preset": "aimComputer",
        "aimingPosition": "driver"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "rear-left",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "plastic"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "rear-right",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "plastic"
      }
    ],
    "marketing": {
      "headline": "Haul the Load, Hold the Highway",
      "tagline": "Steel Valley's armored workhorse for cargo and tow.",
      "modelYear": "Series III",
      "brochureCopy": "Stamped at Foundry Motor Works for regional parcel runners and working families, the Homestead combines an extra-heavy wagon chassis, heavy suspension, and puncture-proof solid tires with a 100 mph electric drive. Pack up to 1,435 lb into six free cargo spaces. The standard hitch is rated for 6,000 lb, but the plant allows 2,635 lb of trailer weight before cargo. Subtract the cargo weight from that allowance.\n\nA front machine gun with an extra magazine and targeting computer answers roadblocks, while rear oil and smoke dispensers, 100 points of plastic armor, rear 10-point wheel guards, and a fire extinguisher protect both cab and cargo.",
      "highlights": [
        "Front machine gun with extra magazine and targeting computer, plus rear oil jet and smokescreen",
        "Six open cargo spaces, 1,435 lb spare payload margin, one passenger seat, and 6,000 lb standard hitch",
        "100 points of plastic armor (28 F / 20 R / 19 L / 19 Rt / 8 T / 6 U), solid tires, and rear 10-pt wheel guards",
        "Handling Class 3, 100 mph top speed, and 10 mph/turn unloaded acceleration with fire extinguisher"
      ]
    }
  },
  {
    "key": "v-pkp-farm-d15",
    "name": "Mesa Workhand 6",
    "family": "car",
    "division": "div15",
    "role": "offroad",
    "manufacturer": "mesa",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-pkp-farm-d15.jpg",
    "roleSummary": "Six-wheel Division 15 off-road ranch and farm utility pickup with eleven open cargo spaces, heavy hitch, and solid off-road tires.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "pickup",
      "chassis": "extraHeavy",
      "suspension": "offroad",
      "plant": "car3",
      "tire": "offroadSolid",
      "armorType": "plastic",
      "wheels": 6,
      "hitch": "heavy"
    },
    "armor": {
      "front": 16,
      "rear": 10,
      "left": 9,
      "right": 9,
      "top": 4,
      "underbody": 4
    },
    "items": [
      {
        "preset": "microLauncher",
        "mount": "front"
      },
      {
        "preset": "brushcutter",
        "mount": "front"
      },
      {
        "preset": "extinguisher"
      }
    ],
    "marketing": {
      "headline": "Six Wheels of Redstone Grit",
      "tagline": "Six wheels for the last mile to the barn.",
      "modelYear": "Series III",
      "brochureCopy": "Built by Mesa Fabrication for back-country grain hauls and washboard ranch tracks, the Workhand 6 rides on an extra-heavy six-wheel chassis, full off-road suspension, and six puncture-proof solid off-road tires. Load the 11 open bed spaces or hook up a trailer. The heavy hitch is rated for 12,000 lb, but cargo and trailer together can weigh up to 1,473 lb. Handling drops from HC 2 to HC 1 above 5,500 lb on the truck itself.\n\nA welded front brushcutter parts scrub and fence-line debris, while a forward micro-missile launcher deters highway hijackers before they close. Fifty-two points of plastic armor, a cab fire extinguisher, and a 100 mph drive keep every harvest moving.",
      "highlights": [
        "Extra-heavy 6-wheel pickup chassis with off-road suspension (HC 2) and six solid off-road tires",
        "11 unobstructed open-bed cargo spaces, 1,473 lb shared cargo and trailer allowance, 12,000 lb-rated hitch",
        "Front micro-missile launcher, welded front brushcutter, and onboard cab fire extinguisher",
        "52 points of plastic armor (16 F / 10 R / 9 L / 9 Rt / 4 T / 4 U) and 100 mph top speed"
      ]
    }
  },
  {
    "key": "v-van-med-d20",
    "name": "Sentinel Mercy Van",
    "family": "car",
    "division": "div20",
    "role": "medical",
    "manufacturer": "sentinel",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-van-med-d20.jpg",
    "roleSummary": "Division 20 armored trauma-extraction ambulance van featuring side bay access, four-patient capacity, fireproof armor, and non-lethal screening.",
    "crew": 1,
    "gunners": 0,
    "passengers": 4,
    "design": {
      "body": "van",
      "chassis": "heavy",
      "suspension": "heavy",
      "plant": "car4",
      "tire": "radial",
      "armorType": "fireproof",
      "wheels": 4
    },
    "armor": {
      "front": 22,
      "rear": 15,
      "left": 15,
      "right": 15,
      "top": 7,
      "underbody": 7
    },
    "items": [
      {
        "preset": "cargoDoorRight"
      },
      {
        "preset": "smoke",
        "mount": "rear"
      },
      {
        "preset": "tearGasSmoke",
        "mount": "rear"
      },
      {
        "preset": "paint",
        "mount": "rear"
      },
      {
        "preset": "smoke",
        "mount": "left"
      },
      {
        "preset": "smoke",
        "mount": "right"
      },
      {
        "preset": "improvedExtinguisher"
      },
      {
        "preset": "searchlight"
      },
      {
        "preset": "radar"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "rear-left",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "fireproof"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "rear-right",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "fireproof"
      }
    ],
    "marketing": {
      "headline": "Into the Wreckage, Out Alive",
      "tagline": "Armored trauma extraction with zero lethal ordnance.",
      "modelYear": "Mark I",
      "brochureCopy": "Commissioned from Sentinel Fleet Systems for arena medics and highway trauma crews, the Mercy Van pairs a heavy-chassis four-wheel van with heavy suspension and radial tires to maintain Handling Class 3 stability up to 100 mph. A reinforced right-side cargo door opens straight into a spacious trauma bay configured for four patients or medics plus two free cargo spaces for triage kits.\n\nBuilt strictly for survival rather than dueling, it carries 81 points of fireproof armor, rear 10-point fireproof wheel guards, an improved fire extinguisher, radar, and a roof searchlight. Multi-facing smoke, rear tear gas, and paint spray veil every extraction.",
      "highlights": [
        "Pure non-lethal defensive suite: left, right, and rear smokescreens, rear tear-gas smoke, and paint spray",
        "81 points of fireproof plastic armor (22 F / 15 R / 15 L / 15 Rt / 7 T / 7 U) and rear 10-pt fireproof wheel guards",
        "Right-side medical cargo door, four-passenger trauma capacity, two free cargo spaces, and 211 lb spare load",
        "Radar, roof searchlight, improved fire extinguisher, Handling Class 3, and 100 mph top speed"
      ]
    }
  },
  {
    "key": "v-cyc-courier-d5",
    "name": "Cairn Dispatch 1",
    "family": "cycle",
    "division": "div5",
    "role": "delivery",
    "manufacturer": "cairn",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-cyc-courier-d5.jpg",
    "roleSummary": "Nimble Division 5 light parcel-courier cycle with quick-release trailer hitch, radial grip, and rear paint defense.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "cycleLight",
      "plant": "cycle2",
      "suspension": "heavy",
      "tire": "radial",
      "armorType": "plastic",
      "hitch": "light",
      "hitchRelease": "quickRelease"
    },
    "armor": {
      "front": 15,
      "rear": 10
    },
    "items": [
      {
        "preset": "paint",
        "mount": "rear"
      }
    ],
    "marketing": {
      "headline": "Beat the Clock, Ditch the Tail",
      "tagline": "Built for tight alleys, hard deadlines, and clean getaways.",
      "modelYear": "Mark I",
      "brochureCopy": "Built at Iron Ridge for solo urban runners, the Dispatch 1 pairs Cairn's nimble light frame with a cycle-2 electric plant and heavy suspension. Radial tires push handling to class 3 so couriers can thread crowded cross-streets at up to 100 mph without losing composure.\n\nWith no free interior space and just 5 lb to spare on the bike, parcels ride in a mini trailer. A reusable quick release lets riders drop the trailer and recover it later. When highway scavengers close in, 25 points of plastic armor and a rear paint spray buy the breathing room needed to finish the run.",
      "highlights": [
        "Cycle-2 electric plant delivering 100 mph top speed and 10 mph/turn acceleration without a trailer",
        "Heavy suspension with puncture-resistant radial tires for crisp Handling Class 3 cornering",
        "Factory light rear trailer hitch with reusable quick-release coupling for mini parcel pods",
        "25 points of plastic armor (15 front, 10 rear) paired with a 25-shot rear paint spray"
      ]
    }
  },
  {
    "key": "v-cyc-street-d5",
    "name": "Cairn Sparrow",
    "family": "cycle",
    "division": "div5",
    "role": "arena",
    "manufacturer": "cairn",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-cyc-street-d5.jpg",
    "roleSummary": "Stripped Division 5 street-racing and pit-circuit light cycle combining class 3 handling with computer-aimed micro-missiles.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "cycleLight",
      "plant": "cycle2",
      "suspension": "heavy",
      "tire": "radial",
      "armorType": "plastic"
    },
    "armor": {
      "front": 10,
      "rear": 6
    },
    "items": [
      {
        "preset": "microLauncher",
        "mount": "front"
      },
      {
        "preset": "aimComputer",
        "aimingPosition": "driver"
      }
    ],
    "marketing": {
      "headline": "Sharp Lines, Sudden Sting",
      "tagline": "Every ounce tuned for the inside apex.",
      "modelYear": "Mark II",
      "brochureCopy": "The Cairn Sparrow strips away every non-essential pound to dominate Division 5 pit circuits and midnight street sprints. Heavy suspension and radial rubber lock in Handling Class 3, letting skilled riders dive inside bulkier compacts while a cycle-2 plant pulls cleanly to 100 mph.\n\nInstead of trading slow volleys, the Sparrow strikes on the turn exit. A nose-mounted micro-missile launcher backed by a targeting computer puts ten explosive 1d6 rounds on vulnerable rear plates, while 16 points of contoured plastic armor keep the frame intact.",
      "highlights": [
        "Cycle-2 electric drive with 100 mph top speed and 10 mph/turn acceleration at 799 lb",
        "Heavy suspension and radial tires delivering razor-sharp Handling Class 3 agility",
        "Front-mounted micro-missile launcher (10 shots) guided by a built-in targeting computer",
        "Contoured 16-point plastic armor shell (10 front, 6 rear) balanced for pit-circuit duels"
      ]
    }
  },
  {
    "key": "v-cyc-scout-d10",
    "name": "Cairn Ridgeback",
    "family": "cycle",
    "division": "div10",
    "role": "offroad",
    "manufacturer": "cairn",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-cyc-scout-d10.jpg",
    "roleSummary": "Rugged Division 10 off-road medium scout cycle with solid trail tires, radar, machine gun, and tear-gas screen.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "cycleMedium",
      "plant": "cycle2",
      "suspension": "offroad",
      "tire": "offroadSolid",
      "armorType": "plastic"
    },
    "armor": {
      "front": 17,
      "rear": 12
    },
    "items": [
      {
        "preset": "gun",
        "mount": "front"
      },
      {
        "preset": "tearGasSmoke",
        "mount": "rear"
      },
      {
        "preset": "brushcutter",
        "mount": "front"
      },
      {
        "preset": "cycleBlades"
      },
      {
        "preset": "aimComputer",
        "aimingPosition": "driver"
      },
      {
        "preset": "radar"
      }
    ],
    "marketing": {
      "headline": "Where Pavement Ends, Iron Ridge Begins",
      "tagline": "High-clearance scouting built for washouts and switchbacks.",
      "modelYear": "Series IV",
      "brochureCopy": "Tested on the shale grades above Iron Ridge, the Cairn Ridgeback turns dry washes and quarry trails into private expressways. Long-travel off-road suspension and 12-DP off-road solid tires shrug off jagged rock while maintaining Handling Class 2 and a 100 mph road sprint.\n\nA forward brushcutter and cycle blades clear scrub and discourage boarders, while radar picks up exposed traffic in poor visibility. When contact is unavoidable, a computer-aimed machine gun clears the line ahead and a rear tear-gas smokescreen seals the canyon behind.",
      "highlights": [
        "Off-road suspension (HC 2) paired with puncture-proof 12-DP off-road solid cycle tires",
        "Forward machine gun with targeting computer plus rear 10-shot tear-gas smokescreen",
        "Integrated radar suite, front steel brushcutter, and close-quarters cycle blades",
        "29 points of rugged plastic armor (17 front, 12 rear) powered by a 100 mph cycle-2 plant"
      ]
    }
  },
  {
    "key": "v-cyc-sidecar-d10",
    "name": "Cairn Tandem Lt",
    "family": "cycle",
    "division": "div10",
    "role": "delivery",
    "manufacturer": "cairn",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-cyc-sidecar-d10.jpg",
    "roleSummary": "Division 10 medium cycle with right-hand light sidecar offering 2 cargo spaces, class 3 handling, and forward MG defense.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "cycleMedium",
      "plant": "cycle3",
      "suspension": "improved",
      "tire": "radial",
      "armorType": "plastic",
      "sidecar": "lightSidecar",
      "sidecarSide": "right",
      "sidecarSuspension": "improved",
      "sidecarArmorType": "plastic"
    },
    "armor": {
      "front": 24,
      "rear": 18
    },
    "sidecarArmor": {
      "front": 2,
      "rear": 1,
      "left": 0,
      "right": 1,
      "underbody": 0
    },
    "items": [
      {
        "preset": "gun",
        "mount": "front"
      },
      {
        "preset": "aimComputer",
        "aimingPosition": "driver"
      }
    ],
    "marketing": {
      "headline": "Double-Time Payload, Three-Wheel Poise",
      "tagline": "Lockbox capacity or a protected seat without sacrificing speed.",
      "modelYear": "Mark III",
      "brochureCopy": "Engineered for bonded highway messengers, the Cairn Tandem Lt pairs a medium cycle frame with a right-mounted light sidecar tuned for balanced cornering. Matched improved suspensions and three radial tires deliver Handling Class 3, while the cycle-3 electric plant sustains 100 mph cruise with crisp 10 mph/turn acceleration.\n\nThe open-top sidecar retains all 2 spaces and 150 lb of payload margin for sealed lockboxes or an escorted rider. Up front, 42 points of cycle armor and a computer-aimed machine gun keep highway toll crews back.",
      "highlights": [
        "Right-hand light sidecar with 2 open cargo spaces and 150 lb payload reserve for lockboxes or a passenger",
        "Cycle-3 electric drive pushing the full three-wheel rig to 100 mph at 10 mph/turn acceleration",
        "Matched improved cycle and sidecar suspensions with three radial tires for Handling Class 3",
        "42 points of cycle plastic armor (24 front, 18 rear), 4-point sidecar hull, and computer-aimed front MG"
      ]
    }
  },
  {
    "key": "v-cyc-heavy-d15",
    "name": "Cairn Breakwall",
    "family": "cycle",
    "division": "div15",
    "role": "escort",
    "manufacturer": "cairn",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-cyc-heavy-d15.jpg",
    "roleSummary": "Division 15 heavy escort cycle with a nose rocket launcher and a separate light laser on its fireproof-armored right sidecar.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "cycleHeavy",
      "plant": "cycle4",
      "suspension": "heavy",
      "tire": "offroadSolid",
      "armorType": "fireproof",
      "sidecar": "heavySidecar",
      "sidecarSide": "right",
      "sidecarSuspension": "improved",
      "sidecarArmorType": "fireproof"
    },
    "armor": {
      "front": 14,
      "rear": 9
    },
    "sidecarArmor": {
      "front": 8,
      "rear": 4,
      "left": 3,
      "right": 7,
      "underbody": 2
    },
    "items": [
      {
        "preset": "launcher",
        "mount": "front"
      },
      {
        "preset": "spikes",
        "mount": "rear"
      },
      {
        "preset": "lightLaser",
        "mount": "front",
        "onSidecar": true
      },
      {
        "preset": "aimComputer",
        "aimingPosition": "driver"
      },
      {
        "preset": "radar"
      },
      {
        "preset": "cycleBlades"
      }
    ],
    "marketing": {
      "headline": "Hold the Flank, Shatter the Blockade",
      "tagline": "Heavy escort ordnance built to ride ahead of the pack.",
      "modelYear": "Mark II",
      "brochureCopy": "When high-value convoys need fast flank security, the Cairn Breakwall answers with heavy-frame authority. Its cycle-4 plant drives the 1,997-pound heavy cycle and right-mounted heavy sidecar to 100 mph at 10 mph/turn acceleration, while heavy cycle suspension, improved sidecar suspension, and 12-DP off-road solid tires lock in Handling Class 3.\n\nTrack the approach on radar, then use the targeting computer to line up the nose rocket launcher or the sidecar light laser. The two fire independently. Rear spikes, cycle blades, and 47 points of fireproof armor cover the withdrawal.",
      "highlights": [
        "Independent forward rocket launcher (10 shots) and right-sidecar light laser, plus targeting computer and radar",
        "Heavy cycle suspension and improved sidecar suspension on three 12-DP off-road solid tires (HC 3)",
        "47 total points of fireproof armor (23 cycle, 24 open-top heavy sidecar) plus rear spikes and cycle blades",
        "Two free sidecar spaces hold just 16 lb in total. Add more than 3 lb to the rig and acceleration falls to 5 mph/turn."
      ]
    }
  },
  {
    "key": "v-trk-lt-d5",
    "name": "Cairn Tripod",
    "family": "trike",
    "division": "div5",
    "role": "commuter",
    "manufacturer": "cairn",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-trk-lt-d5.jpg",
    "roleSummary": "Economical Division 5 light utility trike pairing a front machine gun and brushcutter with dependable rural handling.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "trikeLight",
      "chassis": "standard",
      "reversed": false,
      "suspension": "improved",
      "plant": "cycle3",
      "tire": "resistant",
      "armorType": "plastic"
    },
    "armor": {
      "front": 12,
      "rear": 8,
      "left": 7,
      "right": 7,
      "top": 3,
      "underbody": 3
    },
    "items": [
      {
        "preset": "gun",
        "mount": "front"
      },
      {
        "preset": "smoke",
        "mount": "rear"
      },
      {
        "preset": "brushcutter",
        "mount": "front"
      }
    ],
    "marketing": {
      "headline": "Three Wheels Built for Work, Priced for Real Roads",
      "tagline": "Simple steel, clean lines, zero wasted weight.",
      "modelYear": "Mark I",
      "brochureCopy": "Built in Iron Ridge for rural commuters and ranch hands, the Cairn Tripod strips three-wheel travel to honest essentials. Its standard one-front, two-rear layout pairs improved suspension with three puncture-resistant tires, holding steady across gravel spurs, fence lines, and dry washes while leaving two interior spaces open for tools or supplies.\n\nWhen trouble blocks the county road, a forward machine gun and steel brushcutter clear the path while a rear smokescreen lets a lone driver break contact. Forty points of plastic armor and a responsive electric plant keep the Tripod firmly inside Division 5.",
      "highlights": [
        "Standard 1-front / 2-rear light trike with improved suspension (HC 1) and 3 puncture-resistant tires",
        "Forward machine gun (20 rounds), front brushcutter, and rear smokescreen (10 charges)",
        "40 points of plastic armor (12 front, 8 rear, 7 sides, 3 top/underbody) with 2 free interior spaces",
        "100 mph top speed and 10 mph/turn acceleration from a 3-class electric cycle plant"
      ]
    }
  },
  {
    "key": "v-trk-med-d10",
    "name": "Mesa Dune Dart",
    "family": "trike",
    "division": "div10",
    "role": "offroad",
    "manufacturer": "mesa",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-trk-med-d10.jpg",
    "roleSummary": "Agile Division 10 off-road desert scout trike combining off-road solid tires, roof turret fire, and ambush paint screens.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "trikeMedium",
      "chassis": "standard",
      "reversed": false,
      "suspension": "offroad",
      "plant": "cycle4",
      "tire": "offroadSolid",
      "armorType": "plastic"
    },
    "armor": {
      "front": 16,
      "rear": 12,
      "left": 10,
      "right": 10,
      "top": 6,
      "underbody": 6
    },
    "items": [
      {
        "preset": "turret1",
        "mount": "turret"
      },
      {
        "preset": "gun",
        "mount": "turret"
      },
      {
        "preset": "microLauncher",
        "mount": "front"
      },
      {
        "preset": "paint",
        "mount": "rear"
      },
      {
        "preset": "brushcutter",
        "mount": "front"
      }
    ],
    "marketing": {
      "headline": "Fast Over Caliche, Unstoppable Off the Pavement",
      "tagline": "Three solid wheels built to outrun badlands dust.",
      "modelYear": "Series I",
      "brochureCopy": "Built in Redstone Basin for badlands scouts and fast-attack outriders, the Mesa Dune Dart turns rough trails into an advantage. Its standard one-front, two-rear medium frame combines off-road suspension with three off-road solid tires, shrugging off rock and scrub while delivering crisp 10 mph/turn acceleration.\n\nA one-space roof turret mounts a 360-degree machine gun for ridge-line harassment, backed by a front micro-missile launcher, steel brushcutter, and rear paint sprayer to blind pursuing gunners. Sixty points of plastic armor keep the Dune Dart fighting long after highway cars bog down.",
      "highlights": [
        "Standard 1-front / 2-rear medium trike with off-road suspension (HC 2) and 3 off-road solid tires",
        "1-space roof turret with machine gun (20 rounds), forward micro-missile launcher (10 rounds), and front brushcutter",
        "Rear paint spray dispenser (25 shots) to blind pursuit gunners across open desert",
        "60 points of plastic armor (16 front, 12 rear, 10 sides, 6 top/underbody), 100 mph top speed, 10 mph/turn accel"
      ]
    }
  },
  {
    "key": "v-trk-rev-d15",
    "name": "Cairn Wedge R",
    "family": "trike",
    "division": "div15",
    "role": "arena",
    "manufacturer": "cairn",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-trk-rev-d15.jpg",
    "roleSummary": "Division 15 reversed arena trike. After import, the GM must assign the front rotary gun and micro-missile launcher to the weapon link.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "trikeMedium",
      "chassis": "standard",
      "reversed": true,
      "suspension": "heavy",
      "plant": "cycle5",
      "tire": "solid",
      "armorType": "plastic"
    },
    "armor": {
      "front": 20,
      "rear": 10,
      "left": 9,
      "right": 9,
      "top": 3,
      "underbody": 3
    },
    "items": [
      {
        "preset": "rotary",
        "mount": "front"
      },
      {
        "preset": "microLauncher",
        "mount": "front"
      },
      {
        "preset": "weaponLink"
      },
      {
        "preset": "ramplate",
        "mount": "front"
      },
      {
        "preset": "bodyBlades"
      },
      {
        "preset": "smoke",
        "mount": "rear"
      },
      {
        "preset": "precisionAimComputer",
        "aimingPosition": "driver"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "rear",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "plastic"
      }
    ],
    "marketing": {
      "headline": "Two Wheels Forward, Full Throttle Into the Apex",
      "tagline": "Corner like a blade. Strike like forged iron.",
      "modelYear": "Mark II",
      "brochureCopy": "Cairn's Iron Ridge racing shop flipped the three-wheeler to build the Wedge R: a reversed two-front, one-rear arena trike delivering Handling Class 3 stability on heavy suspension and three solid tires. Its wide forward track bites into late-braking drifts while a ten-point rear wheel guard shields the lone drive wheel.\n\nAfter import, the GM must add the front rotary machine gun and micro-missile launcher to the weapon link. Select either weapon for the high-resolution targeting computer. In a linked salvo, only the selected weapon gets the aiming bonus. The other fires straight ahead, unaimed. At close quarters, a welded ram plate over twenty points of nose armor, full body blades, and a rear smokescreen let bold drivers control every Division 15 turn.",
      "highlights": [
        "Reversed 2-front / 1-rear medium trike with heavy suspension (HC 3), 3 solid tires, and 10-pt rear wheel guard",
        "Linked rotary machine gun (20 rounds) and micro-missile launcher (10 rounds), one aimed per salvo",
        "Front ram plate, body blades, and rear smokescreen (10 charges) for close-quarters arena brawls",
        "54 points of plastic armor (20 front, 10 rear, 9 sides, 3 top/underbody), 100 mph top speed, 10 mph/turn accel"
      ]
    }
  },
  {
    "key": "v-trk-hvy-d20",
    "name": "Sentinel Three-Point",
    "family": "trike",
    "division": "div20",
    "role": "police",
    "manufacturer": "sentinel",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-trk-hvy-d20.jpg",
    "roleSummary": "Disciplined Division 20 heavy patrol and convoy-outrider trike fielding a turret laser, pursuit radar, and radial Handling Class 3 agility.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "trikeHeavy",
      "chassis": "standard",
      "reversed": false,
      "suspension": "heavy",
      "plant": "cycle5",
      "tire": "radial",
      "armorType": "plastic"
    },
    "armor": {
      "front": 15,
      "rear": 10,
      "left": 10,
      "right": 10,
      "top": 5,
      "underbody": 5
    },
    "items": [
      {
        "preset": "turret2",
        "mount": "turret"
      },
      {
        "preset": "laser",
        "mount": "turret"
      },
      {
        "preset": "spikes",
        "mount": "rear"
      },
      {
        "preset": "aimComputer",
        "aimingPosition": "driver"
      },
      {
        "preset": "radar"
      },
      {
        "preset": "searchlight"
      }
    ],
    "marketing": {
      "headline": "Precision Interdiction for Hostile Highway Corridors",
      "tagline": "Hold the shoulder. Own the pursuit.",
      "modelYear": "Mark II",
      "brochureCopy": "Built at Capital Depot for highway patrol units and convoy outriders, the Sentinel Three-Point packs cruiser-grade fire control into a nimble heavy-trike frame. Its standard one-front, two-rear layout pairs heavy suspension with three radial tires for Handling Class 3 lane discipline and 10 mph/turn pursuit acceleration.\n\nA two-space roof turret houses a computer-assisted laser that strips fugitive tires and rear plates from any bearing, while onboard radar and a mounted searchlight cut through night ambushes. Fifty-five points of plastic armor and a rear spike dropper complete a contract-ready Division 20 interceptor.",
      "highlights": [
        "Standard 1-front / 2-rear heavy trike with heavy suspension and 3 radial tires (HC 3)",
        "2-space roof turret with heavy-hitting 3d6 laser backed by a targeting computer",
        "Onboard pursuit radar, mounted searchlight, and rear spike dropper (10 charges)",
        "55 points of plastic armor (15 front, 10 rear/sides, 5 top/underbody), 100 mph top speed, 10 mph/turn accel"
      ]
    }
  },
  {
    "key": "v-trk-xl-d25",
    "name": "Foundry Rampart Trike",
    "family": "trike",
    "division": "div25",
    "role": "escort",
    "manufacturer": "foundry",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-trk-xl-d25.jpg",
    "roleSummary": "Heavily armored Division 25 extra-heavy reversed escort gun platform with two crew, fireproof armor, front autocannon, and turret machine gun.",
    "crew": 1,
    "gunners": 1,
    "passengers": 0,
    "design": {
      "body": "trikeXL",
      "chassis": "standard",
      "reversed": true,
      "suspension": "heavy",
      "plant": "cycle5",
      "tire": "solid",
      "armorType": "fireproof"
    },
    "armor": {
      "front": 28,
      "rear": 16,
      "left": 16,
      "right": 16,
      "top": 8,
      "underbody": 6
    },
    "items": [
      {
        "preset": "cannon",
        "mount": "front"
      },
      {
        "preset": "ramplate",
        "mount": "front"
      },
      {
        "preset": "turret1",
        "mount": "turret"
      },
      {
        "preset": "gun",
        "mount": "turret"
      },
      {
        "preset": "smoke",
        "mount": "rear"
      },
      {
        "preset": "precisionAimComputer",
        "aimingPosition": "driver"
      },
      {
        "preset": "wheelguard",
        "guardConfigured": true,
        "guardCorner": "rear",
        "guardArmor": {
          "value": 10,
          "max": 10
        },
        "armorType": "fireproof"
      }
    ],
    "marketing": {
      "headline": "A Rolling Redoubt on Three Solid Wheels",
      "tagline": "Two crew, three solid wheels, zero ground surrendered.",
      "modelYear": "Series IV",
      "brochureCopy": "Forged in Steel Valley for high-risk freight columns, the Foundry Rampart Trike turns an extra-heavy reversed frame into a two-crew escort gun platform. Its two-front, one-rear stance rides on heavy suspension and three solid tires for Handling Class 3 stability, clad in ninety points of fireproof armor with a fireproof ram plate and ten-point rear wheel guard.\n\nThe driver uses a dedicated high-resolution targeting computer to line up the nose autocannon. The gunner covers the flanks manually from a one-space machine-gun turret. A rear smokescreen and relentless Division 25 ordnance keep every convoy moving.",
      "highlights": [
        "Reversed 2-front / 1-rear XL trike with heavy suspension (HC 3), 3 solid tires, and 10-pt fireproof rear wheel guard",
        "Driver with high-resolution targeting computer and front autocannon (10 rounds), gunner with turret machine gun (20 rounds)",
        "90 points of fireproof plastic armor (28 front, 16 rear/sides, 8 top, 6 underbody) plus fireproof front ram plate",
        "Rear smokescreen (10 charges), 100 mph top speed, and 5 mph/turn acceleration under full escort load"
      ]
    }
  }
]));

export const DELUXE_LIGHT_VEHICLE_BY_KEY = Object.freeze(
  Object.fromEntries(DELUXE_LIGHT_VEHICLES.map(vehicle => [vehicle.key, vehicle]))
);
