// SPDX-License-Identifier: GPL-3.0-only
// Deluxe 1985 sample vehicles 45–49, Kestrel Rotorcraft (#894).

export const HEAVY_AIR = [
  {
    "key": "v-hel-one-d40",
    "name": "Kestrel Pipit",
    "family": "helicopter",
    "division": "div40",
    "role": "offroad",
    "manufacturer": "kestrel",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-hel-one-d40.jpg",
    "roleSummary": "A one-seat collapsible scout for canyon surveys and urgent dispatch runs, with radar, an infrared sight and room for a sample case.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "heliOneMan",
      "chassis": "standard",
      "plant": "heliMini",
      "armorType": "fireproof",
      "wheels": 0,
      "stowaway": true
    },
    "armor": {
      "front": 30,
      "rear": 24,
      "left": 23,
      "right": 23,
      "top": 10,
      "underbody": 40
    },
    "items": [
      {
        "preset": "lightLaser",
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
      }
    ],
    "marketing": {
      "headline": "First Look at the Far Side of the Ridge",
      "tagline": "Send one pilot ahead of the survey crew.",
      "modelYear": "Spec A",
      "brochureCopy": "The best time to find a washout is while the drill rig is still in the yard. Send the Kestrel Pipit up the canyon at first light. Your pilot can check both approaches to Timberline Creek and bring back a case of core samples in the spare cabin space.\n\nFor the long haul, take the Pipit apart in fifteen minutes and give it thirteen cargo spaces on the truck. At the next survey camp, the same one-seat scout doubles as a dispatch ship, with a light laser in the nose for the trip back through the pass.",
      "highlights": [
        "Collapsible kit for a 15-minute breakdown into a 13-space, 4,500 lb freight load without the pilot",
        "Radar and infrared sight for scouting beyond the road network",
        "Forward light laser and a targeting computer at the pilot's station",
        "One free interior space and 350 lb of lift capacity remaining with the pilot aboard"
      ]
    }
  },
  {
    "key": "v-hel-small-d60",
    "name": "Kestrel Goshawk",
    "family": "helicopter",
    "division": "div60",
    "role": "medical",
    "manufacturer": "kestrel",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-hel-small-d60.jpg",
    "roleSummary": "An unarmed rescue helicopter with a winch, two skid stretchers and seats inside for a medic and a second member of the rescue team.",
    "crew": 1,
    "gunners": 0,
    "passengers": 4,
    "design": {
      "body": "heliSmall",
      "chassis": "standard",
      "plant": "heliSmall",
      "armorType": "fireproof",
      "wheels": 0
    },
    "armor": {
      "front": 34,
      "rear": 28,
      "left": 36,
      "right": 36,
      "top": 16,
      "underbody": 50
    },
    "items": [
      {
        "preset": "skidStretcher"
      },
      {
        "preset": "skidStretcher"
      },
      {
        "preset": "cargoDoorRight"
      },
      {
        "preset": "winch",
        "mount": "right"
      },
      {
        "preset": "searchlight"
      },
      {
        "preset": "radar"
      },
      {
        "preset": "improvedExtinguisher"
      }
    ],
    "marketing": {
      "headline": "Bring Both Patients Out on the First Flight",
      "tagline": "Two stretchers, one call to dispatch.",
      "modelYear": "Spec B",
      "brochureCopy": "At Dry Wash the nearest place to land can be a long carry from the wreck. The Kestrel Goshawk brings a searchlight and a rescue winch to the scene. Put a medic and a second rescuer in the cabin and you still have a stretcher on each skid for the flight to the clinic.\n\nOn a quiet shift, take the survey contract. The pilot, two cabin passengers and two patients on external stretchers leave two interior spaces and 550 pounds to spare. That leaves room for the field crew's instruments without taking the rescue gear off the ship.",
      "highlights": [
        "Two skid stretchers plus two cabin passengers and a pilot",
        "Right-side cargo door with rescue winch, searchlight and radar fitted as standard",
        "200 points of fireproof armor with 50 underneath, plus an improved extinguisher",
        "Two open interior spaces and 550 lb of spare lift at full occupancy"
      ]
    }
  },
  {
    "key": "v-hel-std-d100",
    "name": "Kestrel Petrel",
    "family": "helicopter",
    "division": "div100",
    "role": "police",
    "manufacturer": "kestrel",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-hel-std-d100.jpg",
    "roleSummary": "A patrol helicopter for a pilot and gunner with a belly laser, a forward rotary gun and room to collect two people while escorting a rescue flight.",
    "crew": 1,
    "gunners": 1,
    "passengers": 2,
    "design": {
      "body": "heliStandard",
      "chassis": "standard",
      "plant": "heliStandard",
      "armorType": "fireproof",
      "wheels": 0
    },
    "armor": {
      "front": 50,
      "rear": 34,
      "left": 42,
      "right": 42,
      "top": 22,
      "underbody": 70
    },
    "items": [
      {
        "preset": "universalTurret2",
        "mount": "turret"
      },
      {
        "preset": "laser",
        "mount": "turret"
      },
      {
        "preset": "rotary",
        "mount": "front"
      },
      {
        "preset": "precisionAimComputer",
        "aimingPosition": "driver"
      },
      {
        "preset": "radar"
      },
      {
        "preset": "searchlight"
      },
      {
        "preset": "improvedExtinguisher"
      },
      {
        "preset": "winch",
        "mount": "right"
      }
    ],
    "marketing": {
      "headline": "Stay Over the Convoy Through Every Switchback",
      "tagline": "Let the gunner follow the bend.",
      "modelYear": "Spec C",
      "brochureCopy": "A convoy on Quarry Rim can put its lead truck and its tail guard on opposite sides of the same helicopter. The Kestrel Petrel keeps the pilot on course while the gunner swings a laser beneath the hull. A rotary gun in the nose gives the pilot a separate choice on the approach.\n\nWhen a truck goes over the edge, the patrol can stay on the call. A searchlight and winch go out on every shift, and there is room to bring two people back to Heliport Supply Depot with four cargo spaces still clear for their gear.",
      "highlights": [
        "Two-space universal belly turret with a laser drawing 2 power units per shot",
        "Forward rotary machine gun with 20 rounds and a high-resolution targeting computer for the pilot",
        "Radar, searchlight and rescue winch for patrol and recovery work",
        "260 points of fireproof armor with 70 protecting the underside"
      ]
    }
  },
  {
    "key": "v-hel-trn-unl",
    "name": "Kestrel Albatross",
    "family": "helicopter",
    "division": "unlimited",
    "role": "military",
    "manufacturer": "kestrel",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-hel-trn-unl.jpg",
    "roleSummary": "An armored military transport for a pilot, gunner and ten troops, with five cargo spaces free for supplies on a contested pickup.",
    "crew": 1,
    "gunners": 1,
    "passengers": 10,
    "design": {
      "body": "heliTransport",
      "chassis": "standard",
      "plant": "heliSuper",
      "armorType": "fireproof",
      "wheels": 0
    },
    "armor": {
      "front": 76,
      "rear": 70,
      "left": 72,
      "right": 72,
      "top": 30,
      "underbody": 100
    },
    "items": [
      {
        "preset": "universalTurret3",
        "mount": "turret"
      },
      {
        "preset": "cannon",
        "mount": "turret"
      },
      {
        "preset": "rotary",
        "mount": "rear"
      },
      {
        "preset": "radar"
      },
      {
        "preset": "improvedExtinguisher"
      },
      {
        "preset": "winch",
        "mount": "right"
      }
    ],
    "marketing": {
      "headline": "Bring the Squad and Its Supplies",
      "tagline": "Ten troops aboard. Five cargo spaces left.",
      "modelYear": "Spec A",
      "brochureCopy": "Count the boots on the pad at Fort Redoubt. Now count the radios, spare cells and water tins stacked beside them. The Kestrel Albatross can take a squad of ten and still offer five cargo spaces for the kit that keeps them in the field.\n\nThe gunner can cover the approach with a belly autocannon, then switch to the rear rotary gun as the pilot turns for home. We put the thickest armor under the cabin and fitted a rescue winch for the load that arrives at the last minute.",
      "highlights": [
        "Super helicopter plant with 3,410 lb of spare lift at full occupancy",
        "Three-space universal belly turret with a 10-round autocannon",
        "Rear rotary machine gun with 20 rounds, using two of the 17 cargo spaces",
        "420 points of fireproof armor including 100 underneath, plus an improved extinguisher"
      ]
    }
  },
  {
    "key": "v-ghp-lux-d60",
    "name": "Kestrel Nomad Air",
    "family": "grasshopper",
    "division": "div60",
    "role": "executive",
    "manufacturer": "kestrel",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-ghp-lux-d60.jpg",
    "roleSummary": "A luxury convertible helicopter for a driver-pilot and two passengers, with rear smoke for road travel and folding rotors for a vertical departure.",
    "crew": 1,
    "gunners": 0,
    "passengers": 2,
    "design": {
      "body": "luxury",
      "chassis": "extraHeavy",
      "plant": "heliSmall",
      "armorType": "fireproof",
      "wheels": 4,
      "grasshopper": true,
      "suspension": "improved",
      "tire": "resistant"
    },
    "armor": {
      "front": 16,
      "rear": 16,
      "left": 12,
      "right": 12,
      "top": 7,
      "underbody": 12
    },
    "items": [
      {
        "preset": "lightLaser",
        "mount": "front"
      },
      {
        "preset": "smoke",
        "mount": "rear"
      },
      {
        "preset": "radar"
      },
      {
        "preset": "precisionAimComputer",
        "aimingPosition": "driver"
      }
    ],
    "marketing": {
      "headline": "From the Circuit Gate to High Mesa Field",
      "tagline": "Keep the same seat all the way home.",
      "modelYear": "Spec B",
      "brochureCopy": "Your client wants to leave when the race ends. So does everyone else in the grandstand. The Kestrel Nomad Air takes two passengers through the service gate in a luxury car and flies them home from the paddock beyond it. The luggage stays aboard.\n\nPick a clear spot and stop. Allow one turn to unfold the rotors and three more to warm up before liftoff. For the road leg, a rear smokescreen gives the driver a way to break pursuit while a light laser covers the lane ahead.",
      "highlights": [
        "Luxury body with an extra-heavy chassis, improved suspension and four puncture-resistant tires",
        "Small helicopter plant and convertible rotor system with airborne handling class 2",
        "Forward light laser, high-resolution targeting computer, radar and a 10-shot rear smokescreen",
        "Two open interior spaces with 125 lb of chassis capacity left at full occupancy"
      ]
    }
  }
];
