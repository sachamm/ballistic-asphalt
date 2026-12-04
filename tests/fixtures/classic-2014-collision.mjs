// SPDX-License-Identifier: GPL-3.0-only
// Necessary numeric outcomes, entered from rendered Classic pp. 19 and 21.
// Independent of the production ratio approximation. Quarter units keep each
// printed cell exact: 0, 1, 2, 3, 4 mean 0, 1/4, 1/2, 3/4, 1.
export const COLLISION_ORACLE={id:"classic-2014.collision-numeric.1",profile:"classic-2014",profileVersion:1,harnessVersion:1,procedures:["collision.mass-modifier","collision.temporary-speed"],source:{publication:"classic-2014",sha256:"6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f",pdfPages:[19,21],printedPages:[19,21]},review:{author:"Codex rendered-page pass, 2026-12-03",independentChecker:"Independent Codex review agent /root/review_motion_oracle, 2026-12-03",status:"printed-cells-approved"},limits:"Printed vehicle mass bands and 22 by 22 temporary-speed factors only. Pedestrians, modifiers outside the matrix, collision geometry, final direction, hazards and damage procedures require separate review."};
export const MASS_BANDS=[
  [0,2000,1/3],[2001,4000,2/3],[4001,8000,1],[8001,12000,2],
  [12001,16000,3],[16001,20000,4],[20001,24000,5]
];
// Explicit source extension examples, separately calculated from +1 / 4000 lb.
export const MASS_EXTENSION_CASES=[[24001,6],[28000,6],[28001,7],[80000,19],[80001,20],[84000,20],[84001,21]];
export const COLLISION_MODIFIERS=[1/3,2/3,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20];
// Row = own modifier, column = opposing modifier; order matches the list above.
export const TEMPORARY_SPEED_QUARTERS=[
  "2 1 1 1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0",
  "3 2 2 1 1 1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0",
  "3 2 2 1 1 1 1 1 1 0 0 0 0 0 0 0 0 0 0 0 0 0",
  "3 3 3 2 2 1 1 1 1 1 1 1 1 1 1 0 0 0 0 0 0 0",
  "4 3 3 2 2 2 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1",
  "4 3 3 3 2 2 2 2 1 1 1 1 1 1 1 1 1 1 1 1 1 1",
  "4 4 3 3 3 2 2 2 2 2 1 1 1 1 1 1 1 1 1 1 1 1",
  "4 4 3 3 3 2 2 2 2 2 2 1 1 1 1 1 1 1 1 1 1 1",
  "4 4 3 3 3 3 2 2 2 2 2 2 2 1 1 1 1 1 1 1 1 1",
  "4 4 4 3 3 3 2 2 2 2 2 2 2 2 2 1 1 1 1 1 1 1",
  "4 4 4 3 3 3 3 2 2 2 2 2 2 2 2 2 1 1 1 1 1 1",
  "4 4 4 3 3 3 3 3 2 2 2 2 2 2 2 2 2 2 1 1 1 1",
  "4 4 4 3 3 3 3 3 2 2 2 2 2 2 2 2 2 2 2 2 1 1",
  "4 4 4 3 3 3 3 3 3 2 2 2 2 2 2 2 2 2 2 2 2 1",
  "4 4 4 3 3 3 3 3 3 2 2 2 2 2 2 2 2 2 2 2 2 2",
  "4 4 4 4 3 3 3 3 3 3 2 2 2 2 2 2 2 2 2 2 2 2",
  "4 4 4 4 3 3 3 3 3 3 3 2 2 2 2 2 2 2 2 2 2 2",
  "4 4 4 4 3 3 3 3 3 3 3 2 2 2 2 2 2 2 2 2 2 2",
  "4 4 4 4 3 3 3 3 3 3 3 3 2 2 2 2 2 2 2 2 2 2",
  "4 4 4 4 3 3 3 3 3 3 3 3 2 2 2 2 2 2 2 2 2 2",
  "4 4 4 4 3 3 3 3 3 3 3 3 3 2 2 2 2 2 2 2 2 2",
  "4 4 4 4 3 3 3 3 3 3 3 3 3 3 2 2 2 2 2 2 2 2"
].map(row=>row.split(" ").map(Number));
