// SPDX-License-Identifier: GPL-3.0-only
export const SOUNDING = [
  {
    key: "cv-plover", name: "Sounding Plover", family: "boat", division: "div15",
    role: "harbor launch", manufacturer: "sounding", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-plover.jpg",
    roleSummary: "An enclosed harbor launch with twin propellers, a depth finder and room for a pilot and three maintenance hands.",
    crew: 1, gunners: 0, passengers: 3,
    design: {
      body: "speedboat", chassis: "standard", plant: "boatMedium", propellers: 2,
      boatTop: "full", boatDeck: true, armorType: "plastic", wheels: 0
    },
    armor: { front: 16, left: 10, right: 10, rear: 10, underbody: 14, top: 6, deck: 4 },
    items: [
      { preset: "depthFinder" },
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "longRangeRadio" },
      { preset: "bilgePump" },
      { preset: "lifeRaft" }
    ],
    marketing: {
      headline: "Four bowls go out on the early watch",
      tagline: "Leave the pot for the late one.",
      modelYear: "Mark II",
      brochureCopy: "A bell sounds different with a cracked skirt. At Gannet Harbor the person who can hear the difference used to stay ashore and wait for somebody to bring the bell in. Now the whole bench crew goes out on the Plover.\n\nEase up to the shoal on twin screws, watch the depth finder and pick out the split with the bow light. Call the parts counter on the 25-mile radio. By the time you tie up, the next watch can have a replacement on the cart. All they ask is that you leave them something hot in the harbor office galley.",
      highlights: [
        "One pilot and three passengers under a full roof, with a four-person life raft",
        "1,380 lb of load capacity left with all four aboard and nine regular spaces free",
        "Ten spaces above deck and ten below, with the medium electric plant aft below deck",
        "70 points of plastic armor, a bilge pump and an armored searchlight"
      ]
    }
  },
  {
    key: "cv-gimbal", name: "Sounding Gimbal", family: "boat", division: "div40",
    role: "dive support", manufacturer: "sounding", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-gimbal.jpg",
    roleSummary: "A half-roof cruiser with sonar, cameras fore and aft and an open working deck for two divers and a line tender.",
    crew: 1, gunners: 0, passengers: 3,
    design: {
      body: "cruiser", chassis: "standard", plant: "boatLarge", propellers: 2,
      boatTop: "half", boatDeck: true, armorType: "plastic", wheels: 0
    },
    armor: { front: 30, left: 24, right: 24, rear: 20, underbody: 30, top: 12, deck: 10 },
    items: [
      { preset: "sonar" },
      { preset: "vehicleCamera", mount: "front" },
      { preset: "vehicleCamera", mount: "rear" },
      { preset: "longRangeRadio" },
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "bilgePump" },
      { preset: "lifeRaft" }
    ],
    marketing: {
      headline: "The last stop is under the pier",
      tagline: "Follow the rails from the wheelhouse.",
      modelYear: "Mark III",
      brochureCopy: "Line up the tip of the pier crane with the red roof on shore. Check the sonar against the chart under the compass. There, just off the old platform, is the gap where the rails go over the edge.\n\nStop both screws before the divers go in. The Gimbal keeps the forward half under cover and leaves the stern clear for the tender to pay out line. Send the pier office a view of the crane from the bow camera, then switch to the stern camera so they can watch the pair come home.",
      highlights: [
        "Pilot and three passengers aboard, with nine cargo spaces and 3,950 lb left for gear",
        "19 spaces above deck and 18 below, with a large electric plant aft below deck",
        "Two cameras, a 25-mile radio and an armored bow searchlight",
        "30 points of underbody armor, a bilge pump and a four-person life raft"
      ]
    }
  },
  {
    key: "cv-oar", name: "Sounding Oar", family: "boat", division: "div100",
    role: "offshore escort", manufacturer: "sounding", ruleset: "classic-2014",
    image: "systems/ballistic-asphalt/assets/samples/classic/vehicles/cv-oar.jpg",
    roleSummary: "A jet-driven escort yacht with two roof gunners, radar and sonar for the offshore repair run.",
    crew: 1, gunners: 2, passengers: 1,
    design: {
      body: "yacht", chassis: "standard", plant: "boatHeavyDuty", jetDrive: true, propellers: 0,
      boatTop: "full", boatDeck: true, higherTurret: "turret", armorType: "plastic", wheels: 0
    },
    armor: {
      front: 46, left: 36, right: 36, top: 20, underbody: 28, deck: 14,
      leftBack: 36, rightBack: 36, topBack: 18, underbodyBack: 26, deckBack: 14, rear: 40
    },
    items: [
      { preset: "turret2", mount: "turret" },
      { preset: "laser", mount: "turret" },
      { preset: "turret2", mount: "turretBack" },
      { preset: "recoilless", mount: "turretBack" },
      { preset: "radar" },
      { preset: "sonar" },
      { preset: "longRangeRadio" },
      { preset: "armoredSearchlight", mount: "front" },
      { preset: "bilgePump" },
      { preset: "bilgePump" },
      { preset: "improvedExtinguisher" },
      { preset: "lifeRaft" }
    ],
    marketing: {
      headline: "All morning at five miles an hour",
      tagline: "Keep the yellow rail where the deckhands can see it.",
      modelYear: "Mark I",
      brochureCopy: "Ask a barge master at Far Sisters what an escort ought to do at five miles an hour. Stay put, she'll tell you. Ask her again when a stranger cuts across the tow.\n\nThe Oar can pick up 15 mph a turn as you clear the bow of the barge. Give the lead gunner the raised laser turret and let the second gunner watch the wake with ten rounds for the recoilless rifle. That leaves the pilot free to bring the yellow rail alongside anyone who went over. Count heads before you call the tow clear.",
      highlights: [
        "One pilot, two gunners and one passenger under a full roof, with a four-person life raft",
        "4,850 lb to spare with all four aboard before the jet drive reaches its 28,000 lb operating limit",
        "Each shot from the forward laser draws two power units from the same charge that gets you home",
        "29 spaces above deck and 29 below, with the heavy-duty electric plant aft below deck",
        "350 points of plastic armor, two bilge pumps and an improved fire extinguisher"
      ]
    }
  }
];
