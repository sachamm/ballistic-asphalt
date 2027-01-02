// SPDX-License-Identifier: GPL-3.0-only
// Round 1 (Original / Deluxe 1985) tractors and 40-foot trailers — Wave R1-2B (#894).

export const HEAVY_RIGS = [
  {
    "key": "v-trc-cab-d40",
    "name": "Crossroads Draught Cab",
    "family": "tractor",
    "division": "div40",
    "role": "freight",
    "manufacturer": "crossroads",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-trc-cab-d40.jpg",
    "roleSummary": "Single-driver freight cabover for short contracts, with a forward machine gun and enough pulling power for a loaded recovery flatbed.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "tractorCabover",
      "chassis": "standard",
      "suspension": "heavy",
      "tire": "resistant",
      "armorType": "plastic",
      "wheels": 10,
      "plant": "truckRegular"
    },
    "armor": {
      "front": 36,
      "rear": 13,
      "left": 23,
      "right": 23,
      "top": 10,
      "underbody": 15
    },
    "items": [
      {
        "preset": "gun",
        "mount": "front"
      },
      {
        "preset": "aimComputer",
        "aimingPosition": "driver"
      },
      {
        "preset": "extinguisher"
      }
    ],
    "marketing": {
      "headline": "Two Loads Before Lunch",
      "tagline": "Drop the timber. Go back for the mill.",
      "modelYear": "Series I",
      "brochureCopy": "The first call out of Iron Mesa is usually for lumber. The second might be for the loader that put it on the truck. Crossroads builds the Draught Cab for the owner who wants to say yes to both jobs.\n\nPut a Deck-40 on the fifth wheel and the pair weighs 15,420 lb before freight. That leaves 24,580 lb on the plant rating. The driver can cover the road ahead with a computer-assisted machine gun. For the return trip with a valuable load, book an escort to watch the open deck.",
      "highlights": [
        "40,000 lb combined weight rating with the Regular truck plant",
        "120 points of plastic armor, including 36 across the nose",
        "Forward machine gun with 20 rounds and a driver targeting computer",
        "Ten puncture-resistant truck tires and a cab fire extinguisher"
      ]
    }
  },
  {
    "key": "v-trc-long-d60",
    "name": "Crossroads Linehaul 60",
    "family": "tractor",
    "division": "div60",
    "role": "freight",
    "manufacturer": "crossroads",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-trc-long-d60.jpg",
    "roleSummary": "Longnose sleeper for two-person convoy duty, with a forward rocket launcher, roof gun and portable shop case for roadside repairs.",
    "crew": 1,
    "gunners": 1,
    "passengers": 0,
    "design": {
      "body": "tractorSleeperLongnose",
      "chassis": "standard",
      "suspension": "heavy",
      "tire": "resistant",
      "armorType": "plastic",
      "wheels": 10,
      "plant": "truckLarge",
      "sleeperAreas": 1
    },
    "armor": {
      "front": 50,
      "rear": 20,
      "left": 35,
      "right": 35,
      "top": 15,
      "underbody": 20
    },
    "items": [
      {
        "preset": "launcher",
        "mount": "front"
      },
      {
        "preset": "turret2",
        "mount": "turret"
      },
      {
        "preset": "rotary",
        "mount": "turret"
      },
      {
        "preset": "aimComputer",
        "aimingPosition": "driver"
      },
      {
        "preset": "improvedExtinguisher"
      },
      {
        "preset": "portableShopCase"
      }
    ],
    "marketing": {
      "headline": "The Night Shift Starts at Milepost Junction",
      "tagline": "Take the bunk and the tools with you.",
      "modelYear": "Series II",
      "brochureCopy": "Ask a freight boss what a loose fitting costs. At the yard it costs a few minutes. A hundred miles down the line it can cost a delivery bonus. The Linehaul 60 packs one portable shop case in the sleeper cab. That gives you a 25% chance of finding the part you need.\n\nOn the Capital Depot run, put a gunner on the roof rotary and leave the driver the forward launcher. Couple a Citadel-40 and its rear smoke unit can cover a withdrawal. Even with both crews aboard, the pair leaves 35,065 lb on the plant rating for the manifest.",
      "highlights": [
        "Large truck plant rated for 60,000 lb of combined weight",
        "One sleeper area, a driver station and a separate gunner station",
        "Ten forward rockets and a 20-round rotary machine gun in a two-space turret",
        "175 points of plastic armor and an improved fire extinguisher"
      ]
    }
  },
  {
    "key": "v-trc-mil-d80",
    "name": "Sentinel Garrison Tractor",
    "family": "tractor",
    "division": "div80",
    "role": "military",
    "manufacturer": "sentinel",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-trc-mil-d80.jpg",
    "roleSummary": "Military sleeper cabover for hazardous freight, pairing a turret autocannon with a driver-aimed machine gun and fireproof armor.",
    "crew": 1,
    "gunners": 1,
    "passengers": 0,
    "design": {
      "body": "tractorSleeperCabover",
      "chassis": "heavy",
      "suspension": "heavy",
      "tire": "resistant",
      "armorType": "fireproof",
      "wheels": 10,
      "plant": "truckLarge",
      "sleeperAreas": 1
    },
    "armor": {
      "front": 58,
      "rear": 20,
      "left": 38,
      "right": 38,
      "top": 18,
      "underbody": 24
    },
    "items": [
      {
        "preset": "gun",
        "mount": "front"
      },
      {
        "preset": "turret3",
        "mount": "turret"
      },
      {
        "preset": "cannon",
        "mount": "turret"
      },
      {
        "preset": "precisionAimComputer",
        "aimingPosition": "driver"
      },
      {
        "preset": "improvedExtinguisher"
      }
    ],
    "marketing": {
      "headline": "First Through the Checkpoint",
      "tagline": "Keep the convoy in the mirrors.",
      "modelYear": "Mark I",
      "brochureCopy": "The gates at Fort Redoubt open one lane at a time. That leaves the lead cab in the clear while the rest of the column threads the concrete. Sentinel gives the Garrison Tractor a high-resolution targeting computer at the wheel and a separate gunner to watch the approaches.\n\nPut the forward machine gun on the lane ahead and let the roof autocannon follow movement along the wall. For fuel duty, the Garrison and a Refinery-40 weigh 28,750 lb together before loading. Both carry fireproof armor, right down to the panels facing the pavement.",
      "highlights": [
        "Heavy chassis with a 13,200 lb cab limit and one sleeper area. All 24 spaces are occupied, so stow personal tool kits separately.",
        "196 points of fireproof plastic armor, including 58 up front",
        "10-round turret autocannon and a fixed forward machine gun with 20 rounds",
        "Large truck plant with 31,250 lb of rating left when coupled to an empty Refinery-40"
      ]
    }
  },
  {
    "key": "v-semi-flat-d30",
    "name": "Crossroads Deck-40",
    "family": "semiTrailer",
    "division": "div30",
    "role": "freight",
    "manufacturer": "crossroads",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-semi-flat-d30.jpg",
    "roleSummary": "Open forty-foot recovery semi with wheel ramps and an unobstructed deck for rolling stock, industrial machinery and salvaged hulls.",
    "crew": 0,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "semiFlatbed",
      "chassis": "standard",
      "suspension": "heavy",
      "tire": "solid",
      "armorType": "fireproof",
      "wheels": 8,
      "kingpin": "standard",
      "wheelRamps": true,
      "trailerFrontWheels": 0
    },
    "armor": {
      "underbody": 60,
      "underbodyBack": 70
    },
    "items": [],
    "marketing": {
      "headline": "Bring Home the Whole Machine",
      "tagline": "Roll it on at the quarry. Roll it off at the shop.",
      "modelYear": "Series III",
      "brochureCopy": "A dead power plant can strand a hauler at the quarry for weeks. Bring a tow crew and a Crossroads Deck-40. The crew can line the wheels up with the ramps and pull the wreck aboard. Fifty open spaces leave room for the parts that came off on the way down.\n\nWe put the armor below the load and kept the deck clear of gun boxes. Eight solid tires carry the back end. Send a tractor with a roof gun or bring a chase car along, because this flatbed leaves every shot to the escort.",
      "highlights": [
        "50 open spaces with wheel ramps included in the 5,740 lb empty weight",
        "Fireproof underbody armor with 60 points forward and 70 aft",
        "Eight solid truck tires on the rear bogie and a standard kingpin",
        "Unarmed deck with no crew requirement or weapon box"
      ]
    }
  },
  {
    "key": "v-semi-van-d60",
    "name": "Crossroads Citadel-40",
    "family": "semiTrailer",
    "division": "div60",
    "role": "escort",
    "manufacturer": "crossroads",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-semi-van-d60.jpg",
    "roleSummary": "Armored full trailer for bonded freight, with two gunner stations, a high rear autocannon and heavy smoke to screen a convoy withdrawal.",
    "crew": 0,
    "gunners": 2,
    "passengers": 0,
    "design": {
      "body": "semiVan",
      "chassis": "standard",
      "suspension": "heavy",
      "tire": "resistant",
      "armorType": "fireproof",
      "wheels": 10,
      "kingpin": "quickRelease",
      "trailerFrontWheels": 2,
      "higherTurret": "turretBack"
    },
    "armor": {
      "front": 28,
      "rear": 54,
      "left": 36,
      "right": 36,
      "top": 18,
      "underbody": 24,
      "leftBack": 42,
      "rightBack": 42,
      "topBack": 18,
      "underbodyBack": 22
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
        "preset": "turret3",
        "mount": "turretBack"
      },
      {
        "preset": "cannon",
        "mount": "turretBack"
      },
      {
        "preset": "heavySmoke",
        "mount": "rear"
      },
      {
        "preset": "improvedExtinguisher"
      }
    ],
    "marketing": {
      "headline": "Last in Line by Choice",
      "tagline": "Send the valuables home in the tail truck.",
      "modelYear": "Series I",
      "brochureCopy": "The last driver in a convoy spends half the trip looking back. Give that job to the two gunners aboard a Citadel-40. A rotary machine gun rides over the front of the box, with the autocannon set higher at the rear to keep a clear shot down the road behind you.\n\nWhen the line turns off the highway, the rear gunner can trade a shot for a curtain of heavy smoke. Inside the box, 69 spaces remain for freight. Two front wheels let the trailer stand on its own while the next tractor backs into place.",
      "highlights": [
        "40-foot box full trailer with two front wheels, eight rear wheels and a quick-release kingpin",
        "320 points of fireproof armor, including 54 at the back",
        "Forward turret with a 20-round rotary machine gun and raised rear turret with a 10-round autocannon",
        "Ten rear heavy smokescreen charges and an improved fire extinguisher"
      ]
    }
  },
  {
    "key": "v-semi-tank-d80",
    "name": "Crossroads Refinery-40",
    "family": "semiTrailer",
    "division": "div80",
    "role": "freight",
    "manufacturer": "crossroads",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-semi-tank-d80.jpg",
    "roleSummary": "Fuel convoy semi with fireproof armor, two turret gunners and solid tires for priority runs between the refinery and remote depots.",
    "crew": 0,
    "gunners": 2,
    "passengers": 0,
    "design": {
      "body": "semiTanker",
      "chassis": "standard",
      "suspension": "heavy",
      "tire": "solid",
      "armorType": "fireproof",
      "wheels": 8,
      "kingpin": "quickRelease",
      "trailerFrontWheels": 0,
      "higherTurret": "turret"
    },
    "armor": {
      "front": 36,
      "rear": 60,
      "left": 48,
      "right": 48,
      "top": 30,
      "underbody": 32,
      "leftBack": 52,
      "rightBack": 52,
      "topBack": 30,
      "underbodyBack": 32
    },
    "items": [
      {
        "preset": "turret3",
        "mount": "turret"
      },
      {
        "preset": "cannon",
        "mount": "turret"
      },
      {
        "preset": "turret2",
        "mount": "turretBack"
      },
      {
        "preset": "rotary",
        "mount": "turretBack"
      },
      {
        "preset": "improvedExtinguisher"
      }
    ],
    "marketing": {
      "headline": "The Fuel Run That Opens the Yard",
      "tagline": "Every truck at the pumps is waiting for this one.",
      "modelYear": "Series II",
      "brochureCopy": "At first light the line at Iron Mesa can stretch all the way back to the off-ramp. The Refinery-40 brings the next delivery in behind 420 points of fireproof armor. Even the two roof sections carry 30 points apiece.\n\nThe higher forward autocannon gives the lead gunner a view over the rear turret. Leave the rotary gunner to watch the tail as the tractor turns into the plaza. With both stations occupied and the improved extinguisher aboard, the tanker still has 51 open spaces for the load.",
      "highlights": [
        "40-foot tank semi with eight solid truck tires and a quick-release kingpin",
        "Fireproof armor on all ten locations, with 60 points on the rear face",
        "Ten autocannon rounds forward and 20 rotary machine gun rounds in the aft turret",
        "15,810 lb before freight, including both gunners and the improved fire extinguisher"
      ]
    }
  },
  {
    "key": "v-semi-dump-d100",
    "name": "Sentinel Bulwark-40",
    "family": "semiTrailer",
    "division": "div100",
    "role": "military",
    "manufacturer": "sentinel",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-semi-dump-d100.jpg",
    "roleSummary": "Military full dumper for range crews and combat engineers, with a rear tank gun, reflective fireproof armor and room for aggregate.",
    "crew": 0,
    "gunners": 1,
    "passengers": 0,
    "design": {
      "body": "semiDumper",
      "chassis": "standard",
      "suspension": "heavy",
      "tire": "solid",
      "armorType": "reflectiveFireproof",
      "wheels": 12,
      "kingpin": "quickRelease",
      "trailerFrontWheels": 4
    },
    "armor": {
      "front": 46,
      "rear": 100,
      "left": 72,
      "right": 72,
      "underbody": 36,
      "leftBack": 72,
      "rightBack": 72,
      "underbodyBack": 40
    },
    "items": [
      {
        "preset": "tankGun",
        "mount": "rear"
      },
      {
        "preset": "improvedExtinguisher"
      }
    ],
    "marketing": {
      "headline": "Ballast Out, Gravel Back",
      "tagline": "One trailer for the firing line and the road crew.",
      "modelYear": "Mark II",
      "brochureCopy": "At the Proving Grounds the morning detail shoots over a measured lane. The afternoon detail fills the holes. Sentinel built the Bulwark-40 for both shifts, with a single gunner behind a rear-facing tank gun and 57 open spaces for the haul back to the works.\n\nFour front wheels and eight at the rear support the dumper on solid rubber. The back carries a hundred points of reflective fireproof armor. The bed stays open overhead, so pick a level firing lane with a good view of the high ground and point the tail at the targets.",
      "highlights": [
        "Rear tank gun with ten rounds, using all ten weapon spaces",
        "510 points of reflective fireproof armor across eight locations",
        "12 solid truck tires and a quick-release kingpin on a 40-foot full trailer",
        "19,648 lb before cargo with one gunner and an improved fire extinguisher aboard"
      ]
    }
  }
];
