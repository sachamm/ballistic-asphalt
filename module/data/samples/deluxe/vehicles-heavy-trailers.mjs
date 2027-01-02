// SPDX-License-Identifier: GPL-3.0-only
// Original Deluxe 1985 car trailers, roster 34-37 (Wave R1-2B, #894).

export const HEAVY_TRAILERS = [
  {
    "key": "v-trl-mini-d5",
    "name": "Crossroads Pod-3",
    "family": "carTrailer",
    "division": "div5",
    "role": "delivery",
    "manufacturer": "crossroads",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-trl-mini-d5.jpg",
    "roleSummary": "Division 5 mini parcel trailer for solo cycle couriers carrying sealed lab samples and court filings on the same run.",
    "crew": 0,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "trailerMini",
      "chassis": "extraHeavy",
      "tire": "resistant",
      "wheels": 2,
      "armorType": "fireproof"
    },
    "armor": {
      "front": 6,
      "rear": 12,
      "left": 8,
      "right": 8,
      "top": 4,
      "underbody": 6
    },
    "items": [],
    "marketing": {
      "headline": "The Courthouse Closes at Four",
      "tagline": "Give the last pickup a place to ride.",
      "modelYear": "Series II",
      "brochureCopy": "At three fifteen the clerk hands you two bundles for the county court. The clinic across the street still has a rack of vials waiting, and every inch of your cycle is spoken for. Crossroads gives you three open spaces behind the saddle in the Pod-3.\n\nLoad the first stop nearest the lid. A fireproof shell puts its thickest panel toward following traffic, and two puncture-resistant tires take the alley route in stride. Behind a stock Cairn Dispatch 1, you can take on 335 lb of parcels if the bike carries no extra load.",
      "highlights": [
        "670 lb before parcels, with three open spaces and 410 lb of chassis capacity to spare",
        "44 points of fireproof plastic armor, including 12 on the rear panel",
        "Extra-heavy chassis, two puncture-resistant motorcycle tires and a 2 DP tongue",
        "Fits the Dispatch 1 light hitch. Keep the loaded pod plus extra bike cargo within 1,005 lb."
      ]
    }
  },
  {
    "key": "v-trl-flat-d10",
    "name": "Crossroads Deck-10",
    "family": "carTrailer",
    "division": "div10",
    "role": "freight",
    "manufacturer": "crossroads",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-trl-flat-d10.jpg",
    "roleSummary": "Division 10 ten-foot salvage flatbed with a complete portable shop and nine open spaces for machinery, crates or recovered parts.",
    "crew": 0,
    "gunners": 0,
    "passengers": 0,
    "design": {
      "body": "trailer10Flatbed",
      "chassis": "extraHeavy",
      "tire": "solid",
      "wheels": 2,
      "armorType": "plastic"
    },
    "armor": {
      "front": 0,
      "rear": 0,
      "left": 0,
      "right": 0,
      "top": 0,
      "underbody": 20
    },
    "items": [
      {
        "preset": "portableShopCase"
      },
      {
        "preset": "portableShopCase"
      },
      {
        "preset": "portableShopCase"
      },
      {
        "preset": "portableShopCase"
      }
    ],
    "marketing": {
      "headline": "Bring the Shop to the Scrap Yard",
      "tagline": "Take the motor home. Leave the dead weight.",
      "modelYear": "Series III",
      "brochureCopy": "A seized pump can tie up a whole loading bay. Roll a Crossroads Deck-10 alongside, lay out the four shop cases and strip the motor on site. The open deck gives a yard crane a clear shot at the remaining nine spaces, even when the lifting eyes stand proud of the crate.\n\nTwenty points of plastic under the deck take the punishment on the way out of the yard. Behind a stock Foundry Homestead you have 885 lb left for freight and any extra gear in the wagon combined. Weigh the tool kit before you bid on the haul.",
      "highlights": [
        "Four separate 75 lb portable shop cases occupy four of the flatbed's 13 spaces",
        "Two solid tires and 20 points of underbody armor. Freight rides exposed.",
        "Extra-heavy chassis with a 4 DP tongue, 1,750 lb equipped and a 7,440 lb gross limit",
        "Fits the Homestead standard hitch. Keep the loaded trailer plus extra wagon cargo within 2,635 lb."
      ]
    }
  },
  {
    "key": "v-trl-van-d20",
    "name": "Crossroads Vault-20",
    "family": "carTrailer",
    "division": "div20",
    "role": "freight",
    "manufacturer": "crossroads",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-trl-van-d20.jpg",
    "roleSummary": "Division 20 armored freight box with a gunner's roof turret and room for bonded cargo or a race team's traveling workshop.",
    "crew": 0,
    "gunners": 1,
    "passengers": 0,
    "design": {
      "body": "trailer20Van",
      "chassis": "standard",
      "tire": "solid",
      "wheels": 4,
      "armorType": "fireproof"
    },
    "armor": {
      "front": 12,
      "rear": 22,
      "left": 16,
      "right": 16,
      "top": 12,
      "underbody": 10,
      "leftBack": 18,
      "rightBack": 18,
      "topBack": 12,
      "underbodyBack": 10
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
        "preset": "smoke",
        "mount": "rear"
      },
      {
        "preset": "improvedExtinguisher"
      }
    ],
    "marketing": {
      "headline": "From the Bonded Yard to Pit Row",
      "tagline": "Pack the spare wheels last. You'll want them first.",
      "modelYear": "Series I",
      "brochureCopy": "On Friday the Crossroads Vault-20 delivers a sealed run of drive assemblies. By Saturday morning the same twenty-foot box is parked behind the pits, with tires at the doors and fresh armor sheets stacked down the sides. Even with a gunner aboard, 32 spaces are yours to arrange.\n\nYour gunner can swing the forward roof turret to cover either flank with the rotary machine gun or lay smoke behind the trailer to cover a turnoff. Book a separate tow vehicle with a heavy hitch for the trip between arenas. A Meridian Consulate can escort the load but cannot pull it.",
      "highlights": [
        "146 points of fireproof plastic armor across ten sections, four solid tires and an improved extinguisher",
        "One gunner operates a two-space roof turret with a 20-round rotary machine gun",
        "Ten rear smoke charges for breaking contact when the gunner switches from the turret",
        "Heavy hitch or better. Reserve 6,511 lb of towing capacity with the gunner aboard, up to 9,400 lb with freight."
      ]
    }
  },
  {
    "key": "v-trl-reefer-d30",
    "name": "Crossroads Frost-25",
    "family": "carTrailer",
    "division": "div30",
    "role": "delivery",
    "manufacturer": "crossroads",
    "ruleset": "deluxe-1985",
    "image": "systems/ballistic-asphalt/assets/samples/deluxe/vehicles/v-trl-reefer-d30.jpg",
    "roleSummary": "Division 30 refrigerated delivery trailer for split shipments, with a rear roof autocannon and heavy smoke to cover the convoy's tail.",
    "crew": 0,
    "gunners": 1,
    "passengers": 0,
    "design": {
      "body": "trailer25Van",
      "chassis": "standard",
      "tire": "solid",
      "wheels": 8,
      "armorType": "fireproof",
      "trailerConversion": "reefer"
    },
    "armor": {
      "front": 12,
      "rear": 24,
      "left": 18,
      "right": 18,
      "top": 12,
      "underbody": 10,
      "leftBack": 20,
      "rightBack": 20,
      "topBack": 12,
      "underbodyBack": 10
    },
    "items": [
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
      "headline": "Two Manifests, One Mountain Pass",
      "tagline": "Drop the first order with the second still sealed.",
      "modelYear": "Series II",
      "brochureCopy": "The valley grocer wants his produce at daybreak. The clinic up the pass takes its delivery at noon. Put the first order on the truck and seal the second inside a Crossroads Frost-25. At the first dock the doors of your twenty-five-foot reefer stay shut.\n\nOut on the grade, one gunner can train the aft roof turret on the switchback below. Save the autocannon for a clear shot, or lay heavy smoke once your last escort is ahead. Pair the Frost with a heavy-hitch truck and check the plant rating with both orders on board.",
      "highlights": [
        "Deluxe leaves 35 freight spaces and 2,163 lb. In the current Compendium builder, keep freight within 32 spaces and 2,163 lb to satisfy both limits.",
        "Eight solid tires, 156 points of fireproof plastic armor and an improved extinguisher",
        "One gunner controls a ten-round autocannon in the three-space aft turret and a ten-shot rear heavy smokescreen",
        "Heavy hitch or better. Allow 8,547 lb of towing capacity with the gunner aboard and 10,710 lb at full Deluxe load."
      ]
    }
  }
];
