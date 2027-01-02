// SPDX-License-Identifier: GPL-3.0-only
export const MAIL = [
  {
    key: "cv-tally", name: "Ledger Tally", family: "tractor", division: "div40",
    role: "mail haulage", manufacturer: "ledger", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-tally.jpg",
    roleSummary: "A single-driver electric cabover with heavy-duty brakes, a long-distance radio and a front searchlight for the night mail run.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "tractorCabover", chassis: "standard", suspension: "heavy", plant: "truckRegular",
      tire: "resistant", armorType: "plastic", wheels: 10
    },
    armor: { front: 32, rear: 14, left: 24, right: 24, top: 10, underbody: 12 },
    items: [
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "longRangeRadio" },
      { preset: "heavyBrakes" },
      { preset: "extinguisher" }
    ],
    marketing: {
      headline: "Put the gate in your windshield",
      tagline: "Back in once. Leave on the first bell.",
      modelYear: "Series I",
      brochureCopy: "The junction yard has one gate. By dawn there will be six little yellow roofs lined up outside it. Get the night mail in early, back your Folio up to the dock and put the Tally's searchlight on the latch. You can see who opens up for the morning shift.\n\nCall the carriers on the long-distance radio before you start down the grade. We fit heavy-duty brakes to all ten wheels and put 32 points of armor across the nose. If the road is hot, ask dispatch for an escort. The lamp is the only thing we aim out front.",
      highlights: [
        "Regular truck plant rated for 40,000 lb combined",
        "23,089 lb left on that rating with one driver and an empty Ledger Folio",
        "Ten puncture-resistant truck tires and 116 points of plastic armor",
        "Armored front searchlight with 5 DP and a cab fire extinguisher"
      ]
    }
  },
  {
    key: "cv-folio", name: "Ledger Folio", family: "trailer", division: "div20",
    role: "mail sorting", manufacturer: "ledger", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-folio.jpg",
    roleSummary: "A forty-foot box semitrailer with a large fireproof safe and space for a sorting office that opens when the rig stops.",
    crew: 0, gunners: 0, passengers: 0,
    design: {
      body: "semiVan", chassis: "standard", suspension: "heavy", tire: "resistant",
      armorType: "plastic", wheels: 8, kingpin: "standard", trailerFrontWheels: 0
    },
    armor: {
      front: 12, rear: 32, left: 24, right: 24, top: 10, underbody: 12,
      leftBack: 24, rightBack: 24, topBack: 10, underbodyBack: 12
    },
    items: [
      { preset: "largeSafe" },
      { preset: "extinguisher" }
    ],
    marketing: {
      headline: "Keep the old brass pigeonholes",
      tagline: "The town moved. The mail still comes.",
      modelYear: "Series II",
      brochureCopy: "Bring the sorting case up from the valley office. Leave the little nameplates where they are. At the junction, roll up the back of the Folio and the carriers can find their rounds by touch, even if the old streets are under the reservoir.\n\nKeep the registered letters in the big safe until the uphill driver brings the Slip around. Count your counter and case in the load along with the mail. Allow 60 spaces and 6,000 lb for the lot and a Tally can haul the office to work with 15 spaces still clear.",
      highlights: [
        "75 spaces free after the large 30 DP safe and fire extinguisher",
        "7,412 lb before mail and furniture, with no seats or weapons",
        "184 points of plastic armor, including 32 at the rear",
        "Standard kingpin, landing legs and eight puncture-resistant tires on two rear axles"
      ]
    }
  }
];
