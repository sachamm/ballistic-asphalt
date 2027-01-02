// SPDX-License-Identifier: GPL-3.0-only
export const LOCAL = [
  {
    key: "cv-spool", name: "Reel Spool", family: "subcompact", division: "div5",
    role: "mill commuter", manufacturer: "reel", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-spool.jpg",
    roleSummary: "A mill commuter with room for two shift mates, anti-lock brakes for the wet alley and a single smoke charge to cover a getaway.",
    crew: 1, gunners: 0, passengers: 2,
    design: {
      body: "subcompact", chassis: "heavy", suspension: "improved", plant: "car1",
      tire: "reinforced", armorType: "plastic", wheels: 4
    },
    armor: { front: 13, rear: 12, left: 10, right: 10, top: 4, underbody: 5 },
    items: [
      { preset: "brakeControl" },
      { preset: "smokeDischarger", mount: "rear" }
    ],
    marketing: {
      headline: "Three pay envelopes in one parking space",
      tagline: "Split the fare three ways.",
      modelYear: "Mark I",
      brochureCopy: "At ten past six the bus is full. At a quarter past, the watchman locks the short gate. The Spool slips into the gap by the dye house so you can pick up two friends at the whistle and still have time to wave him good night.\n\nWe gave every inch of the cabin to the three of you. Hang on to your lunch tin. The reinforced tires and anti-lock brakes earn their keep on the wet cobbles, and a single smoke charge under the rear bumper is there for the night somebody follows you home.",
      highlights: [
        "One driver and two passengers fill seven interior spaces. The plant can move just 15 lb more.",
        "Improved suspension and four reinforced tires",
        "Anti-lock braking and 54 points of plastic armor",
        "One rear smoke discharger to replace after use"
      ]
    }
  },
  {
    key: "cv-crumb", name: "Rill Crumb", family: "subcompact", division: "div5",
    role: "route scouting", manufacturer: "rill", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-crumb.jpg",
    roleSummary: "A solo scout with off-road running gear, a front searchlight and a long-distance radio to tell the bakery which road is open.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "subcompact", chassis: "heavy", suspension: "offroad", plant: "car1",
      tire: "reinforced", offroad: true, armorType: "plastic", wheels: 4
    },
    armor: { front: 16, rear: 9, left: 12, right: 12, top: 5, underbody: 16 },
    items: [
      { preset: "searchlight", mount: "front" },
      { preset: "longRangeRadio" }
    ],
    marketing: {
      headline: "Send the Crumb up first",
      tagline: "Find the washout before the flour truck does.",
      modelYear: "Series II",
      brochureCopy: "The lights are on at the bakery and the ridge is still black. Take the Crumb up with a measuring cord and a thermos. Aim the searchlight down the old wheel tracks and you can see where the rain took the shoulder away.\n\nPull over and call the width back to the loading dock. The big rig can still take the valley fork. Off-road suspension and tread are standard on the Crumb, and we put as much armor under your boots as we did across the nose.",
      highlights: [
        "Off-road suspension and four reinforced off-road tires",
        "One front searchlight and a long-distance radio",
        "16 points of armor each on the front and underbody",
        "One free interior space with 170 lb to the power limit"
      ]
    }
  },
  {
    key: "cv-bobbin", name: "Reel Bobbin", family: "compact", division: "div10",
    role: "garment delivery", manufacturer: "reel", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-bobbin.jpg",
    roleSummary: "A compact for hanging garments with two open interior spaces, fireproof armor and a rear paint spray for the run back from the depot.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "compact", chassis: "standard", suspension: "improved", plant: "car2",
      tire: "resistant", armorType: "fireproof", wheels: 4
    },
    armor: { front: 23, rear: 24, left: 17, right: 17, top: 8, underbody: 11 },
    items: [
      { preset: "paint", mount: "rear" },
      { preset: "extinguisher" }
    ],
    marketing: {
      headline: "Let the last press be the last press",
      tagline: "Sell the coat with the crease you put in it.",
      modelYear: "Mark II",
      brochureCopy: "Watch a good cutter load a Bobbin. The longest coats go in first, the sleeves tuck in and the empty hangers ride back on the same rail. The high roof lets the hems hang clear of the floor. A glance through the side glass tells the receiving clerk which order has arrived.\n\nThe rail takes the place of the back seat. That leaves two spaces for the order and 525 lb to the chassis limit. Fireproof armor and an extinguisher look after the goods on the mill run. A tail that stays too close gets a new shade of paint.",
      highlights: [
        "Solo driver and two free interior spaces for garments",
        "100 points of fireproof armor around the body",
        "Fire extinguisher and four puncture-resistant tires",
        "Rear paint spray with 25 charges"
      ]
    }
  },
  {
    key: "cv-slip", name: "Ledger Slip", family: "compact", division: "div10",
    role: "last mile courier", manufacturer: "ledger", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-slip.jpg",
    roleSummary: "A single-seat courier with a small safe for checks, two spaces for parcels and solid tires for the broken edges of the stair road.",
    crew: 1, gunners: 0, passengers: 0,
    design: {
      body: "compact", chassis: "heavy", suspension: "heavy", plant: "car3",
      tire: "solid", armorType: "plastic", wheels: 4
    },
    armor: { front: 28, rear: 22, left: 23, right: 23, top: 8, underbody: 16 },
    items: [
      { preset: "smallSafe" },
      { preset: "smokeDischarger", mount: "rear" },
      { preset: "brakeControl" },
      { preset: "navigationUnit" },
      { preset: "mapCard" }
    ],
    marketing: {
      headline: "The last signature is always uphill",
      tagline: "Take the checks all the way to the door.",
      modelYear: "Series III",
      brochureCopy: "The route ends at the water on the old map card. Keep a pencil handy. The Slip carries the day's checks in a fireproof safe and leaves two spaces for the parcels people ask you to bring when they hear you're coming up the hill.\n\nA yellow roof gives the next house a little notice. Solid tires take the rough edge of the climb, and anti-lock brakes are standard for the trip down. Carry up to 605 lb in the two open spaces and the big electric plant still gives you ten miles an hour per turn.",
      highlights: [
        "Navigation computer with one map card",
        "Small safe with 30 DP for signed papers and checks",
        "Heavy suspension, anti-lock brakes and four solid tires",
        "Single-use rear smoke discharger for a tight exit"
      ]
    }
  },
  {
    key: "cv-proof", name: "Rill Proof", family: "van", division: "div15",
    role: "market sales", manufacturer: "rill", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-proof.jpg",
    roleSummary: "A bakery van with a right-side sales door, a seat for a second seller and five free cargo spaces for bread trays and baskets.",
    crew: 1, gunners: 0, passengers: 1,
    design: {
      body: "van", chassis: "heavy", suspension: "heavy", plant: "car4",
      tire: "resistant", armorType: "plastic", wheels: 4
    },
    armor: { front: 26, rear: 24, left: 23, right: 27, top: 9, underbody: 11 },
    items: [
      { preset: "cargoDoorRight" },
      { preset: "smoke", mount: "rear" },
      { preset: "extinguisher" },
      { preset: "smallSafe" },
      { preset: "brakeControl" }
    ],
    marketing: {
      headline: "Open for business in the rain",
      tagline: "Follow the stripes for the first hot loaf.",
      modelYear: "Series III",
      brochureCopy: "Pull the Proof in with the striped awning toward the queue. Your helper can take the first order through the right side while you bring the next tray forward. Set the day's change in the little safe and leave the window full of rye. It does a fine job of selling seconds.\n\nAt the ferry stop, shut the cargo door before you join traffic. Those 27 points of right-side armor count only with the door closed. A rear smokescreen gives you ten chances to discourage anyone with an eye on the morning's receipts.",
      highlights: [
        "Driver and one passenger with five free cargo spaces",
        "575 lb of load allowance with both seats filled",
        "Right cargo door, small safe and fire extinguisher",
        "Anti-lock brakes and a ten-charge rear smokescreen"
      ]
    }
  },
  {
    key: "cv-larch", name: "Canopy Larch", family: "van", division: "div25",
    role: "ambulance", manufacturer: "canopy", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-larch.jpg",
    roleSummary: "A tunnel ambulance with three passenger places, an armored searchlight and a long-distance radio for coordinating a helicopter pickup.",
    crew: 1, gunners: 0, passengers: 3,
    design: {
      body: "van", chassis: "heavy", suspension: "heavy", plant: "car4",
      tire: "solid", armorType: "fireproof", wheels: 4
    },
    armor: { front: 24, rear: 20, left: 20, right: 24, top: 10, underbody: 10 },
    items: [
      { preset: "cargoDoorRight" },
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "improvedExtinguisher" },
      { preset: "activeSuspension" },
      { preset: "brakeControl" },
      { preset: "longRangeRadio" },
      { preset: "armoredSmallCooler" }
    ],
    marketing: {
      headline: "A clear report from the tunnel mouth",
      tagline: "Give the flight crew a pair of eyes on the ground.",
      modelYear: "Mark III",
      brochureCopy: "Two sets of lights in the alley and only one lift to the roof. Send the Larch in first. Its armored searchlight picks out the service entrance, and the long-distance radio lets the crew talk the pilot to the right building while the rotors are still a mile away.\n\nBring a seated patient, a medic and a companion through the right-side door. The armored cooler keeps supplies close at hand. Once the door is shut, active suspension and anti-lock brakes help the driver take a steady line over the tram rails to the lift.",
      highlights: [
        "Three passengers plus the driver, with three cargo spaces free",
        "183 lb available for supplies with all four aboard",
        "108 points of fireproof armor and an improved extinguisher",
        "Four solid tires and a front searchlight with 5 DP"
      ]
    }
  }
];
