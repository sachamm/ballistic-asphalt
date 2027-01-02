// SPDX-License-Identifier: GPL-3.0-only
// Round 1 (Original / Deluxe 1985) ten-wheelers and buses — Wave R1-2B (#894).

export const HEAVY_ROAD = [
  {
    "key": "v-10w-open-d30",
    "name": "Crossroads Flatline",
    "family": "truck",
    "division": "div30",
    "role": "freight",
    "manufacturer": "crossroads",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-10w-open-d30.jpg",
    "roleSummary": "A cab-over steel hauler for construction and salvage crews, with an open deck for crane loading and a searchlight for night work.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "cabOverEngine",
      "bed": "open",
      "chassis": "standard",
      "suspension": "heavy",
      "plant": "truckSmall",
      "tire": "reinforced",
      "armorType": "plastic",
      "wheels": 10
    },
    "armor": {
      "front": 34,
      "left": 24,
      "right": 24,
      "top": 12,
      "underbody": 16,
      "cabBack": 18,
      "underbodyBack": 18
    },
    "items": [
      {
        "preset": "gun",
        "mount": "front"
      },
      {
        "preset": "searchlight"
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
      "headline": "Load It From Either Side",
      "tagline": "First steel on the bridge by daylight.",
      "modelYear": "Series III",
      "brochureCopy": "The first truck across a washout usually carries the bridge. Send the Flatline up Canyon Switchback Pass with a stack of deck plates, and the crew at the far end can lift them straight off the bed. A crane can reach the load from either shoulder.\n\nCrossroads fits a searchlight for the last dark mile into camp. The driver gets a computer-assisted machine gun, too. Keep the cab facing trouble on the approach. The open deck carries armor underneath and leaves the steel out in the weather.",
      "highlights": [
        "15-foot open bed with 20 cargo spaces at the safe loading limit",
        "5,356 lb of payload with the driver aboard and the gun loaded",
        "34 points of frontal cab armor and 18 beneath the deck",
        "Forward machine gun with 20 rounds, driver’s targeting computer and searchlight"
      ]
    }
  },
  {
    "key": "v-10w-box-d40",
    "name": "Crossroads Haulbox",
    "family": "truck",
    "division": "div40",
    "role": "freight",
    "manufacturer": "crossroads",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-10w-box-d40.jpg",
    "roleSummary": "A two-person bonded freight truck with a high rotary gun position, inside access to the box and smoke to cover a rolling withdrawal.",
    "crew": 1,
    "gunners": 1,
    "passengers": 0,
    "design": {
      "body": "cabLongHood",
      "bed": "box",
      "cabDoors": true,
      "chassis": "standard",
      "suspension": "heavy",
      "plant": "truckMedium",
      "tire": "reinforced",
      "armorType": "plastic",
      "wheels": 10
    },
    "armor": {
      "front": 32,
      "left": 22,
      "right": 22,
      "top": 10,
      "underbody": 14,
      "cabBack": 6,
      "bedFront": 12,
      "leftBack": 22,
      "rightBack": 22,
      "topBack": 24,
      "underbodyBack": 14,
      "rear": 26
    },
    "items": [
      {
        "preset": "turret2",
        "mount": "turretBack"
      },
      {
        "preset": "rotary",
        "mount": "turretBack"
      },
      {
        "preset": "smoke",
        "mount": "rear"
      },
      {
        "preset": "extinguisher"
      }
    ],
    "marketing": {
      "headline": "Keep the Seal on the Back Doors",
      "tagline": "The only signature that counts is at the other end.",
      "modelYear": "Series I",
      "brochureCopy": "At Milepost Junction the shipper seals the freight doors. At Crossroads Oasis the receiver cuts the seal. In between, your crew can step into the box through the back of the long-hood cab to check a shifted crate without calling a bonded inspector out to the highway.\n\nThe rotary machine gun rides on the roof of the box, high enough to cover the cab as well as the road behind. A rear smoke dispenser gives the driver another way to open a gap on the run into town.",
      "highlights": [
        "27 of 30 box spaces free for freight, with 4,105 lb of payload",
        "Internal doors between the cab and the armored box",
        "Two-space carrier turret with a 20-shot rotary machine gun and a separate gunner station",
        "24 points of box roof armor, 26 at the rear and 10 charges of rear smoke"
      ]
    }
  },
  {
    "key": "v-10w-chilled-d40",
    "name": "Crossroads Glacier",
    "family": "truck",
    "division": "div40",
    "role": "delivery",
    "manufacturer": "crossroads",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-10w-chilled-d40.jpg",
    "roleSummary": "A refrigerated cab-over for medical deliveries through narrow passes, with a heavy smoke dispenser and a hitch for a second cold load.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "cabOverEngine",
      "bed": "chilled",
      "hitch": "heavy",
      "chassis": "standard",
      "suspension": "heavy",
      "plant": "truckRegular",
      "tire": "reinforced",
      "armorType": "plastic",
      "wheels": 10
    },
    "armor": {
      "front": 30,
      "left": 18,
      "right": 18,
      "top": 10,
      "underbody": 12,
      "cabBack": 6,
      "bedFront": 10,
      "leftBack": 20,
      "rightBack": 20,
      "topBack": 13,
      "underbodyBack": 12,
      "rear": 24
    },
    "items": [
      {
        "preset": "heavySmoke",
        "mount": "leftBack"
      },
      {
        "preset": "improvedExtinguisher"
      }
    ],
    "marketing": {
      "headline": "Cold Freight Up the Narrow Road",
      "tagline": "One truck for the pass and the valley run.",
      "modelYear": "Series II",
      "brochureCopy": "On the ridge road, the last turn into the clinic yard barely admits a straight truck. Take the Glacier in alone with the week’s medical supplies. Down on the valley floor, hitch up a Frost-25 for the afternoon collection at the dairy co-op.\n\nEven at full weight, the truck and loaded Frost stay well inside the regular plant’s pulling limit. We put the heavy smoke dispenser on the left rear flank of the chilled box so the driver can screen the passing lane alongside the truck.",
      "highlights": [
        "23 chilled cargo spaces available and 3,518 lb of payload on the truck",
        "Heavy hitch rated for 12,000 lb, enough for a fully loaded Frost-25",
        "40,000 lb plant rating for truck and trailer together",
        "10 heavy smoke charges on the left rear flank and an improved fire extinguisher"
      ]
    }
  },
  {
    "key": "v-10w-tank-d60",
    "name": "Crossroads Cistern",
    "family": "truck",
    "division": "div60",
    "role": "freight",
    "manufacturer": "crossroads",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-10w-tank-d60.jpg",
    "roleSummary": "A short fuel and coolant tanker for industrial switchbacks, with fireproof armor around the tank and rear smoke for breaking contact.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "cabLongHood",
      "bed": "tank",
      "chassis": "heavy",
      "suspension": "heavy",
      "plant": "truckMedium",
      "tire": "resistant",
      "armorType": "fireproof",
      "wheels": 10
    },
    "armor": {
      "front": 28,
      "left": 20,
      "right": 20,
      "top": 10,
      "underbody": 12,
      "cabBack": 6,
      "bedFront": 20,
      "leftBack": 26,
      "rightBack": 26,
      "topBack": 20,
      "underbodyBack": 20,
      "rear": 28
    },
    "items": [
      {
        "preset": "improvedExtinguisher"
      },
      {
        "preset": "smoke",
        "mount": "rear"
      },
      {
        "preset": "radar"
      }
    ],
    "marketing": {
      "headline": "Fuel Service Beyond the Last Trailer Turn",
      "tagline": "Take the delivery right up to the pump.",
      "modelYear": "Series III",
      "brochureCopy": "Look at the tire marks on the inside wall of a mountain fuel yard. That last corner is why Crossroads builds the Cistern. The long hood and tank share a single frame, giving the driver one vehicle to guide all the way to the pumps.\n\nEvery face of the tank gets fireproof armor, right down to the belly over the road. Radar and a rear smoke dispenser help a solo driver pick a way out of a bad meeting. Book an escort for runs that call for return fire.",
      "highlights": [
        "24 tank spaces free and 5,425 lb available for the load",
        "Fireproof plastic on cab and tank, with at least 20 points on every tank face",
        "Heavy chassis rated for 18,150 lb and ten puncture-resistant tires",
        "Radar, improved fire extinguisher and a 10-shot rear smokescreen"
      ]
    }
  },
  {
    "key": "v-10w-tipper-d60",
    "name": "Crossroads Quarry Tipper",
    "family": "truck",
    "division": "div60",
    "role": "military",
    "manufacturer": "crossroads",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-10w-tipper-d60.jpg",
    "roleSummary": "An armored tipper for quarry work and range defense, with a cab turret for the gunner and a separate rear gun below the open bin.",
    "crew": 1,
    "gunners": 1,
    "passengers": 0,
    "design": {
      "body": "cabOverEngine",
      "bed": "tipper",
      "chassis": "extraHeavy",
      "suspension": "heavy",
      "plant": "truckMedium",
      "tire": "resistant",
      "armorType": "plastic",
      "wheels": 10
    },
    "armor": {
      "front": 38,
      "left": 24,
      "right": 24,
      "top": 22,
      "underbody": 18,
      "cabBack": 6,
      "bedFront": 12,
      "leftBack": 20,
      "rightBack": 20,
      "underbodyBack": 16,
      "rear": 22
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
        "preset": "gun",
        "mount": "rear"
      },
      {
        "preset": "smoke",
        "mount": "rear"
      },
      {
        "preset": "improvedExtinguisher"
      }
    ],
    "marketing": {
      "headline": "Build the Berm and Stand Guard",
      "tagline": "Put the same crew on both sides of the range whistle.",
      "modelYear": "Series I",
      "brochureCopy": "On the morning shift the Quarry Tipper carries crushed stone out to the firing line. Tip the load, lower the bin and take a position on the perimeter. The extra-heavy frame earns its keep twice before lunch.\n\nThe gunner works a ten-shot autocannon over the cab. The tall bin masks that turret directly aft, so Crossroads fits a second weapon at the tail. A pursuing driver looking up at the cannon may be late spotting the machine gun down below.",
      "highlights": [
        "Open-top tipping bed with 28 cargo spaces free and 4,117 lb of payload",
        "Three-space cab turret carrying a 10-shot autocannon above 22 points of roof armor",
        "Rear machine gun with 20 rounds plus a 10-charge smoke dispenser",
        "Driver and gunner aboard an extra-heavy chassis rated for 18,000 lb"
      ]
    }
  },
  {
    "key": "v-bus-mini-d25",
    "name": "Highline Hopper",
    "family": "bus",
    "division": "div25",
    "role": "transit",
    "manufacturer": "highline",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-bus-mini-d25.jpg",
    "roleSummary": "An eleven-passenger municipal minibus for factory shifts and market loops, with extra armor on the boarding side and smoke at the rear.",
    "crew": 1,
    "gunners": 0,
    "passengers": 11,
    "design": {
      "body": "minibus",
      "chassis": "standard",
      "suspension": "heavy",
      "plant": "truckSmall",
      "tire": "reinforced",
      "armorType": "plastic",
      "wheels": 10
    },
    "armor": {
      "front": 36,
      "rear": 34,
      "left": 34,
      "right": 38,
      "top": 14,
      "underbody": 14
    },
    "items": [
      {
        "preset": "smoke",
        "mount": "rear"
      },
      {
        "preset": "extinguisher"
      },
      {
        "preset": "soundSystem"
      }
    ],
    "marketing": {
      "headline": "The Last Shift Gets a Ride Home",
      "tagline": "Eleven fares from the factory gate.",
      "modelYear": "Series I",
      "brochureCopy": "At ten past midnight the whole shift comes out together. The Hopper takes eleven riders in one trip, right down to the apprentice who had to stay behind and lock up. Come Saturday, the same little bus earns its miles on the township market loop.\n\nWatch a bus at the curb and you’ll see which side spends the longest under the factory lights. We put our thickest panel on the right. For the stretch between stops, the driver has ten smoke charges at the tail and a cabin sound system to call the next stop.",
      "highlights": [
        "11 standard passenger places plus the driver in a 35-space minibus",
        "170 points of plastic armor with 38 on the right side",
        "Ten reinforced truck tires and an onboard fire extinguisher",
        "Rear smokescreen with 10 charges and a cabin sound system"
      ]
    }
  },
  {
    "key": "v-bus-mini-lux-d30",
    "name": "Meridian Parlor Mini",
    "family": "bus",
    "division": "div30",
    "role": "executive",
    "manufacturer": "meridian",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-bus-mini-lux-d30.jpg",
    "roleSummary": "A seven-passenger executive shuttle for discreet motorcade transfers, carrying radar and rear smoke for a chauffeur who prefers a quiet exit.",
    "crew": 1,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "minibus",
      "chassis": "standard",
      "suspension": "heavy",
      "plant": "truckSmall",
      "tire": "resistant",
      "armorType": "plastic",
      "wheels": 10,
      "luxuryPassengers": 7
    },
    "armor": {
      "front": 30,
      "rear": 28,
      "left": 26,
      "right": 26,
      "top": 12,
      "underbody": 12
    },
    "items": [
      {
        "preset": "smoke",
        "mount": "rear"
      },
      {
        "preset": "improvedExtinguisher"
      },
      {
        "preset": "radar"
      }
    ],
    "marketing": {
      "headline": "A Private Car for the Whole Delegation",
      "tagline": "Seven guests. One arrival time.",
      "modelYear": "Mark I",
      "brochureCopy": "Three cars leaving Harbor Point together can reach the checkpoint three interviews apart. Book a Parlor Mini and the delegation arrives in one group. Each of the seven guests has a full luxury seat, with room left over for two spaces of presentation cases.\n\nAt Meridian we give the chauffeur radar, puncture-resistant tires and a smoke outlet tucked into the tail. When the route changes, the driver can put a screen across the old one. The passengers can keep working on the vote.",
      "highlights": [
        "Seven luxury passenger places at three spaces each, separate from the driver",
        "Two interior spaces free with all seven guests aboard",
        "134 points of plastic armor and ten puncture-resistant tires",
        "Radar, improved fire extinguisher and 10 charges of rear smoke"
      ]
    }
  },
  {
    "key": "v-bus-30-d40",
    "name": "Highline Crosstown 30",
    "family": "bus",
    "division": "div40",
    "role": "transit",
    "manufacturer": "highline",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-bus-30-d40.jpg",
    "roleSummary": "A regional coach for fourteen riders on the Central Terminal trunk line, with balanced flank armor and heavy smoke for long highway legs.",
    "crew": 1,
    "gunners": 0,
    "passengers": 14,
    "design": {
      "body": "bus30",
      "chassis": "standard",
      "suspension": "heavy",
      "plant": "truckRegular",
      "tire": "resistant",
      "armorType": "plastic",
      "wheels": 10
    },
    "armor": {
      "front": 36,
      "rear": 30,
      "left": 26,
      "right": 26,
      "top": 12,
      "underbody": 14,
      "leftBack": 26,
      "rightBack": 26,
      "topBack": 12,
      "underbodyBack": 14
    },
    "items": [
      {
        "preset": "heavySmoke",
        "mount": "rear"
      },
      {
        "preset": "improvedExtinguisher"
      },
      {
        "preset": "radar"
      },
      {
        "preset": "soundSystem"
      }
    ],
    "marketing": {
      "headline": "Fourteen Through Tickets to Central Terminal",
      "tagline": "Leave the transfer off the timetable.",
      "modelYear": "Series II",
      "brochureCopy": "Every transfer costs a few minutes. Miss the last connection at the county line and it costs a night. The Crosstown 30 lets a depot put fourteen passengers on the trunk road in the same seats they boarded at the township stop.\n\nFrom the driver’s window to the back row, every side panel carries the same thickness of armor. Radar helps the driver keep track of traffic on the night leg. If a tail gets too close, the heavy smoke dispenser can screen the departure from a lonely interchange.",
      "highlights": [
        "30-foot coach with 14 standard passenger places and one spare interior space",
        "26 points on each of four side panels, with 36 across the nose",
        "Regular truck plant and ten puncture-resistant tires",
        "Radar and a rear heavy-duty smokescreen with 10 charges"
      ]
    }
  },
  {
    "key": "v-bus-40-d80",
    "name": "Highline Flagship 40",
    "family": "bus",
    "division": "div80",
    "role": "executive",
    "manufacturer": "highline",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-bus-40-d80.jpg",
    "roleSummary": "A forty-foot executive command coach with twelve luxury seats, a dedicated gunner and fireproof armor for high-threat convoy travel.",
    "crew": 1,
    "gunners": 1,
    "passengers": 0,
    "design": {
      "body": "bus40",
      "chassis": "heavy",
      "suspension": "heavy",
      "plant": "truckRegular",
      "tire": "resistant",
      "armorType": "fireproof",
      "wheels": 10,
      "luxuryPassengers": 12
    },
    "armor": {
      "front": 40,
      "rear": 38,
      "left": 32,
      "right": 32,
      "top": 34,
      "underbody": 18,
      "leftBack": 32,
      "rightBack": 32,
      "topBack": 18,
      "underbodyBack": 18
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
        "preset": "heavySmoke",
        "mount": "rear"
      },
      {
        "preset": "radar"
      },
      {
        "preset": "improvedExtinguisher"
      },
      {
        "preset": "soundSystem"
      }
    ],
    "marketing": {
      "headline": "Take the Briefing Past the City Limits",
      "tagline": "A dozen decision makers under one roof.",
      "modelYear": "Series III",
      "brochureCopy": "The gates at Central Terminal close behind the convoy and the briefing starts. Twelve principals ride together in the Flagship 40, with four spaces left for charts, dispatch cases and the day’s sealed orders. The cabin sound system carries the speaker’s voice to the last row.\n\nUp front, the driver watches the road while a gunner takes the turret. Highline puts extra fireproof armor under the autocannon and a heavy smoke dispenser at the far end of the coach. Once the last escort pulls alongside, the driver can lay a screen across the lane behind the convoy.",
      "highlights": [
        "12 luxury passenger places plus a driver and a gunner on a heavy chassis",
        "294 points of fireproof plastic armor including 34 on the forward roof",
        "Three-space turret on the forward roof with a 10-shot autocannon",
        "Radar, improved fire extinguisher and 10 heavy smoke charges at the rear"
      ]
    }
  }
];
