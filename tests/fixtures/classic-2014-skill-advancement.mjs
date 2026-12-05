// SPDX-License-Identifier: GPL-3.0-only
// Original necessary outcomes prepared from rendered pages before a new planner.
// No runtime contract, complete profile, numeric-registry or recovery approval.
export const SKILL_ADVANCEMENT_ORACLE=Object.freeze({
  id:"classic-2014.point-skill-advancement.candidate.1",
  classification:"source-derived-candidate",
  profile:"classic-2014",
  source:Object.freeze({publication:"classic-2014",sha256:"6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f",pdfPages:Object.freeze([38,39,41,42]),printedPages:Object.freeze([38,39,41,42])}),
  contract:"docs/contracts/ordinary-skill-advancement.md",
  review:"prepared-for-independent-source-check",
  limits:"Point-based ordinary advancement settlement only. Mechanic full-time learning, starting allocation, awards, training interruption/scheduling, numeric representation, persistence/recovery and whole-Classic coverage are separate. No expected value is generated from production code."
});

// Current level, next level, point cost, acquisition dollars, training months.
// -1 is the existing model's untrained sentinel, not a printed negative level.
export const SKILL_ADVANCEMENT_BANDS=Object.freeze([
  [-1,0,10,1000,3],
  [0,1,10,0,0],
  [1,2,10,0,0],
  [2,3,10,0,0],
  [3,4,20,0,0],
  [4,5,20,0,0],
  [5,6,20,0,0],
  [6,7,30,0,0],
  [7,8,30,0,0],
  [8,9,30,0,0],
  // The following are derived from the paragraph's continuing band pattern;
  // they are not separately printed numeric rows.
  [9,10,40,0,0],
  [11,12,40,0,0],
  [12,13,50,0,0]
].map(Object.freeze));

// Explicit controller choices. Unselected funds/points are retained. Training
// approval consumption is an application representation of completed training,
// not a source-defined months-bank or interruption algorithm.
export const SKILL_ADVANCEMENT_SETTLEMENTS=Object.freeze([
  {id:"general-only",skill:"gunnery",level:0,general:15,specific:10,generalSpent:10,specificSpent:0,nextLevel:1,generalAfter:5,specificAfter:10},
  {id:"restricted-only",skill:"gunnery",level:0,general:15,specific:10,generalSpent:0,specificSpent:10,nextLevel:1,generalAfter:15,specificAfter:0},
  {id:"same-state-split",skill:"gunnery",level:0,general:15,specific:10,generalSpent:4,specificSpent:6,nextLevel:1,generalAfter:11,specificAfter:4},
  {id:"split",skill:"gunnery",level:3,general:20,specific:10,generalSpent:12,specificSpent:8,nextLevel:4,generalAfter:8,specificAfter:2},
  {id:"running-general-only",skill:"running",level:2,general:20,specific:0,generalSpent:10,specificSpent:0,nextLevel:3,generalAfter:10,specificAfter:0},
  {id:"new-base",skill:"handgunner",level:-1,general:10,specific:4,generalSpent:6,specificSpent:4,nextLevel:0,generalAfter:4,specificAfter:0,fundsDollars:1500,fundsDollarsAfter:500,acquisitionDollars:1000,completedTrainingMonths:3}
].map(Object.freeze));

// Running rows deliberately probe hypothetical ineligible stored balances;
// they do not imply that Running-specific points can legitimately be earned.
export const SKILL_ADVANCEMENT_REFUSALS=Object.freeze([
  {id:"running-restricted-only",skill:"running",level:0,general:0,specific:10,generalSpent:0,specificSpent:10,reason:"running-general-only"},
  {id:"running-mixed",skill:"running",level:0,general:10,specific:10,generalSpent:5,specificSpent:5,reason:"running-general-only"},
  {id:"mechanic-uses-separate-operation",skill:"mechanic",level:0,general:10,specific:10,generalSpent:10,specificSpent:0,reason:"mechanic-full-time-learning"},
  {id:"insufficient-general",skill:"gunnery",level:0,general:9,specific:10,generalSpent:10,specificSpent:0,reason:"insufficient-general"},
  {id:"insufficient-specific",skill:"gunnery",level:0,general:10,specific:9,generalSpent:0,specificSpent:10,reason:"insufficient-specific"},
  {id:"wrong-total",skill:"gunnery",level:3,general:20,specific:20,generalSpent:5,specificSpent:5,reason:"incorrect-point-total"}
].map(Object.freeze));
